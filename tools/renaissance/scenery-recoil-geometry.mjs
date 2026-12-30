// Offline body and fixture measurements. Rig weights, triangle indices,
// geometry, goals and material visibility remain untouched.
import {Box3,Quaternion,Ray,Triangle,Vector3} from 'three';

const core=new Set(['pelvis','abdomen','chest']);
const point=bone=>bone.getWorldPosition(new Vector3());
const labels=new WeakMap();
function joints(mesh){
  if(labels.has(mesh))return labels.get(mesh);
  const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes;
  const names=mesh.skeleton.bones.map(b=>b.name);
  const weights=Array.from({length:w.count},(_,i)=>{
    let body=0,max=0,name;
    for(let k=0;k<4;k++){
      const joint=names[j.getComponent(i,k)],weight=w.getComponent(i,k);
      if(core.has(joint))body+=weight;
      if(weight>max){max=weight;name=joint;}
    }
    return {body:body>.5&&core.has(name),name,coreWeight:body};
  });
  labels.set(mesh,weights);
  return weights;
}

export function posedSkin(actor,axis){
  const mesh=actor.surfaces[0]?.mesh;
  if(!mesh?.isSkinnedMesh)throw Error('Missing primary fitted skin.');
  mesh.skeleton.update();
  const centers=Object.fromEntries([...core].map(k=>[k,point(actor.bones[k])]));
  const posterior=Object.fromEntries([...core].map(k=>[k,new Vector3(0,0,-1)
    .applyQuaternion(actor.bones[k].getWorldQuaternion(new Quaternion()))]));
  const rear=[],boots=[],weights=joints(mesh),normal=new Vector3();
  const vertices=weights.map(({body,name},i)=>{
    const v=mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
    if(!Number.isFinite(v.x+v.y+v.z))throw Error('Nonfinite fitted body.');
    if(body&&axis){
      normal.subVectors(v,centers[name]);
      if(axis.dot(normal)>.02&&posterior[name].dot(normal)>.02)rear.push(i);
    }
    if(/Foot$|Toe/.test(name))boots.push(i);
    return v;
  });
  return {vertices,weights,rear,boots,index:mesh.geometry.index?.array,box:new Box3().setFromPoints(vertices)};
}

export function fixtureSurface(group){
  const vertices=[],index=[];
  group.traverseVisible(node=>{
    if(!node.isMesh)return;
    const {index:idx,attributes:{position}}=node.geometry,base=vertices.length;
    for(let i=0;i<position.count;i++){
      const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
      if(!Number.isFinite(p.x+p.y+p.z))throw Error('Nonfinite scenery surface.');
      vertices.push(p);
    }
    for(let i=0;i<(idx?.count??position.count);i++)index.push(base+(idx?idx.getX(i):i));
  });
  if(!index.length)throw Error('Missing fixture triangles.');
  return {vertices,index,box:new Box3().setFromPoints(vertices)};
}

function facets({vertices,index},bounds){
  const faces=[];
  for(let i=0;i<(index?.length??vertices.length);i+=3){
    const a=vertices[index?index[i]:i],b=vertices[index?index[i+1]:i+1],c=vertices[index?index[i+2]:i+2];
    const x=Math.min(a.x,b.x,c.x),X=Math.max(a.x,b.x,c.x);
    const y=Math.min(a.y,b.y,c.y),Y=Math.max(a.y,b.y,c.y);
    const z=Math.min(a.z,b.z,c.z),Z=Math.max(a.z,b.z,c.z);
    if(bounds&&(x>bounds.max.x||X<bounds.min.x||y>bounds.max.y||Y<bounds.min.y||z>bounds.max.z||Z<bounds.min.z))continue;
    faces.push({id:i/3,a,b,c,x,X,y,Y,z,Z});
  }
  return faces;
}

const ray=new Ray(),p=new Vector3();
function edge(a,b,f){
  ray.origin.copy(a);
  ray.direction.subVectors(b,a);
  if(!ray.intersectTriangle(f.a,f.b,f.c,false,p))return false;
  const d=a.distanceToSquared(p);
  return d>1e-16&&d<ray.direction.lengthSq()-1e-16;
}
const cuts=(a,b)=>edge(a.a,a.b,b)||edge(a.b,a.c,b)||edge(a.c,a.a,b);

// Independently test edge/face crossings in both directions. Do not infer
// non-penetration from a near-zero unsigned distance.
export function crossings(one,two){
  const found=new Set();
  if(!one.box.intersectsBox(two.box))return found;
  const a=facets(one,two.box),b=facets(two,one.box).sort((p,q)=>p.y-q.y);
  for(const i of a)for(const j of b){
    if(j.y>i.Y)break;
    if(i.y>j.Y||i.x>j.X||i.X<j.x||i.z>j.Z||i.Z<j.z)continue;
    if(cuts(i,j)||cuts(j,i))found.add(i.id+'/'+j.id);
  }
  return found;
}

// A count alone can miss one disappearing intersection and another
// appearing on the other side of the body in the same tick.
export function crossingDelta(before,after){
  const added=[...after].filter(id=>!before.has(id));
  return {before:before.size,after:after.size,added:added.length,first:added[0]??null};
}

export function fixtureCuts(skin,fixture){
  const contacts=crossings(skin,fixture);
  let boots=0;
  for(const key of contacts){
    const base=3*Number(key.split('/')[0]);
    const names=[0,1,2].map(i=>skin.weights[skin.index?skin.index[base+i]:base+i].name);
    if(names.some(name=>/Foot$|Toe/.test(name)))boots++;
  }
  return {total:contacts.size,boots};
}

// Separate limbs from nonadjacent anatomy. Exclude normal seams between
// a leg and its own hip, shin and foot. Preserve original face indices.
export function limbCrossings(skin){
  const groups=new Map();
  const kind=name=>{
    if(/Thigh$|Shin$|Foot$|Toe/.test(name))return name.startsWith('left')?'left':'right';
    if(name==='pelvis')return 'hip';
    return 'body';
  };
  const {vertices,index,weights}=skin;
  for(let i=0;i<(index?.length??vertices.length);i+=3){
    const p=index?index[i]:i,q=index?index[i+1]:i+1,r=index?index[i+2]:i+2;
    const x=kind(weights[p].name),y=kind(weights[q].name),z=kind(weights[r].name);
    const name=y===z?y:x;
    if(name==='hip')continue;
    let group=groups.get(name);
    if(!group){
      group={vertices,index:[],faces:[],box:new Box3()};
      groups.set(name,group);
    }
    group.index.push(p,q,r);
    group.faces.push(i/3);
    group.box.expandByPoint(vertices[p]).expandByPoint(vertices[q]).expandByPoint(vertices[r]);
  }
  const result=new Set();
  for(const [a,b] of [['left','right'],['left','body'],['right','body']]){
    const one=groups.get(a),two=groups.get(b);
    if(!one||!two)throw Error('Incomplete limb surfaces.');
    for(const key of crossings(one,two)){
      const [first,second]=key.split('/');
      result.add(one.faces[first]+'/'+two.faces[second]);
    }
  }
  return result;
}

function patchGap(skin,surface,indices){
  const faces=facets(surface),tri=new Triangle();
  let gap=Infinity,best;
  for(const i of indices){
    const v=skin.vertices[i];
    if(surface.box.distanceToPoint(v)>gap)continue;
    for(const f of faces){
      if(v.x+gap<f.x||v.x-gap>f.X||v.z+gap<f.z||v.z-gap>f.Z||v.y+gap<f.y||v.y-gap>f.Y)continue;
      tri.set(f.a,f.b,f.c);
      if(!tri.getArea())continue;
      tri.closestPointToPoint(v,p);
      const d=p.distanceTo(v);
      if(d>=gap||!Number.isFinite(d))continue;
      gap=d;
      best={gapM:gap,vertex:i,joint:skin.weights[i].name,face:f.id,worldM:[v.toArray(),p.toArray()]};
    }
  }
  return best??null;
}
export function posteriorGap(skin,surface){
  const best=patchGap(skin,surface,skin.rear);
  return best&&{...best,coreWeight:skin.weights[best.vertex].coreWeight};
}
export const bootGap=(skin,surface)=>patchGap(skin,surface,skin.boots);

// The strike axis is fixed. Only scan the facing surface of the article
// along physically downward recoil directions. No mesh scaling or offsets.
export function firstBodyContact(skin,surface,axis,slope,maxTravel=.7){
  const direction=new Vector3(axis.x,-slope,axis.z),faces=facets(surface);
  const length=direction.length();
  ray.direction.copy(direction).divideScalar(length);
  let closest=maxTravel,hit;
  for(const i of skin.rear){
    const v=skin.vertices[i];
    ray.origin.copy(v);
    if(!ray.intersectsBox(surface.box))continue;
    for(const f of faces){
      if(v.y<f.y||v.y-slope*closest>f.Y||
         v.x+Math.abs(axis.x)*closest<f.x||v.x-Math.abs(axis.x)*closest>f.X)continue;
      if(!ray.intersectTriangle(f.a,f.b,f.c,false,p))continue;
      const distance=v.distanceTo(p)/length;
      if(distance>=closest)continue;
      closest=distance;
      hit={travel:distance,slope,joint:skin.weights[i].name,vertex:i,face:f.id,worldM:[v.toArray(),p.toArray()]};
    }
  }
  return hit;
}

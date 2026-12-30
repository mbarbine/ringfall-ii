// Independent of the planning envelope. Enumerate every visible fitted
// mesh, including rigid attachments, ringwear and separate boot uppers.
import {Box3,Vector3} from 'three';
import {equipment} from '../../src/environment.js';
import {tableOnFloor,tableSize} from '../../src/table.js';
import {hash,json} from '../dockyard/workspace.mjs';
import {crossings,crossingDelta} from './scenery-recoil-geometry.mjs';

function joint(node,i){
  if(!node.isSkinnedMesh){
    for(let p=node.parent;p;p=p.parent)if(p.isBone)return p.name;
    return null;
  }
  const {skinIndex:index,skinWeight:weight}=node.geometry.attributes;
  let best=0,name=null;
  for(let k=0;k<4;k++){
    const w=weight.getComponent(i,k);
    if(w<=best)continue;
    best=w;
    name=node.skeleton.bones[index.getComponent(i,k)].name;
  }
  return name;
}

function region(name,upper){
  if(!name)return 'other';
  if(/^left(Foot|Toe)/.test(name)||upper&&name==='leftShin')return 'boot';
  if(/^right(Foot|Toe)/.test(name)||upper&&name==='rightShin')return 'support';
  if(name==='leftShin')return 'shin';
  if(name==='leftThigh')return 'thigh';
  if(name==='pelvis')return 'hip';
  return 'other';
}

export function allSurfaces(root){
  const vertices=[],labels=[],index=[],meshes=[],boot=[],support=[],parts=[];
  root.updateMatrixWorld(true);
  root.traverseVisible(node=>{
    if(!node.isMesh)return;
    if(node.isInstancedMesh||node.isBatchedMesh)throw Error('Unsupported fitted instance.');
    if(node.isSkinnedMesh)node.skeleton.update();
    const geometry=node.geometry,position=geometry.attributes.position,idx=geometry.index;
    const upper=node.name==='articulated-wrestling-boot-uppers';
    const pads=node.name==='Stitched knee pads, laced boots and wrist tape';
    const n=position.count,length=idx?.count??n,start=vertices.length;
    if(!n||!length||length%3)throw Error('Invalid fitted surface topology.');
    meshes.push({name:node.name,material:[node.material].flat().map(m=>m.name),
      skinned:!!node.isSkinnedMesh,vertices:n,faces:length/3});
    const localBoot=new Set(),localSupport=new Set();
    for(let i=0;i<n;i++){
      const p=node.getVertexPosition(i,new Vector3()).applyMatrix4(node.matrixWorld);
      if(!p.toArray().every(Number.isFinite))throw Error('Nonfinite complete mesh.');
      // The lace strips share the pad draw, but unlike knee stations
      // their first and only joint is the shin.
      const lace=pads&&geometry.attributes.skinWeight.getX(i)===1&&
        /Shin$/.test(node.skeleton.bones[geometry.attributes.skinIndex.getX(i)].name);
      const kind=region(joint(node,i),upper||lace);
      if(kind==='boot')localBoot.add(i);
      if(kind==='support')localSupport.add(i);
      vertices.push(p);labels.push(kind);
    }
    for(let i=0;i<length;i++){
      const local=idx?idx.getX(i):i;
      if(!Number.isSafeInteger(local)||local<0||local>=n)throw Error('Incomplete fitted triangle.');
      index.push(local+start);
    }
    // Tag boundary triangles by their original labels. Including their
    // other corners makes the plane bound apply to the entire triangle.
    for(let i=index.length-length;i<index.length;i+=3){
      const x=index[i],y=index[i+1],z=index[i+2];
      if(labels[x]==='boot'||labels[y]==='boot'||labels[z]==='boot')
        localBoot.add(x-start).add(y-start).add(z-start);
      if(labels[x]==='support'||labels[y]==='support'||labels[z]==='support')
        localSupport.add(x-start).add(y-start).add(z-start);
    }
    for(const i of localBoot)boot.push(start+i);
    for(const i of localSupport)support.push(start+i);
    if(localBoot.size)parts.push([meshes.at(-1),[...localBoot],idx&&hash(idx.array)]);
  });
  if(!index.length)throw Error('Empty surface.');
  const topology=hash(json([meshes,hash(new Uint32Array(index))]));
  const bootTopology=hash(json(parts));
  return {vertices,index,labels,boot,support,meshes,topology,bootTopology,box:new Box3().setFromPoints(vertices)};
}

export function completeRig(meshes){
  return meshes.some(m=>m.skinned&&m.material.includes('skin-and-ring-gear'))&&
    meshes.some(m=>m.skinned&&m.name==='articulated-wrestling-boot-uppers')&&
    meshes.some(m=>m.skinned&&m.name==='Stitched knee pads, laced boots and wrist tape');
}

// A plane certificate is conservative for the box's near face. It holds
// for every vertex and every convex triangle interior, including between
// samples when corresponding vertices move on straight line segments.
export function bootBounds(body,article){
  if(!body.boot.length||!body.support.length)throw Error('Incomplete boot surfaces.');
  let maxX=-Infinity,floor=Infinity;
  for(const i of body.boot){
    const p=body.vertices[i];
    maxX=Math.max(maxX,p.x);
    floor=Math.min(floor,p.y);
  }
  return {planeM:article.box.min.x-maxX,floorM:floor,bootVertices:body.boot.length,
    supportVertices:body.support.length};
}

export function sweep(a,b){
  // A mouth can open between frames. Match boots by mesh and local
  // indices, never by offsets in a concatenated visible-geometry buffer.
  if(a.body.bootTopology!==b.body.bootTopology||a.article.topology!==b.article.topology||
     a.body.boot.length!==b.body.boot.length)
    throw Error('Swept topology changed.');
  let maxStepM=0;
  for(const [k,i] of a.body.boot.entries())
    maxStepM=Math.max(maxStepM,a.body.vertices[i].distanceTo(b.body.vertices[b.body.boot[k]]));
  return {clearanceM:Math.min(bootBounds(a.body,a.article).planeM,bootBounds(b.body,b.article).planeM),
    peakVertexMps:60*maxStepM};
}

// Build stable subsets of the complete topology. Check every affected
// triangle against the whole partner. Exclude connected hip seams and the
// boot's own lining from the nonadjacent limb test.
function subset(body,include){
  const {index,vertices,labels}=body,chosen=[],box=new Box3();
  for(let i=0;i<index.length;i+=3){
    const p=index[i],q=index[i+1],r=index[i+2];
    if(!include(labels[p],labels[q],labels[r],p,q,r))continue;
    chosen.push(p,q,r);
    box.expandByPoint(vertices[p]).expandByPoint(vertices[q]).expandByPoint(vertices[r]);
  }
  return {vertices,index:chosen,box};
}

function self(body){
  const active=k=>k==='boot'||k==='shin'||k==='thigh';
  const one=subset(body,(x,y,z)=>active(x)&&active(y)&&active(z));
  const two=subset(body,(x,y,z)=>!active(x)&&!active(y)&&!active(z)&&x!=='hip'&&y!=='hip'&&z!=='hip');
  const foot=subset(body,(x,y,z)=>x==='boot'&&y==='boot'&&z==='boot');
  const proximal=subset(body,(x,y,z)=>[x,y,z].every(k=>k==='hip'||k==='thigh'));
  if(![one,two,foot,proximal].every(s=>s.index.length))throw Error('Incomplete self clearance.');
  const found=crossings(one,two);
  for(const key of crossings(foot,proximal))found.add('boot/'+key);
  return found;
}

// Screen every affected face against the other floor objects. A bound
// overlapping the receiver is a hold, never a claim of exact contact.
function adjacent(m,event,box){
  const player=m.players[event.target];
  const other=m.objects.filter(o=>o.kind!==event.prop&&o.outside===player.outside&&
    o.owner==null&&!o.flight&&o.brokenAt==null);
  if(tableOnFloor(m,player))other.push({...m.table,kind:'table'});
  let nearest=null;
  for(const {kind,x,z} of other){
    const radius=kind==='table'?Math.hypot(tableSize.width,tableSize.depth)/2:
      Math.hypot(equipment[kind].rx,equipment[kind].rz);
    const gapM=Math.hypot(Math.max(0,box.min.x-x,x-box.max.x),Math.max(0,box.min.z-z,z-box.max.z))-radius;
    if(!Number.isFinite(gapM))throw Error('Invalid nearby fixture.');
    if(!nearest||gapM<nearest.gapM)nearest={kind,gapM};
  }
  return {count:other.length,nearest};
}

export function changes(before,after,partner,article,m,event){
  if(before.topology!==after.topology||before.labels.some((v,i)=>after.labels[i]!==v))
    throw Error('Edited swing surface topology.');
  const changed=after.vertices.map((v,i)=>v.distanceToSquared(before.vertices[i])>0);
  const affected=(_x,_y,_z,i,j,k)=>changed[i]||changed[j]||changed[k];
  const raw=subset(before,affected),posed=subset(after,affected);
  const pair=crossingDelta(crossings(raw,partner),crossings(posed,partner));
  const fixture=crossingDelta(crossings(before,article),crossings(after,article));
  const limb=crossingDelta(self(before),self(after));
  let supportM=0;
  for(const i of before.support)
    supportM=Math.max(supportM,after.vertices[i].distanceTo(before.vertices[i]));
  const floorLossM=Math.max(0,before.box.min.y-after.box.min.y);
  const nearby=adjacent(m,event,raw.box.clone().union(posed.box));
  return {pair,fixture,limb,supportM,floorLossM,nearby,affectedTriangles:posed.index.length/3};
}

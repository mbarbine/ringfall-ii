// Fit elbow and wrist bands once, after the athlete's build has been
// applied. All samples are in the fitted skin's local bind coordinates.
import {Ray,Triangle,Vector3} from 'three';

const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>t*t*(3-2*t);
const z=new Vector3(0,0,1);

// Keep only the two arms. Excluding the chest, fingers and nearby leg
// triangles prevents a cuff from latching onto another body part.
function armFaces(skin){
  const {index,attributes:{position,skinIndex,skinWeight}}=skin.geometry;
  if(!index||!position||!skinIndex||!skinWeight)return null;
  const parts=skin.skeleton.bones.map(({name})=>{
    const m=/^(left|right)(UpperArm|Forearm|Hand)$/.exec(name);
    return m?(m[1]==='left'?1:2):0;
  });
  const side=new Uint8Array(position.count),vertices=[];
  for(let i=0;i<side.length;i++){
    const best=parts[skinIndex.getX(i)];
    if(!best&&skinWeight.getX(i)>.5)continue;
    let left=0,right=0;
    for(let j=0;j<4;j++){
      const w=skinWeight.getComponent(i,j);
      if(!w)continue;
      const group=parts[skinIndex.getComponent(i,j)];
      if(group===1)left+=w;
      if(group===2)right+=w;
    }
    if(Math.max(left,right)<.5)continue;
    side[i]=left>right?1:2;
    vertices[i]=new Vector3().fromBufferAttribute(position,i);
  }
  const list=[null,[],[]],idx=index.array;
  for(let j=0;j<idx.length;j+=3){
    const a=idx[j],b=idx[j+1],c=idx[j+2],s=side[a]&side[b]&side[c];
    if(s)list[s].push({tri:new Triangle(vertices[a],vertices[b],vertices[c]),ids:[a,b,c]});
  }
  function influence(id,bone){
    for(let i=0;i<4;i++)if(skinIndex.getComponent(id,i)===bone)return skinWeight.getComponent(id,i);
    return 0;
  }
  return {list,influence};
}

export function armBandFit(skin,point){
  const mesh=armFaces(skin);
  if(!mesh)return ()=>null;
  const ray=new Ray(),intersection=new Vector3(),weights=new Vector3();
  const side=new Vector3(),front=new Vector3(),axis=new Vector3(),center=new Vector3();
  const offset=new Vector3();

  return function band(hand,top,bottom,wrist,rows,sides){
    if(Math.min(top,bottom,wrist)<0)return null;
    const faces=mesh.list[hand==='left'?1:2],elbow=bottom!==wrist;
    const start=point(top),end=point(bottom),d=end.clone().sub(start),length=d.length();
    if(!(length>1e-6&&faces.length))return null;
    d.normalize();
    const distal=elbow?point(wrist).sub(end).normalize():d;
    const output=[],rays=Array.from({length:sides},()=>[]);
    const sector=p=>{
      offset.subVectors(p,center);
      return Math.atan2(side.dot(offset),front.dot(offset))*sides/(2*Math.PI);
    };
    // Bound each triangle's angular span. A triangle covering the axis
    // can meet every ray. Other faces can straddle the indexing seam.
    const include=face=>{
      const x=sector(face.tri.a),y=sector(face.tri.b),z=sector(face.tri.c);
      const b=y-sides*Math.round((y-x)/sides),c=z-sides*Math.round((z-x)/sides);
      const lo=Math.min(x,b,c),hi=Math.max(x,b,c);
      if(hi-lo>=sides/2){for(const bucket of rays)bucket.push(face);return;}
      for(let k=Math.ceil(lo-1e-7);k<=hi+1e-7;k++)rays[(k+sides)%sides].push(face);
    };
    for(const [row,[t]] of rows.entries()){
      // Turn the sleeve around the real bend. The distal cuff follows
      // the forearm even when the athlete is already flexed at bind.
      const turn=elbow?smooth(clamp((t-.74)/.41)):0;
      axis.lerpVectors(d,distal,turn).normalize();
      side.crossVectors(z,axis).normalize();
      front.crossVectors(axis,side).normalize();
      center.copy(end).addScaledVector(t>1?distal:d,length*(t-1));
      for(const bucket of rays)bucket.length=0;
      const origin=axis.dot(center),allow=elbow?1e-7:.0131*length;
      for(const face of faces){
        const {a,b,c}=face.tri;
        const x=axis.dot(a)-origin,y=axis.dot(b)-origin,h=axis.dot(c)-origin;
        if(Math.min(x,y,h)<=allow&&Math.max(x,y,h)>=-allow)include(face);
      }
      const rim=!row||row===rows.length-1;
      for(let i=0;i<sides;i++){
        const theta=i*2*Math.PI/sides;
        ray.origin.copy(center);
        if(!elbow)ray.origin.addScaledVector(axis,length*.013*Math.sin(theta+t*6));
        ray.direction.copy(front).multiplyScalar(Math.cos(theta)).addScaledVector(side,Math.sin(theta));
        let hit=null,radius=0;
        for(const face of rays[i]){
          const {a,b,c}=face.tri;
          if(!ray.intersectTriangle(a,b,c,false,intersection))continue;
          const r=ray.origin.distanceTo(intersection);
          if(r>radius&&r<.42*length){radius=r;hit=face;}
        }
        if(!hit)return null;
        const p=ray.at(radius,new Vector3());
        if(!hit.tri.getBarycoord(p,weights))return null;
        let a=0,b=0;
        for(let j=0;j<3;j++){
          a+=mesh.influence(hit.ids[j],top)*weights.getComponent(j);
          b+=mesh.influence(hit.ids[j],bottom)*weights.getComponent(j);
        }
        if(a+b<.5)return null;
        // The positive front axis folds into the crook. Thin the lining
        // there and put the raised, ribbed cap over the outside of the elbow.
        const frontness=Math.cos(theta);
        const cap=Math.max(0,1-((t-1)/.23)**2)*Math.min(0,frontness)**2;
        const lining=.026-.016*Math.max(0,frontness)**2;
        const thickness=elbow?lining+(.034+.0025*Math.cos(10*theta))*cap:
          .011+.002*Math.sin(4*theta+t*56);
        p.addScaledVector(ray.direction,length*(rim?-.012:thickness));
        output.push({p,weight:clamp(b/(a+b))});
      }
    }
    return output;
  };
}

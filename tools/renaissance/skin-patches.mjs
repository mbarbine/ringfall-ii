import {Vector3} from 'three';

const check=(ok,reason)=>{if(!ok)throw Error(reason);};
// Read the same majority-weight patches as the standing fit study on the
// actual meshes submitted to this camera, including fingers and toes.
export function patch(actor,joint){
  const mesh=actor.surfaces[0]?.mesh,bone=actor.bones[joint],selected=new Set([bone]);
  check(mesh?.isSkinnedMesh&&mesh.visible&&bone,'Missing contact surface.');
  if(/Hand$|Foot$/.test(joint))bone.traverse(b=>{if(b.isBone)selected.add(b);});
  const use=mesh.skeleton.bones.map(b=>selected.has(b)),points=[];
  const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes;
  mesh.skeleton.update();
  for(let i=0;i<j.count;i++){
    let sum=0;
    for(let k=0;k<4;k++)if(use[j.getComponent(i,k)])sum+=w.getComponent(i,k);
    if(sum<=.5)continue;
    const v=mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
    check(v.toArray().every(Number.isFinite),'Invalid fitted skin.');
    points.push({i,v});
  }
  return points.sort((a,b)=>a.v.x-b.v.x);
}

// Both actors and the camera must refer to this submitted frame. Nothing
// is cached across ticks. Measure only the declared pair of patches.
export function skinDistance(owner,receiver,{from,to},tick,projected){
  const a=patch(owner,from),b=patch(receiver,to);
  let best=null,min=Infinity,left=0;
  for(const p of a){
    while(left<b.length&&b[left].v.x<p.v.x-min)left++;
    for(let j=left;j<b.length&&b[j].v.x<=p.v.x+min;j++){
      const d=p.v.distanceTo(b[j].v);
      if(d>=min)continue;
      min=d;
      best={tick,from,to,vertices:[a.length,b.length],indices:[p.i,b[j].i],gapM:d,
        worldM:[p.v.toArray(),b[j].v.toArray()],ndc:[projected(p.v),projected(b[j].v)]};
    }
  }
  return best;
}

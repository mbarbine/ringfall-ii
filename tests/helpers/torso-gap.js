// Signed gap along the attack axis for the two side-on camera cards.
// Positive is clear, negative means a striking vertex crossed the facing
// torso surface. This is independent of joints, awarded damage and FX.
import {Ray,Vector3} from "three";

export function surfaceGap(actor,opponent,part,joint,sign=1) {
  if(sign!==1&&sign!==-1)throw Error("Expected a side-on direction");
  const origin=joint.getWorldPosition(new Vector3()),samples=[],point=new Vector3();
  const striker=actor.surfaces[0].mesh,receiver=opponent.surfaces[0].mesh;
  for(const a of [actor,opponent]) a.root.updateMatrixWorld(true);
  const vertex=(mesh,i)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
  const bone=(mesh,i)=>mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
  for(let i=0;i<striker.geometry.attributes.position.count;i++){
    if(!part.test(bone(striker,i)))continue;
    const v=vertex(striker,i);
    if(v.distanceTo(origin)<=.18)samples.push(v);
  }
  const index=receiver.geometry.index.array,verts=[];
  const meshPoint=i=>verts[i]??=vertex(receiver,i);
  const ray=new Ray(new Vector3(),new Vector3(sign,0,0));
  let gap=Infinity;
  for(let i=0;i<index.length;i+=3){
    if(!/^(chest|abdomen)$/.test(bone(receiver,index[i])))continue;
    const a=meshPoint(index[i]),b=meshPoint(index[i+1]),c=meshPoint(index[i+2]);
    const low=Math.min(a.y,b.y,c.y),high=Math.max(a.y,b.y,c.y);
    const left=Math.min(a.z,b.z,c.z),right=Math.max(a.z,b.z,c.z);
    for(const v of samples){
      if(v.y<low || v.y>high || v.z<left || v.z>right) continue;
      ray.origin.set(origin.x-2*sign,v.y,v.z);
      if(ray.intersectTriangle(a,b,c,false,point))gap=Math.min(gap,sign*(point.x-v.x));
    }
  }
  return gap;
}

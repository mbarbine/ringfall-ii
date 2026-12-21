// tools/aerial-landmarks.js
import {Vector3,Line3} from 'three';
const p=bone=>bone.getWorldPosition(new Vector3());
const mm=n=>Math.round(n*1000);
export function airLandmarks(a,b,id){
 const ra=p(a.bones.chest),rb=p(b.bones.chest);
 const head=p(a.bones.head),hip=p(a.bones.pelvis),target=rb.clone().lerp(p(b.bones.pelvis),.22);
 const leg=a.contacts.find(c=>c.side===a.motion.lead);
 const limb=id==='aerial_kick'?p(leg.leg.tip):id==='aerial_elbow'?p(leg.arm.lower):ra.clone().lerp(hip,.22);
 const floor=a.root.position.y;
 const legGap=Math.min(...b.contacts.flatMap(({leg})=>{
  const joints=[leg.upper,leg.lower,leg.tip].map(p);
  return [0,1].map(i=>new Line3(joints[i],joints[i+1]).closestPointToPoint(limb,true,new Vector3()).distanceTo(limb));
 }));
 return {legGap:mm(legGap),gap:mm(limb.distanceTo(target)),tip:limb.toArray().map(mm),target:target.toArray().map(mm),
  head:head.toArray().map(mm),hip:hip.toArray().map(mm),height:mm(rb.y-b.root.position.y),
  clearance:mm(Math.min(head.y-.10,ra.y-.11,hip.y-.09,...a.contacts.map(c=>p(c.leg.tip).y-c.ankle.y))-floor)};
}

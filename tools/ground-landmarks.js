// tools/ground-landmarks.js
import {Vector3} from 'three';
const point=bone=>bone.getWorldPosition(new Vector3());
const mm=v=>Math.round(v*1000);
export function landmarks(owner,receiver,id){
 const lead=owner.contacts.find(c=>c.side===owner.matBeat?.side);
 const chest=point(receiver.bones.chest),head=point(receiver.bones.head);
 const target=chest.clone(),hip=point(receiver.bones.pelvis);
 let tip;
 if(lead){
  switch(id){
   case 'ground':tip=point(lead.leg.tip);break;
   case 'ground_punch':tip=point(lead.arm.tip);target.y+=.035;break;
   case 'ground_head_bop':{
    // Report the worse hand. A single fitted fist cannot qualify a double strike.
    target.copy(head);target.y+=.025;
    const hands=owner.contacts.map(c=>point(c.arm.tip));
    tip=hands.sort((a,b)=>b.distanceTo(target)-a.distanceTo(target))[0];
    break;
   }
   case 'knee_drop':tip=point(lead.leg.lower);break;
   case 'standing_stomp':case 'seated_kick':tip=point(lead.leg.tip);break;
   case 'rolling_elbow':case 'elbow_drop':tip=point(lead.arm.lower);break;
   case 'head_plunge':tip=point(owner.bones.head);target.lerp(hip,.24);target.y+=.155;break;
   case 'senton':tip=point(owner.bones.chest);target.lerp(hip,.24);target.y+=.219;break;
   case 'leg_drop':{
    const knee=point(lead.leg.lower),calf=point(lead.leg.tip).sub(knee);
    target.lerp(hip,.29);target.y+=.172;
    tip=knee.clone().addScaledVector(calf,Math.max(.22,Math.min(.78,target.clone().sub(knee).dot(calf)/calf.lengthSq())));
   }
  }
 }
 target.y+=.10;
 return {gap:tip?mm(tip.distanceTo(target)):null,delta:tip?tip.sub(target).toArray().map(mm):null,
  head:mm(head.y-receiver.root.position.y),hip:mm(hip.y-receiver.root.position.y),
  feet:receiver.contacts.map(c=>mm(point(c.leg.tip).y-receiver.root.position.y)),
  hands:receiver.contacts.map(c=>mm(point(c.arm.tip).y-receiver.root.position.y))};
}

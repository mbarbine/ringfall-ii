// src/grip-fit.js
import {Vector3,Quaternion} from "three";
import {throws} from "./spotbook.js";
import {smooth} from "./motion.js";
import {choreography} from "./movebook.js";
import {jointReach} from "./joint-constraints.js";
const socket=new Vector3(),axis=new Vector3();
const point=new Vector3(), next=new Vector3(), offset=new Vector3();
const center=new Vector3(), direction=new Vector3(), inside=new Vector3();
const from=new Quaternion(), turn=new Quaternion(), goal=new Quaternion(), parent=new Quaternion();

// Choose actual links on the posed receiver. Sleeve control transitions
// from elbow to wrist. A rack has one supporting thigh and one shoulder.
export function gripPoint(palm,actor,other,f,i,u) {
  const cast=throws[f.action];
  if(actor.rules>=39 && supportGrip(point,actor,other,f,i)) {
    const gain=supportWeight(u);
    palm.lerp(point,gain);
    return gain;
  }
  if(!cast)return 0;
  const c=actor.contacts[i],lead=c.side===cast.side;
  const {arm,leg}=other.contacts[1-i],{pelvis,chest,head}=other.bones;
  let a=pelvis,b=chest,blend=.22;
  let width=.142,depth=-.075,y=0;
  switch(cast.grip) {
    case "sleeve":
      a=lead?arm.lower:arm.upper;b=lead?arm.tip:arm.lower;
      blend=lead?.33+.47*smooth(u/.46):.31;
      width=.035;depth=-.04;break;
    case "collar":
      a=lead?head:arm.upper;b=lead?chest:arm.lower;
      blend=lead?.33:.58;width=lead?.096:.045;depth=-.046;break;
    case "bridge":
      a=lead?arm.upper:pelvis;b=lead?chest:arm.upper;
      blend=lead?.29:.21;width=lead?.036:.095;break;
    case "seat":
      a=leg.upper;b=leg.lower;
      blend=actor.rules>=33?.18+.13*smooth(u/.43):.24+.18*smooth(u/.43);
      if(actor.rules>=33 && !lead && cast.base==="gorilla_press_slam") {
        a=chest;b=pelvis;blend=.29;
      }
      width=.062;depth=-.03;y=-.055;break;
    case "rack":
      a=lead?arm.upper:leg.upper;b=lead?chest:leg.lower;
      blend=lead?.3:.42;width=.052;depth=-.035;y=-.06;break;
    case "waist":
      blend=lead?.36:.08;width=.158;depth=-.04;break;
  }
  a.getWorldPosition(point).lerp(b.getWorldPosition(next),blend);
  offset.set(c.side*width,y,depth).applyQuaternion(actor.root.quaternion);
  const gain=smooth(u/.25)*(1-smooth((u-.55)/.25));
  // Retain the link centre so cupHand can point the palm through the padded contact.
  palm.lerp(offset.add(point),gain);
  return gain;
}

export const supportWeight=u=>smooth((u-.035)/.22)*(1-smooth((u-.61)/.20));

// These are surface contacts, not the centre of a thigh or the pelvis joint.
// A horizontal rack needs separated load points; a seated bomb uses both
// proximal thighs. Sleeve/collar throws retain their own hand-control paths.
export function supportGrip(out,actor,other,f,i) {
  const shape=choreography(f.action),cast=throws[f.action];
  const grip=cast?.grip??(["bomb","drive"].includes(shape)||f.action?.startsWith("signature_dale")?"seat":
    ["rack","press"].includes(shape)?"rack":"waist");
  if(["sleeve","collar","bridge"].includes(grip) || ["lariat","drag","trip"].includes(shape))return false;
  const c=actor.contacts[i],leg=other.contacts[1-i].leg;
  const lead=c.side===(cast?.side??actor.motion.lead);
  if(grip==="seat" || grip==="rack"&&!lead) {
    leg.upper.getWorldPosition(out).lerp(leg.lower.getWorldPosition(next),grip==="seat"?.21:0);
    c.arm.upper.getWorldPosition(offset).sub(out).normalize().multiplyScalar(.132);
    offset.addScaledVector(next.set(c.side,0,0).applyQuaternion(actor.root.quaternion),.026);
  } else {
    other.bones.pelvis.getWorldPosition(out).lerp(other.bones.chest.getWorldPosition(next),
      grip==="rack"?.78:lead?.52:.12);
    c.arm.upper.getWorldPosition(offset).sub(out).normalize().multiplyScalar(grip==="rack"?.19:.183);
  }
  // At the apex of Dale's lift the near thigh can be inside the minimum
  // elbow reach. Keep the same surface radius as the grip rolls outward.
  const thighSupport=actor.responsive && grip==="seat" && f.action==="signature_dale";
  if(actor.rules>=39 && (grip==="rack" || grip==="waist" || thighSupport)){
    // A folded elbow cannot place a hand at its own shoulder. Rotate
    // the hold around the same padded surface toward the outer flank.
    const radius=offset.length(),minimum=jointReach(c.arm,0)+.008;
    c.arm.upper.getWorldPosition(socket).sub(out);
    const distance=socket.length();
    if(radius>1e-6 && distance>1e-6 && Math.abs(distance-radius)<minimum){
      socket.divideScalar(distance);
      const cosine=Math.max(-1,Math.min(1,(distance*distance+radius*radius-minimum*minimum)/(2*distance*radius)));
      axis.set(c.side,0,0).applyQuaternion(actor.root.quaternion);
      axis.addScaledVector(socket,-axis.dot(socket));
      if(axis.lengthSq()<1e-8)axis.set(0,1,0).applyQuaternion(actor.root.quaternion).cross(socket);
      axis.normalize();
      offset.copy(socket).multiplyScalar(radius*cosine).addScaledVector(axis,radius*Math.sqrt(1-cosine*cosine));
    }
  }
  (c.gripCenter??=new Vector3()).copy(out);
  out.add(offset);
  return true;
}

// Aim the palm normal from the skinned knuckle landmarks. Limit the wrist
// deviation from the posed forearm and fade out before release.
export function cupHand(actor,i,gain,target=point) {
  if(gain<=0)return;
  const hand=actor.contacts[i].arm.tip,side=i?"right":"left";
  const finger=hand.getObjectByName(side+"Middle1");
  const index=hand.getObjectByName(side+"Index1"),little=hand.getObjectByName(side+"Little1");
  if(!finger || !index || !little)return;
  hand.getWorldPosition(center);
  direction.subVectors(index.getWorldPosition(next),little.getWorldPosition(offset));
  direction.cross(finger.getWorldPosition(next).sub(center)).normalize().multiplyScalar(i?-1:1);
  inside.subVectors(actor.rules>=39 && target===point ? actor.contacts[i].gripCenter??target : target,center);
  if(inside.lengthSq()<.0001 || direction.lengthSq()<.1)return;
  hand.getWorldQuaternion(from);
  turn.setFromUnitVectors(direction,inside.normalize());
  goal.copy(from).premultiply(turn);
  from.rotateTowards(goal,.33*gain);
  hand.quaternion.copy(hand.parent.getWorldQuaternion(parent).invert()).multiply(from);
}

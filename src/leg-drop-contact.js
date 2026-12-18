// A render-only fitted landing for the grounded Jumping Leg Drop.
import {Quaternion,Vector3} from "three";
import {solveChain} from "./contact.js";
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const thigh=new Vector3(),knee=new Vector3(),surface=new Vector3(),helper=new Vector3();
const shift=new Vector3(),pole=new Vector3(),inverse=new Quaternion();
const ankle=new Vector3(),axis=new Vector3(),reach=new Vector3();
const feet=[new Vector3(),new Vector3()],poles=[new Vector3(),new Vector3()];

export function legDropContact(f,p,m) {
  if(m.version<39 || f.mode!=="mat" || f.action!=="leg_drop" || !f.matPlay ||
      f.matPlay.evade || !p || p.mode!=="grounded" || p.matPlay?.id!==f.matPlay.id || p.matPlay?.t!==f.matPlay.t || f.outside!==p.outside)return null;
  const event=m.events.findLast(e=>e.mat && e.move==="leg_drop" &&
    e.attacker===f.slot && e.defender===p.slot && e.t>=f.matPlay.t && e.t<=m.tick &&
    (e.outcome==="hit" || e.outcome==="block"));
  if(!event)return null;
  const age=m.tick-event.t;
  const weight=ease((age+(event.outcome==="hit" ? .6 : 0))/3)*(1-ease((age-5)/11));
  if(!weight)return null;
  return {weight,blocked:event.outcome==="block",side:event.side,age};
}
export function fitLegDrop(actor,f,receiver,p,m) {
  const contact=legDropContact(f,p,m);
  if(!contact || !actor || !receiver || actor.lightRig || receiver.lightRig)return;
  const leg=actor.contacts.find(c=>c.side===(contact.side??actor.matBeat?.side))?.leg;
  if(!leg || !receiver.bones.chest || !receiver.bones.pelvis)return;
  leg.upper.getWorldPosition(thigh);leg.lower.getWorldPosition(knee);
  thigh.lerp(knee,.64);
  receiver.bones.chest.getWorldPosition(surface);
  receiver.bones.pelvis.getWorldPosition(helper);
  surface.lerp(helper,.29);
  surface.y+=.272;
  if(contact.blocked) {
    // A visible forearm meets the descending leg above the rest pose.
    const ceiling=surface.y+.13;
    for(const c of receiver.contacts)if(c.arm){
      c.arm.tip.getWorldPosition(helper);
      if(Math.hypot(helper.x-surface.x,helper.z-surface.z)<.44)
        surface.y=Math.max(surface.y,Math.min(helper.y+.12,ceiling));
    }
  }
  if(!contact.blocked) {
    // The calf meets the chest in this pose, not the middle of the thigh.
    // Stay away from either joint so we never aim the boot at the receiver.
    leg.tip.getWorldPosition(ankle);
    axis.subVectors(ankle,knee);
    const u=Math.max(.22,Math.min(.78,helper.subVectors(surface,knee).dot(axis)/Math.max(1e-6,axis.lengthSq())));
    thigh.copy(knee).addScaledVector(axis,u);
    reach.subVectors(surface,thigh).setY(0).clampLength(0,.09).multiplyScalar(contact.weight);
  }
  shift.subVectors(surface,thigh);
  shift.y=Math.max(-.11,Math.min(.15,shift.y));
  shift.clampLength(0,.185).multiplyScalar(contact.weight);
  // Record the existing boot targets and bend directions. Only the rendered
  // attacker moves; the normal IK solver keeps boots above the support plane.
  for(const [i,c] of actor.contacts.entries()){
    if(!c.leg||!feet[i])continue;
    c.leg.tip.getWorldPosition(feet[i]);
    if(!contact.blocked && c.leg===leg)feet[i].add(reach);
    c.leg.lower.getWorldPosition(poles[i]);
    poles[i].sub(c.leg.upper.getWorldPosition(helper));
  }
  actor.root.getWorldQuaternion(inverse).invert();
  actor.pivot.position.add(shift.applyQuaternion(inverse));
  actor.pivot.updateWorldMatrix(false,true);
  for(const [i,c] of actor.contacts.entries()){
    if(!c.leg||!feet[i])continue;
    const floor=actor.root.position.y;
    feet[i].y=Math.max(floor+c.ankle.y,feet[i].y);
    solveChain(c.leg,feet[i],pole.copy(poles[i]),{tip:floor+c.ankle.y,bend:floor+.091});
  }
}

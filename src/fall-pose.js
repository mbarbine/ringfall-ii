// src/fall-pose.js
// Authored flight paths and impact-driven secondary joints share the match
// clock. This is a bounded reactive pose, not a rigid-body ragdoll solver.
import {Euler,Quaternion,Vector3} from "three";
import {fighters} from "./league.js";
import {choreography} from "./movebook.js";
import {throwStage} from "./performance.js";
import {smooth} from "./motion.js";
import {aimAt,solveChain,clearLiftCrown} from "./contact.js";
import {lowThrow} from "./chain.js";

const point=new Vector3(),target=new Vector3(),offset=new Vector3(),pole=new Vector3();
const belt=new Vector3(),world=new Quaternion(),turn=new Quaternion();
const rotation=new Euler();
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const spring=(age,rate=.56,decay=.13)=>age<0?0:Math.sin(age*rate)*Math.exp(-age*decay);
const baseMove=id=>id?.startsWith("signature_")?fighters[id.slice(10)]?.style.signatureBase:id;

// A short lariat/knee takedown is not an overhead lift. Anchor the hips while
// the spine unrolls toward its recorded landing footprint, over the full fall.
export function lariatFall(actor,f,owner) {
  if(f.mode!=="thrown" || f.rack || choreography(f.action)!=="lariat")return;
  const u=throwStage(f),blend=smooth(u/.2),fall=smooth((u-.2)/.8);
  const sway=Math.sin(Math.PI*fall),h=actor.hipBind.y,side=actor.motion.lead;
  const fold=/knee/.test(baseMove(f.action))?
    smooth(u/.22)*(1-smooth((u-.33)/.24)):0;
  const level=owner?Math.max(0,h-owner.hipBind.y)*1.1*fold:0;
  belt.copy(actor.hipBind).applyQuaternion(actor.pivot.quaternion).add(actor.pivot.position);
  target.set(0,h*(1-.868*fall-.16*fold)+.10*sway-level,-.998*h*fall+.12*fold);
  belt.lerp(target,blend);
  turn.setFromEuler(rotation.set(-Math.PI/2*fall+.8*fold,0,side*.17*sway));
  actor.pivot.quaternion.slerp(turn,blend);
  point.copy(actor.hipBind).applyQuaternion(actor.pivot.quaternion);
  actor.pivot.position.copy(belt).sub(point);
  actor.pivot.updateWorldMatrix(false,true);
  if(owner)clearLiftCrown(actor,owner,f,u);
  actor.root.getWorldQuaternion(world);
  for(const c of actor.contacts) {
    target.set(c.side*.23,c.ankle.y+(c.side===side?.25:.13)*sway,.045);
    actor.root.localToWorld(target);
    c.leg.tip.getWorldPosition(point).lerp(target,blend);
    pole.set(c.side*.22,fall,.9*(1-fall)).applyQuaternion(world);
    solveChain(c.leg,point,pole);
  }
}

// The selected takedown retains its contact limb. A knee drives the ribs;
// a lariat catches the upper chest, then the arm releases as the body falls.
export function lariatContact(owner,f,receiver) {
  if(!receiver || f.mode!=="throw" || f.rack || choreography(f.action)!=="lariat")return;
  const u=throwStage(f),knee=owner.rules>=39 && /knee/.test(baseMove(f.action));
  const drive=smooth(knee?u/.26:(u-.025)/.21)*(1-smooth((u-.34)/.22));
  if(!drive)return;
  const side=owner.motion.lead,c=owner.contacts[side<0?0:1];
  owner.root.getWorldQuaternion(world);
  receiver.bones.chest.getWorldPosition(target);
  target.add(offset.set(0,-.03,-.17).applyQuaternion(world));
  if(/knee/.test(baseMove(f.action))) {
    receiver.bones.pelvis.getWorldPosition(belt);
    target.lerp(belt,.22);
    c.leg.lower.getWorldPosition(point).lerp(target,drive);
    aimAt(c.leg.upper,c.leg.lower,point);
    if(owner.rules>=31)c.leg.middleFixed=owner.transition.tick;
    c.leg.upper.getWorldPosition(target);
    target.add(offset.set(side*.09,-.23,-.33).applyQuaternion(world));
    c.leg.tip.getWorldPosition(point).lerp(target,drive);
    aimAt(c.leg.lower,c.leg.tip,point);
  } else {
    target.add(offset.set(side*.13,.12,0).applyQuaternion(world));
    c.arm.tip.getWorldPosition(point).lerp(target,drive);
    pole.set(side*.9,-.18,-.16).applyQuaternion(world);
    solveChain(c.arm,point,pole);
  }
}

// Head, ribs, arms and knees have separate lag and damping. The impulse comes
// from a confirmed match event, so misses and active grips never go floppy.
export function reactToFall(actor,f,m) {
  const airborne=f.mode==="thrown" && !lowThrow(f.action);
  const down=f.mode==="down" && actor.mat && !f.matPlay;
  if(!airborne && !down)return;
  const stage=airborne?throwStage(f):0;
  if(airborne && stage<.51)return;
  const hit=down && m.events.findLast(e=>e.defender===f.slot && e.outcome==="hit" &&
    e.t>=m.tick-f.age-2 && e.t<=m.tick && m.tick-e.t<=64 && e.impulse>0);
  const force=hit?clamp(hit.impulse,0,1.4):0;
  const age=hit?m.tick-hit.t:0;
  const recover=down?1-smooth((actor.mat.rise??0)/.24):1;
  const impactAge=down?(f.landed?f.age:f.age-24):0;
  const recoil=force*spring(impactAge)*recover;
  const side=hit?.side??actor.motion.lead;
  const motion=airborne?Math.sin(Math.PI*smooth((stage-.51)/.49)):0;
  const settle=down?smooth((impactAge+1)/12)*recover:0;
  if(!motion && !force && !settle)return;
  if(force) {
    const local=force*spring(age,.64,.16)*recover;
    const torso=force*spring(age-1.6,.39,.12)*recover;
    actor.bones.head.rotateX((hit.zone==="head"?-.20:.10)*local-.07*recoil);
    actor.bones.head.rotateZ(side*.11*local);
    actor.bones.chest.rotateX((hit.zone==="body"?.15:-.09)*torso+.09*recoil);
    actor.bones.chest.rotateZ(side*.10*torso);
  }
  if(down) {
    actor.bones.head.getWorldPosition(point);
    if(point.y<actor.root.position.y+.16) {
      point.y=actor.root.position.y+.16;
      aimAt(actor.bones.chest,actor.bones.head,point);
    }
  }
  actor.root.getWorldQuaternion(world);
  for(const c of actor.contacts) {
    const lead=c.side===side,arm=c.arm,leg=c.leg;
    const lag=lead?1.5:4.5;
    const wave=force*spring(age-lag,.47,.11)*recover;
    const landing=force*spring(impactAge-(lead?0:2.6),.53,.14)*recover;
    arm.upper.rotateZ(c.side*(.24*wave+(lead?.14:-.09)*motion));
    arm.lower.rotateX(.30*wave+(lead?.27:.12)*motion);
    leg.upper.rotateX((lead?.16:-.09)*wave+.11*landing);
    leg.lower.rotateX((lead?.27:.16)*wave+(lead?.14:.32)*motion);
    // The canvas arrests each end separately; it does not push the entire
    // torso upward to rescue one late hand or boot.
    const floor=actor.root.position.y;
    leg.tip.getWorldPosition(point);
    point.y+=(floor+c.ankle.y-point.y)*(down?smooth((impactAge-3)/17)*recover:0);
    point.y=Math.max(floor+c.ankle.y,point.y);
    pole.set(c.side*.18,down?1:.34,.24).applyQuaternion(world);
    solveChain(leg,point,pole);
    arm.tip.getWorldPosition(point);
    point.y+=(floor+.06-point.y)*settle;
    if(point.y<floor+.055 || settle) {
      point.y=Math.max(point.y,floor+.055);
      pole.set(c.side,.25,-.2).applyQuaternion(world);
      solveChain(arm,point,pole);
    }
  }
}

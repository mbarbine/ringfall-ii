// src/object-pose.js
import {sections} from "./ringside-kit.js";
// Both palms carry a heavy prop. The environment renderer docks its actual
// handle between these contacts; the authority decides pickup and release.
import {Vector3,Quaternion} from "three";
import {aimAt,solveChain} from "./contact.js";
import {smooth} from "./motion.js";
import {moves} from "./league.js";
import {overheadPresentation,thrustPresentation,binSweepReach} from "./prop-presentation.js";

const target=new Vector3(),current=new Vector3(),center=new Vector3(),pole=new Vector3();
const handle=new Vector3(),reachDelta=new Vector3();
const turn=new Quaternion();
const wrist=new Vector3(),fingerPos=new Vector3(),palmAxis=new Vector3(),palmAim=new Vector3();
// The dark top rail of folding-chair.glb, not the old wrist-height proxy.
export const chairGrip=Object.freeze({y:.905,z:-.153,span:.13,palm:.68});
export function chairPalm(actor,side,out){
 const prefix=side<0?"left":"right";
 const hand=actor.bones[prefix+"Hand"],finger=actor.bones[prefix+"Middle1"];
 if(!hand)return false;
 hand.getWorldPosition(out);
 if(finger)out.lerp(finger.getWorldPosition(fingerPos),chairGrip.palm);
 return true;
}
function profile(f,gear,rules) {
  const p=f.objectMove;
  if(!p && !gear)return null;
  if(!gear && !["pickup","attack"].includes(f.mode))return null;
  const kind=p?.kind??gear.kind??gear.id;
  // The named swing owns its path even when the carried prop changes.
  const move=p?.moveId??f.action;
  const style=move?.endsWith("_sweep")?"chair_sweep":move?.endsWith("_overhead")?"bin_overhead":
    move?.endsWith("_thrust")?"chair_thrust":p?.style??"hold";
  return {kind,side:p?.side??1,style,thrust:thrustPresentation(f,moves[move],rules),overhead:overheadPresentation(f,moves[move],rules),release:p?.releaseAt??(kind==="bin"?11:9)};
}

export function objectBody(actor,f,gear,occupied=false) {
  const p=profile(f,gear,actor.rules);actor.objectPose=p;
  if(!p)return;
  const pivot=actor.pivot;
  if(f.mode==="pickup") {
    const bend=Math.sin(Math.PI*smooth(f.age/30));
    pivot.rotation.x=.46*bend;pivot.position.y=-.21*bend;
    // Rotate into the pickup from the hips. A bend about the boot origin
    // would advance the whole torso past the handle as the chair rises.
    if(occupied && p.kind==="chair")pivot.position.z-=actor.hipBind.y*Math.sin(pivot.rotation.x);
    return;
  }
  if(f.mode!=="attack")return;
  const throwing=f.action==="prop_throw",wind=throwing?p.release:19.2;
  const load=smooth(f.age/wind),follow=smooth((f.age-wind)/14),recover=smooth((f.age-wind-17)/20);
  if(p.thrust){
    const {load,reach,extension}=p.thrust;
    pivot.rotation.x=-.06*load+(.025+.085*extension)*reach;
    pivot.rotation.y=p.side*.08*load;
    pivot.position.y-=.07*load+.035*reach;
    pivot.position.z+=.11*extension*reach-.035*load;
    return;
  }
  if(p.overhead){
    const {load,strike,active}=p.overhead;
    pivot.rotation.x=(-.12*load+.39*strike)*active;
    pivot.rotation.y=p.side*(.10*load-.18*strike)*active;
    pivot.position.y-=.12*strike*active;
    pivot.position.z+=.085*strike*active;
    return;
  }
  const drive=load*(1-recover),sweep=p.style==="chair_sweep";
  pivot.rotation.x=.17*(1-follow)*load+.28*follow*(1-recover);
  pivot.rotation.y=p.side*(sweep?-.52*load+.96*follow:.10*load-.18*follow)*(1-recover);
  pivot.position.y-=.12*drive;
  pivot.position.x+=p.side*.057*drive;
  pivot.position.z+=.085*follow*(1-recover);
  // The named bin sweep reaches the recorded low-contact lane with its
  // weight behind both handles. Author this before planted-foot and hand IK,
  // from the native clock, so misses and replay seeks keep the same arc.
  if(p.kind==="bin")pivot.position.z+=.28*binSweepReach(f,moves[f.action],actor.rules);
}

// Reserve the actual projected depth in front of both palms. Measure
// distance on admission, so the prop cannot follow a dodge or a miss.
function sectionStroke(p,f,center){
  const spec=sections[p.kind],range=f.objectMove?.range;
  if(!spec || !Number.isFinite(range))return;
  const wind=p.overhead?.contact??Math.ceil(moves[f.action].anticipationDuration*60);
  const strike=p.thrust?.reach??(p.overhead?p.overhead.strike*p.overhead.active:
    smooth(f.age/wind)*(1-smooth((f.age-wind-3)/17)));
  const pitch=p.thrust?.pitch??p.overhead?.pitch??.15;
  const edge=pitch<0?spec.profile.grip:spec.height-spec.profile.grip;
  const depth=2*spec.rz*Math.cos(pitch)+edge*Math.abs(Math.sin(pitch));
  const target=Math.max(.32,Math.min(.91,range-depth-.14));
  center.z+=(target-center.z)*strike;
}

export function objectHands(actor,f,gear,clearance=Infinity) {
  const p=actor.objectPose;
  if(!p)return;
  actor.root.getWorldQuaternion(turn);
  actor.bones.chest.getWorldPosition(center);actor.root.worldToLocal(center);
  center.y-=.17;center.z+=.41;
  // A deep pickup bends the chest forward. Limit the rail in root space
  // so the seat has room to swing up between the two sets of knees.
  if(f.mode==="ready" && p.kind==="chair")center.z=Math.min(center.z,Math.max(.46,clearance-.52));
  const span=p.kind==="bin"?.24:chairGrip.span;
  let weight=1;
  if(f.mode==="pickup" && f.objectMove) {
    center.set(f.objectMove.x,actor.root.position.y+(sections[p.kind]?.profile.grip??(p.kind==="bin"?.52:chairGrip.y)),f.objectMove.z);
    actor.root.worldToLocal(center);weight=smooth((f.age+1)/11);
  } else if(f.mode==="attack") {
    const throwing=f.action==="prop_throw",wind=throwing?p.release:19.2;
    const load=smooth(f.age/wind),strike=smooth((f.age-wind*.62)/(wind*.38+5));
    const recover=smooth((f.age-wind-12)/22),active=1-recover;
    if(throwing) {
      center.y+=(.53*load-.38*strike)*active;
      center.z+=(-.15*load+.48*strike)*active;
    } else if(p.thrust) {
      const {load,reach,extension}=p.thrust;
      center.y+=.05*load+(p.kind==="chair"?.40:.09)*reach;
      center.z+=-.12*load+(-.06+(p.kind==="chair"?.19:.28)*extension)*reach;
    } else if(p.overhead) {
      const {load,strike,active}=p.overhead;
      center.y+=(.80*load-(p.kind==="chair"?.55:.91)*strike)*active;
      center.z+=(-.15*load+(p.kind==="chair"?.26:.35)*strike)*active;
    } else if(p.style==="bin_overhead") {
      center.y+=(.80*load-.91*strike)*active;
      center.z+=(-.15*load+.35*strike)*active;
    } else if(p.style==="chair_sweep") {
      center.x+=p.side*(-.48*load+.92*strike)*active;
      center.y+=(.15*load-.09*strike)*active;
      center.z+=.14*strike*active;
    } else {
      center.z+=(-.14*load+.39*strike)*active;
      center.y+=(.10*load-.08*strike)*active;
    }
    sectionStroke(p,f,center);
  }
  actor.root.localToWorld(center);
  // Preserve the handle width while fitting its centre to the intersection
  // of both reach spheres. Independent clamping tears one palm off the prop.
  if(f.mode!=="pickup")for(let iteration=0;iteration<5;iteration++)for(const c of actor.contacts) {
    target.copy(center).add(handle.set(c.side*span,0,0).applyQuaternion(turn));
    c.arm.upper.getWorldPosition(current);reachDelta.subVectors(target,current);
    const distance=reachDelta.length(),reach=(c.arm.first+c.arm.second)*.975;
    if(distance>reach)center.addScaledVector(reachDelta,-(distance-reach)/distance);
  }
  actor.objectGrip={kind:p.kind,center:center.clone(),span};
  for(const c of actor.contacts) {
    target.copy(center).add(handle.set(c.side*span,0,0).applyQuaternion(turn));
    c.arm.tip.getWorldPosition(current);target.lerp(current,1-weight);
    pole.set(c.side*.72,-.9,-.18).applyQuaternion(turn);
    solveChain(c.arm,target,pole);
    if(p.kind==="chair" || sections[p.kind]){
      const finger=actor.bones[c.side<0?"leftMiddle1":"rightMiddle1"];
      if(!finger)continue;
      // Face the fingers across the rail, not along it. Keep the bend in
      // the approach direction of the real forearm.
      c.arm.tip.getWorldPosition(wrist);
      palmAim.subVectors(wrist,c.arm.lower.getWorldPosition(current));
      palmAxis.set(1,0,0).applyQuaternion(turn);
      palmAim.addScaledVector(palmAxis,-palmAim.dot(palmAxis));
      if(palmAim.lengthSq()>1e-6){
        palmAim.normalize().add(wrist);
        aimAt(c.arm.tip,finger,palmAim);
      }
    }
  }
}

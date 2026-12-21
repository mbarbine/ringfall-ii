// src/object-pose.js
// Both palms carry a heavy prop. The environment renderer docks its actual
// handle between these contacts; the authority decides pickup and release.
import {Vector3,Quaternion} from "three";
import {solveChain} from "./contact.js";
import {smooth} from "./motion.js";
import {moves} from "./league.js";
import {overheadPresentation} from "./prop-presentation.js";

const target=new Vector3(),current=new Vector3(),center=new Vector3(),pole=new Vector3();
const handle=new Vector3(),reachDelta=new Vector3();
const turn=new Quaternion();
function profile(f,gear,rules) {
  const p=f.objectMove;
  if(!p && !gear)return null;
  if(!gear && !["pickup","attack"].includes(f.mode))return null;
  const kind=p?.kind??gear.kind??gear.id;
  // The named swing owns its path even when the carried prop changes.
  const move=p?.moveId??f.action;
  const style=move?.endsWith("_sweep")?"chair_sweep":move?.endsWith("_overhead")?"bin_overhead":
    move?.endsWith("_thrust")?"chair_thrust":p?.style??"hold";
  return {kind,side:p?.side??1,style,overhead:overheadPresentation(f,moves[move],rules),release:p?.releaseAt??(kind==="bin"?11:9)};
}

export function objectBody(actor,f,gear) {
  const p=profile(f,gear,actor.rules);actor.objectPose=p;
  if(!p)return;
  const pivot=actor.pivot;
  if(f.mode==="pickup") {
    const bend=Math.sin(Math.PI*smooth(f.age/30));
    pivot.rotation.x=.46*bend;pivot.position.y=-.21*bend;
    return;
  }
  if(f.mode!=="attack")return;
  const throwing=f.action==="prop_throw",wind=throwing?p.release:19.2;
  const load=smooth(f.age/wind),follow=smooth((f.age-wind)/14),recover=smooth((f.age-wind-17)/20);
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
}

export function objectHands(actor,f,gear) {
  const p=actor.objectPose;
  if(!p)return;
  actor.root.getWorldQuaternion(turn);
  actor.bones.chest.getWorldPosition(center);actor.root.worldToLocal(center);
  center.y-=.17;center.z+=.41;
  const span=p.kind==="bin"?.24:.18;
  let weight=1;
  if(f.mode==="pickup" && f.objectMove) {
    center.set(f.objectMove.x,actor.root.position.y+(p.kind==="bin"?.52:.76),f.objectMove.z);
    actor.root.worldToLocal(center);weight=smooth((f.age+1)/11);
  } else if(f.mode==="attack") {
    const throwing=f.action==="prop_throw",wind=throwing?p.release:19.2;
    const load=smooth(f.age/wind),strike=smooth((f.age-wind*.62)/(wind*.38+5));
    const recover=smooth((f.age-wind-12)/22),active=1-recover;
    if(throwing) {
      center.y+=(.53*load-.38*strike)*active;
      center.z+=(-.15*load+.48*strike)*active;
    } else if(p.overhead) {
      const {load,strike,active}=p.overhead;
      center.y+=(.80*load-.91*strike)*active;
      center.z+=(-.15*load+.35*strike)*active;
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
  }
}

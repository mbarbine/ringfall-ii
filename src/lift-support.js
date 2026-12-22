// src/lift-support.js
// Solve the receiver and the carrier's reachable support points together.
// This changes the rendered paired pose, never the recorded landing path.
import {Quaternion,Vector3} from "three";
import {supportGrip,supportWeight} from "./grip-fit.js";
import {throwStage} from "./performance.js";
import {lowThrow} from "./chain.js";
import {clearLiftCrown,solveChain} from "./contact.js";
import {smooth} from "./motion.js";
import {choreography} from "./movebook.js";
import {supportAdjustment} from "./paired-motion.js";
import {liftSupportFade} from "./lift-support-envelope.js";

const target=new Vector3(),shoulder=new Vector3(),delta=new Vector3(),shift=new Vector3();
const inverse=new Quaternion();
const normal=new Vector3(),axis=new Vector3(),arc=new Quaternion();
export function fitLiftSupport(owner,receiver,f,p) {
  if(!owner || !receiver || !p || f.mode!=="throw" || p.mode!=="thrown" ||
    f.rack || lowThrow(f.action) || f.rear)return;
  // Let the released body follow its flight path. Carrying a reach
  // correction past release makes it catch up abruptly in the last frames.
  const u=throwStage(f);
  // A turn-out lands on the physical flight clock even when rotation lags.
  const release=p.releaseMove?.escape ? Math.max(u,p.age/p.duration) : u;
  const weight=supportWeight(u)*(owner.rules>=39?liftSupportFade(release):1-smooth((u-.48)/.15));
  owner.supportResidual=0;
  if(!weight)return;
  if(owner.rules>=39){
    // Bound cumulative receiver correction, not only each solver iteration.
    // Crown clearance is still resolved independently by the existing fit.
    const contacts=()=>{
      const list=[];
      for(let i=0;i<2;i++){
        if(!supportGrip(target,owner,receiver,f,i))continue;
        const arm=owner.contacts[i].arm;arm.upper.getWorldPosition(shoulder);
        delta.subVectors(target,shoulder);
        list.push({x:delta.x,y:delta.y,z:delta.z,reach:(arm.first+arm.second)*.97});
      }
      return list;
    };
    // The travel bound must cover the measured grip deficit: a flat cap
    // below the deficit strands the difference as a permanent miss, most
    // visibly when a smaller carrier lifts the widest receiver. Travel is
    // still bounded — never more than the deficit actually measured.
    // A fractional load is a weight on the whole solve. Reapplying even a
    // small correction six times at pickup effectively snaps to full reach.
    const entry=smooth((u-.035)/.22);
    const gain=entry<1 ? 1-Math.pow(1-entry,1/6) : weight;
    let budget=Math.max(.34,supportAdjustment(contacts(),0,0).residual)*weight,
      previous=Infinity;
    for(let iteration=0;iteration<6&&budget>1e-5;iteration++){
      const correction=supportAdjustment(contacts(),gain,budget);
      // Grip correction and crown clearance are opposing projections;
      // alternating them only converges over several passes. Tolerate a
      // non-improving pass early, as the pre-bound loop did, instead of
      // abandoning the fit with the deficit still open.
      if(correction.residual<=1e-5||
        iteration>=3&&correction.residual>=previous-1e-5)break;
      previous=correction.residual;shift.set(correction.x,correction.y,correction.z);
      const distance=shift.length();if(distance<1e-6)break;budget-=distance;
      receiver.root.getWorldQuaternion(inverse).invert();
      receiver.pivot.position.add(shift.applyQuaternion(inverse));
      receiver.pivot.updateWorldMatrix(true,true);
      clearLiftCrown(receiver,owner,p,throwStage(p),gain);
    }
    owner.supportResidual=supportAdjustment(contacts(),0,0).residual;
    return;
  }
  let error=0,previousError=Infinity;
  const iterations=owner.rules>=39?6:3;
  for(let iteration=0;iteration<iterations;iteration++) {
    shift.set(0,0,0);let count=0;error=0;
    for(let i=0;i<2;i++) {
      if(!supportGrip(target,owner,receiver,f,i))continue;
      const arm=owner.contacts[i].arm;
      arm.upper.getWorldPosition(shoulder);
      delta.subVectors(target,shoulder);
      const distance=delta.length(),reach=(arm.first+arm.second)*.97;
      const excess=Math.max(0,distance-reach);
      error=Math.max(error,excess);
      if(excess>0){shift.addScaledVector(delta,-excess/distance);count++;}
    }
    if(!count)break;
    // A short carrier may need another projection after crown clearance.
    // Stop if the coupled contacts no longer converge; never stretch a link
    // or spend the correction after the authored release.
    if(iteration>=3 && error>=previousError-1e-5)break;
    previousError=error;
    shift.multiplyScalar(weight/count).clampLength(0,.14);
    receiver.root.getWorldQuaternion(inverse).invert();
    receiver.pivot.position.add(shift.applyQuaternion(inverse));
    receiver.pivot.updateWorldMatrix(true,true);
    clearLiftCrown(receiver,owner,p,throwStage(p));
  }
  owner.supportResidual=error;
}

export function braceLiftReceiver(receiver,owner,f) {
  if(!owner || f.mode!=="thrown" || f.rack || f.rear || lowThrow(f.action))return;
  const shape=choreography(f.action);
  if(!["bomb","drive"].includes(shape) && !f.action?.startsWith("signature_dale"))return;
  const u=throwStage(f),weight=smooth((u-.13)/.17)*(1-smooth((u-.57)/.18));
  if(!weight)return;
  for(const c of receiver.contacts) {
    owner.bones.head.getWorldPosition(target);
    target.add(delta.set(-c.side*.17,-.035,.015).applyQuaternion(owner.root.quaternion));
    c.arm.tip.getWorldPosition(shoulder);target.lerp(shoulder,1-weight);
    delta.set(c.side*.72,-.58,.12).applyQuaternion(receiver.root.quaternion);
    solveChain(c.arm,target,delta);
  }
}

// After a reversal both fighters can be planted well inside ordinary
// guard spacing. Split the remaining clearance over both spines. Rotating
// about each abdomen leaves the pelvis and the two boot anchors intact.
export function clearRecoveryHeads(a,b){
  a.bones.head.getWorldPosition(shoulder);
  b.bones.head.getWorldPosition(target);
  normal.subVectors(target,shoulder);
  const gap=normal.length();
  if(gap>=.275 || gap<1e-5)return;
  normal.divideScalar(gap);
  const amount=(.275-gap)*.5;
  leanAway(a,shoulder,-amount);
  leanAway(b,target,amount);
}

function leanAway(actor,point,amount){
  const joint=actor.bones.abdomen;
  if(!joint?.parent)return;
  joint.getWorldPosition(shift);
  delta.subVectors(point,shift);
  axis.crossVectors(delta,normal);
  const gain=axis.length();
  if(gain<1e-5)return;
  axis.divideScalar(gain).applyQuaternion(joint.parent.getWorldQuaternion(inverse).invert());
  const angle=Math.max(-.14,Math.min(.14,amount/Math.max(.25,gain)));
  joint.quaternion.premultiply(arc.setFromAxisAngle(axis,angle));
  joint.updateWorldMatrix(false,true);
}

// Preserve the fitted pelvis and sole positions. Turn the receiving
// shoulder girdle away when the two head centres crowd during pickup.
export function separateSignatureHeads(owner,receiver,f){
  if(!f.action?.startsWith("signature_") || f.mode!=="throw" || f.age>f.duration*.67)return;
  const {head,chest}=receiver.bones;
  owner.bones.head.getWorldPosition(shoulder);
  head.getWorldPosition(target);
  normal.subVectors(target,shoulder);
  const d=normal.length();
  if(d>=.253 || d<1e-5)return;
  chest.getWorldPosition(shift);
  delta.subVectors(target,shift);
  axis.crossVectors(delta,normal.divideScalar(d));
  const gain=axis.length();
  if(gain<1e-5)return;
  axis.divideScalar(gain).applyQuaternion(chest.parent.getWorldQuaternion(inverse).invert());
  const angle=Math.min(.26,(.253-d)/Math.max(.16,gain));
  chest.quaternion.premultiply(arc.setFromAxisAngle(axis,angle));
  chest.updateWorldMatrix(false,true);
}

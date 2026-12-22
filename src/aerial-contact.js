// src/aerial-contact.js
// Fit a committed elbow landing to the receiving skeleton. The move clock,
// target and hit result remain owned by the match simulation.
import {Quaternion,Vector3} from "three";
import {moves} from "./league.js";
import {smooth} from "./motion.js";
import {aimAt,solveChain} from "./contact.js";
import {elbowRecovery} from "./aerial-recovery.js";
import {cornerTakeoffHeight} from "./paired-motion.js";

const target=new Vector3(),point=new Vector3(),hips=new Vector3(),normal=new Vector3();
const offset=new Vector3(),pole=new Vector3(),world=new Quaternion(),inverse=new Quaternion();

export function fitAerialElbow(actor,f,receiver,p) {
  if(!actor || !receiver || !p || f.mode!=="attack" || f.action!=="aerial_elbow" ||
      !f.airFrom || f.airFrom.miss || f.outside!==p.outside)return;
  const impact=Math.ceil(moves.aerial_elbow.anticipationDuration*60),age=f.age-impact;
  const {recovery,release}=actor.rules>=39?elbowRecovery(age,f.duration,impact,receiver.mat?.rise??0):
    {recovery:smooth((age-24)/(f.duration-impact-24)),release:1};
  let weight=smooth((age+18)/18)*(1-recovery)*release*
    (f.airFrom.grounded?1:smooth(age/7));
  if(!weight)return;
  // Prepare only along the committed line. A fleeing target must never pull
  // a missed elbow sideways. After a hit, follow the receiver into the fall.
  if(!f.airFrom.connected) {
    if(p.mode!=="down" || !f.airFrom.grounded)return;
    const departure=Math.hypot(p.x-Math.sin(p.angle)*1.2-f.airFrom.toX,
      p.z-Math.cos(p.angle)*1.2-f.airFrom.toZ);
    weight*=1-smooth((departure-.1)/.55);
    weight*=smooth((p.duration-p.age-8)/22);
  }
  if(!weight)return;
  if(f.airFrom.connected && p.mode!=="down")return;
  const side=actor.motion.lead,arm=actor.contacts[side<0?0:1].arm;
  // Fold the forearm across the ribs before loading the elbow. The old
  // downward upper arm left the torso suspended a full arm-length above it.
  actor.root.getWorldQuaternion(world);
  arm.upper.getWorldPosition(hips);
  offset.set(-side*.94,.22,-.23).normalize().multiplyScalar(arm.first)
    .applyQuaternion(world);
  target.copy(hips).add(offset);
  arm.lower.getWorldPosition(point).lerp(target,weight);
  aimAt(arm.upper,arm.lower,point);
  actor.bones.chest.getWorldPosition(target);
  target.add(offset.set(side*.12,.12,.08).applyQuaternion(world));
  arm.tip.getWorldPosition(point).lerp(target,weight);
  aimAt(arm.lower,arm.tip,point);
  receiver.bones.chest.getWorldQuaternion(world);
  normal.set(0,0,1).applyQuaternion(world).normalize();
  receiver.bones.chest.getWorldPosition(target);
  receiver.bones.pelvis.getWorldPosition(hips);
  target.lerp(hips,.23).addScaledVector(normal,.205);
  if(age<0) {
    // Preserve the airborne arc while bringing the landing point into line.
    // Pulling directly toward the mat early would cut the jump short.
    const flight=Math.min(1,f.age/(moves.aerial_elbow.anticipationDuration*60));
    target.y+=(actor.rules>=39?(f.airFrom?.launchHeight??cornerTakeoffHeight(f.airFrom.lift)):1.12*(f.airFrom.lift??1))*(1-flight)+.84*Math.sin(Math.PI*flight)+
      .55*actor.hipBind.y*(1-smooth(flight));
  }
  arm.lower.getWorldPosition(point);
  offset.subVectors(target,point).multiplyScalar(weight);
  actor.root.getWorldQuaternion(inverse).invert();
  actor.pivot.position.add(offset.applyQuaternion(inverse));
  actor.pivot.updateWorldMatrix(false,true);
  actor.root.getWorldQuaternion(world);
  const settle=smooth((age-3)/16)*(1-recovery)*release;
  for(const c of actor.contacts) {
    c.leg.tip.getWorldPosition(point);
    const floor=actor.root.position.y+c.ankle.y;
    point.y+=(floor-point.y)*settle;
    if(point.y>=floor && !settle)continue;
    point.y=Math.max(floor,point.y);
    pole.set(c.side*.35,.2,1).applyQuaternion(world);
    solveChain(c.leg,point,pole);
  }
  if(!f.airFrom.connected)return;
  const free=actor.contacts[side<0?1:0].arm;
  free.upper.getWorldPosition(target);
  target.y=actor.root.position.y+.075;
  target.add(offset.set(-side*.04,0,.11).applyQuaternion(world));
  // Blend toward a reachable post. A floor target more than an arm away
  // pulls the free wrist down too quickly during the first few frames.
  if(actor.rules>=39){
    free.upper.getWorldPosition(hips);
    target.sub(hips).clampLength(0,free.first+free.second).add(hips);
  }
  free.tip.getWorldPosition(point).lerp(target,smooth(age/(actor.rules>=39?11:8))*(1-recovery)*release);
  pole.set(-side*.7,-.4,.4).applyQuaternion(world);
  solveChain(free,point,pole);
  // The receiver folds one forearm toward the impact and posts the other.
  // This is a contact reaction, so a missed dive never produces the brace.
  const brace=smooth(age/4)*(1-smooth((age-7)/17))*release;
  receiver.root.getWorldQuaternion(world);
  for(const c of receiver.contacts) {
    const near=c.side===-side;
    if(near) {
      receiver.bones.chest.getWorldPosition(target);
      target.addScaledVector(normal,.17);
      target.add(offset.set(c.side*.16,0,-.045).applyQuaternion(world));
    } else {
      target.set(c.side*.43,.075,-.91*receiver.hipBind.y);
      receiver.root.localToWorld(target);
    }
    c.arm.tip.getWorldPosition(point).lerp(target,brace);
    pole.set(c.side,.28,.24).applyQuaternion(world);
    solveChain(c.arm,point,pole);
  }
}

// A committed frog splash uses the two rendered trunk landmarks, not an
// attacker-height cushion. The receiver can recover without pulling the diver.
export function fitFrogSplash(actor,f,receiver,p) {
  if(!actor || actor.rules<39 || !receiver || !p || f.mode!=="attack" ||
      f.action!=="frog_splash" || !f.airFrom?.connected || f.airFrom.miss ||
      p.mode!=="down" || f.outside!==p.outside ||
      !actor.bones.chest || !actor.bones.pelvis || !receiver.bones.chest || !receiver.bones.pelvis)return;
  const age=f.age-Math.ceil(moves.frog_splash.anticipationDuration*60);
  if(age<0 || age>=24)return;
  const receiverRise=receiver.mat?.rise??0;
  const weight=smooth((age+1)/4)*(1-smooth((age-8)/16))*(1-smooth(receiverRise/.22));
  if(!weight)return;
  receiver.bones.chest.getWorldPosition(target);
  receiver.bones.pelvis.getWorldPosition(hips);
  target.lerp(hips,.28);
  target.y+=.30;
  actor.bones.chest.getWorldPosition(point);
  actor.bones.pelvis.getWorldPosition(hips);
  point.lerp(hips,.28);
  offset.subVectors(target,point);
  const lateral=Math.hypot(offset.x,offset.z);
  const overlap=1-smooth((lateral-.52)/.26);
  if(!overlap)return;
  const slide=Math.min(1,.16/Math.max(.001,lateral));
  offset.x*=slide;offset.z*=slide;
  const floor=actor.root.position.y+.12;
  offset.y=Math.max(-.22,Math.min(.16,offset.y));
  if(actor.bones.head)offset.y=Math.max(offset.y,Math.min(0,floor-actor.bones.head.getWorldPosition(hips).y));
  offset.multiplyScalar(weight*overlap);
  actor.root.getWorldQuaternion(inverse).invert();
  actor.pivot.position.add(offset.applyQuaternion(inverse));
  actor.pivot.updateWorldMatrix(false,true);
}

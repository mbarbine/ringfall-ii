// src/knee-hinge.js
import {Matrix4,Quaternion,Vector3} from "three";
import {contactZone} from "./impact.js";

const origin=new Vector3(),knee=new Vector3(),ankle=new Vector3(),line=new Vector3();
const across=new Vector3(),up=new Vector3(),front=new Vector3(),axis=new Vector3();
const frame=new Matrix4(),world=new Quaternion(),parent=new Quaternion(),swing=new Quaternion();
const heel=new Quaternion();
const localX=new Vector3(1,0,0);

const down=new Vector3(0,-1,0),plane=new Vector3(),outside=new Vector3();
// Transport the bend plane with the pelvis. At full extension the
// two bones are nearly collinear and their cross product is unstable.
function standingAxis(frameQ,side,profile){
  axis.copy(down).applyQuaternion(frameQ);
  swing.setFromUnitVectors(axis,line);
  across.copy(localX).applyQuaternion(frameQ).applyQuaternion(swing);
  const opening=.17+(.68+profile.knee)*Math.min(1,Math.max(0,1-axis.dot(line)));
  across.applyAxisAngle(line,-side*opening);
}

// Constrain thigh elevation relative to the pelvis, not the world.
// Choose the outside solution on the hip-to-ankle circle. The knee can
// move around that circle without moving the ankle or changing link lengths.
function hipCone(side,first,along,height){
  const axial=axis.dot(line);
  plane.copy(axis).addScaledVector(line,-axial);
  const radius=plane.length();
  if(radius<1e-4 || height<1e-5)return;
  plane.divideScalar(radius);
  // Open gradually before reaching the limit so a nearly straight
  // strike and its first recoil frame share the same bend plane.
  const lift=Math.max(0,Math.min(1,(.78-axial)/.77));
  if(!lift)return;
  const min=(Math.cos(2.17)*first-axial*along)/(radius*height);
  const angle=Math.max(1.23+.36*Math.max(0,-axial),Math.acos(Math.min(1,Math.max(-1,-min))));
  outside.crossVectors(line,plane);
  plane.multiplyScalar(-Math.cos(angle)).addScaledVector(outside,side*Math.sin(angle));
  front.lerp(plane,lift*lift*(3-2*lift)).normalize();
  across.crossVectors(front,line);
}

// Limit swivel about the hip-to-ankle ray, never the ankle itself.
// Ignore old strikes and rewinds, including repeated actions in a chain.
function steadyPlane(leg,tick,age){
  const prev=leg.kickPlane??={axis:new Vector3(),ray:new Vector3(),tick:-Infinity};
  const dt=tick-prev.tick;
  if(dt>=0 && dt<=4 && age>=dt && Math.abs(age-prev.age-dt)<1e-4){
    swing.setFromUnitVectors(prev.ray,line);
    plane.copy(prev.axis).applyQuaternion(swing);
    const turn=Math.atan2(line.dot(outside.crossVectors(plane,across)),plane.dot(across));
    const cap=.36*dt;
    across.copy(plane).applyAxisAngle(line,Math.min(cap,Math.max(-cap,turn)));
    front.crossVectors(line,across);
  }
  prev.ray.copy(line);
  prev.axis.copy(across);
  prev.tick=tick;
  prev.age=age;
}

// Match the local bone axes to the rig's actual child offsets. The fitted
// meshes have small bind offsets, so assuming a perfectly vertical shin
// would move a boot that has already been placed at a contact point.
function bindFrame(offset){
  const y=offset.clone().normalize().negate();
  const x=localX.clone().projectOnPlane(y).normalize();
  return new Quaternion().setFromRotationMatrix(frame.makeBasis(x,y,front.crossVectors(x,y))).invert();
}

function orient(bone,from,to,bind){
  up.subVectors(from,to).normalize();
  front.crossVectors(across,up).normalize();
  world.setFromRotationMatrix(frame.makeBasis(across,up,front)).multiply(bind);
  bone.quaternion.copy(bone.parent.getWorldQuaternion(parent).invert()).multiply(world);
  bone.updateWorldMatrix(false,false);
}

// The boot is already fitted. Solve the free swivel around hip-to-ankle,
// then put BOTH bone frames on the same hinge. A shortest-arc aim on each
// link independently permits a half turn of axial twist under compression.
export function fitKnee(actor,foot,tick,guided){
  const leg=foot.leg;
  const {upper,lower,tip,first,second}=leg;
  upper.getWorldPosition(origin);
  lower.getWorldPosition(knee);
  tip.getWorldPosition(ankle);
  line.subVectors(ankle,origin);
  const span=line.length();
  if(span<1e-5)return;
  line.divideScalar(span);
  const frameQ=actor.pivot.getWorldQuaternion(world);
  const back=actor.transition.action==="spinning_back_kick";
  if(back)tip.getWorldQuaternion(heel);
  const standing=guided?.heel && leg.middleFixed!==tick && !back &&
    (contactZone(actor.transition.action)==="head" || actor.transition.action==="front_kick" || actor.transition.action==="side_kick");
  if(!standing && (leg.middleFixed===tick || guided || back)){
    // Knee landmarks, authored chambers and the reverse heel already
    // have an explicit bend plane. Preserve it and remove axial twist.
    across.crossVectors(up.subVectors(knee,origin),line).normalize();
  }else{
    if(standing)standingAxis(frameQ,foot.side,guided);
    else {
      axis.set(1,0,-foot.side*.17).applyQuaternion(frameQ);
      across.copy(axis).projectOnPlane(line);
      if(across.lengthSq()<.04)
        across.crossVectors(front.set(0,0,1).applyQuaternion(frameQ),line);
      across.normalize();
    }
    const along=(first*first-second*second+span*span)/(2*span);
    const height=Math.sqrt(Math.max(0,first*first-along*along));
    front.crossVectors(line,across);
    if(standing){
      hipCone(foot.side,first,along,height);
      steadyPlane(leg,tick,actor.transition.age);
    }
    knee.copy(origin).addScaledVector(line,along).addScaledVector(front,height);
  }
  if(across.lengthSq()<.9)return;
  orient(upper,origin,knee,leg.thighBind??=bindFrame(lower.position));
  orient(lower,knee,ankle,leg.shinBind??=bindFrame(tip.position));
  // Keep the boot on the shin. Extend the instep on a folded free leg
  // and present the sole on extension, without rolling the ankle sideways.
  const bend=up.subVectors(knee,origin).angleTo(front.subVectors(ankle,knee));
  if(back)tip.quaternion.copy(lower.getWorldQuaternion(parent).invert()).multiply(heel);
  else {
    const point=standing ? .54*Math.min(1,Math.max(0,.6+line.y))*(1-.45*Math.sin(bend)) : 0;
    tip.quaternion.copy(actor.rest.get(tip)).multiply(swing.setFromAxisAngle(localX,.24*Math.sin(bend)+point));
  }
}

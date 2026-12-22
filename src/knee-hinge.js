// src/knee-hinge.js
import {Matrix4,Quaternion,Vector3} from "three";

const origin=new Vector3(),knee=new Vector3(),ankle=new Vector3(),line=new Vector3();
const across=new Vector3(),up=new Vector3(),front=new Vector3(),axis=new Vector3();
const frame=new Matrix4(),world=new Quaternion(),parent=new Quaternion(),swing=new Quaternion();
const heel=new Quaternion();
const localX=new Vector3(1,0,0);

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
  if(leg.middleFixed===tick || guided || back){
    // Knee landmarks, authored chambers and the reverse heel already
    // have an explicit bend plane. Preserve it and remove axial twist.
    across.crossVectors(up.subVectors(knee,origin),line).normalize();
  }else{
    axis.set(1,0,-foot.side*.17).applyQuaternion(frameQ);
    across.copy(axis).projectOnPlane(line);
    if(across.lengthSq()<.04)
      across.crossVectors(front.set(0,0,1).applyQuaternion(frameQ),line);
    across.normalize();
    const along=(first*first-second*second+span*span)/(2*span);
    const height=Math.sqrt(Math.max(0,first*first-along*along));
    front.crossVectors(line,across);
    knee.copy(origin).addScaledVector(line,along).addScaledVector(front,height);
  }
  if(across.lengthSq()<.9)return;
  orient(upper,origin,knee,leg.thighBind??=bindFrame(lower.position));
  orient(lower,knee,ankle,leg.shinBind??=bindFrame(tip.position));
  // Keep the boot on the shin. Extend the instep on a folded free leg
  // and present the sole on extension, without rolling the ankle sideways.
  const bend=up.subVectors(knee,origin).angleTo(front.subVectors(ankle,knee));
  if(back)tip.quaternion.copy(lower.getWorldQuaternion(parent).invert()).multiply(heel);
  else tip.quaternion.copy(actor.rest.get(tip)).multiply(swing.setFromAxisAngle(localX,.24*Math.sin(bend)));
}

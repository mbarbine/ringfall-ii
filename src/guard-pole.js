import {Quaternion,Vector3} from "three";
import {smooth} from "./motion.js";

const shoulder=new Vector3(),offset=new Vector3(),inverse=new Quaternion();

// A high wrist can aim almost exactly up the old down-and-back elbow
// guide. Its projection onto the bend plane then reverses as the guard
// opens or closes. Turn the guide forward before that singularity. Keep
// the original wrist target, outward side and anatomical clearance solve.
export function guideRaisedGuard(arm,target,localPole){
  const rise=target.y-arm.upper.getWorldPosition(shoulder).y;
  const high=smooth((rise/arm.first-.15)/.35);
  localPole.z+=(.7-localPole.z)*high;
}

// In a planted kick the balancing hand can tuck directly beside the
// shoulder. A wrist below that point puts the downward elbow through the
// ribs and the two nearest clear swivels can be on opposite sides. Lift
// only this short, lateral tuck. Fade to zero beyond an upper-arm length
// or as the arm reaches ahead, and never lift by more than 1/8 that length.
export function supportKickGuard(arm,target,side,root){
  arm.upper.getWorldPosition(shoulder);
  offset.subVectors(target,shoulder).applyQuaternion(inverse.copy(root).invert());
  const outward=side*offset.x;
  const lift=Math.min(arm.first/8,outward/8-offset.y,
    outward-Math.abs(offset.z),arm.first-offset.length());
  if(lift>0)target.add(offset.set(0,lift,0).applyQuaternion(root));
}

const current=new Vector3(),axis=new Vector3(),cross=new Vector3();
// Turn from the elbow of the pose being fitted, never a cached draw.
// Travel about the shoulder-wrist axis so the tip and reach stay fixed.
export function recoverGuardPole(arm,target,pole,weight){
  if(!Number.isFinite(weight)||weight>=1)return;
  arm.upper.getWorldPosition(shoulder);
  axis.subVectors(target,shoulder);
  if(axis.lengthSq()<1e-8)return;
  axis.normalize();
  arm.lower.getWorldPosition(current).sub(shoulder);
  current.addScaledVector(axis,-current.dot(axis));
  cross.copy(pole).addScaledVector(axis,-pole.dot(axis));
  if(current.lengthSq()<1e-8||cross.lengthSq()<1e-6)return;
  const angle=Math.atan2(offset.crossVectors(current,cross).dot(axis),current.dot(cross));
  pole.copy(current).normalize().applyAxisAngle(axis,angle*Math.max(0,weight));
}

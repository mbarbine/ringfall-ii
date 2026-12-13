// src/contact-patches.js
import {Vector3} from "three";

// Surface anchors are rig landmarks. The collision skin and the rendered
// garment differ, so keep these measurements separate from art approval.
export const patches={
  collar:{radius:.105,compression:.018},sleeve:{radius:.072,compression:.022},
  forearm:{radius:.058,compression:.015},shoulder:{radius:.092,compression:.024},
  palm:{radius:.032,compression:.012},knuckle:{radius:.018,compression:.008},
  boot:{radius:.085,compression:.012},torso:{radius:.164,compression:.024}
};
const v=new Vector3(),base=new Vector3();
export function palmCenter(arm,out) {
  arm.tip.getWorldPosition(out);
  const finger=arm.tip.getObjectByName("leftMiddle1")??arm.tip.getObjectByName("rightMiddle1");
  if(finger)out.lerp(finger.getWorldPosition(v),.58);
  return out;
}

export function patchError(arm,goal,normal) {
  palmCenter(arm,base).sub(goal);
  const signed=base.dot(normal);
  return {signed,distance:base.length(),tangent:Math.sqrt(Math.max(0,base.lengthSq()-signed*signed))};
}

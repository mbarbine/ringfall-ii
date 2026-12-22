// src/forearm-roll.js
import {Quaternion,Vector3} from 'three';

const axis=new Vector3(),joint=new Vector3(),rotation=new Quaternion(),swing=new Quaternion();
const carried=new Quaternion(),parent=new Quaternion();

// Keep the fitted elbow and wrist in place. The shortest rotation that
// follows the forearm accounts for its swing. Only the residual twist
// about that new direction needs a rate limit.
export function fitForearm(chain,f,tick){
  const pose=chain.rollSample??={tick:-Infinity,axis:new Vector3(),rotation:new Quaternion()};
  const {lower,tip}=chain;
  tip.getWorldPosition(axis).sub(lower.getWorldPosition(joint)).normalize();
  lower.getWorldQuaternion(rotation);
  const dt=tick-pose.tick;
  if(dt>=0 && dt<=4 && pose.instance===f.actionInstance && pose.action===f.action &&
      Math.abs(f.age-pose.age-dt)<1e-4){
    swing.setFromUnitVectors(pose.axis,axis);
    carried.multiplyQuaternions(swing,pose.rotation);
    // Both frames now point along the same bone, so this interpolation
    // cannot shorten the arm or move the strike's contact landmark.
    if(carried.angleTo(rotation)>.28*dt){
      carried.rotateTowards(rotation,.28*dt);
      lower.quaternion.copy(lower.parent.getWorldQuaternion(parent).invert()).multiply(carried);
      lower.updateWorldMatrix(false,true);
      rotation.copy(carried);
    }
  }
  pose.tick=tick;
  pose.instance=f.actionInstance;
  pose.action=f.action;
  pose.age=f.age;
  pose.axis.copy(axis);
  pose.rotation.copy(rotation);
}

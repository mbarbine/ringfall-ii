// src/hoist.js
import { Vector3 } from "three";
import { smooth } from "./motion.js";

const center = new Vector3();
export const jungle = id => id === "signature_dale" || id === "signature_dale_young";

// Rotating the whole body around the ankles adds the height loss of the
// trunk to the crouch. Instead rotate about the two hip sockets. Dimensions
// come from each wrestler's fitted femur, tibia and boot.
export function baseOfLift(actor, stage, id, massRatio=0) {
  const {pivot, contacts:[left,right]} = actor;
  if (!left.leg || !right.leg) return;
  const gather = Math.sin(Math.PI * smooth(stage/.34));
  const drive = smooth((stage-.19)/.32)*(1-smooth((stage-.58)/.33));
  const cast = Math.sin(Math.PI*smooth((stage-.6)/.4));
  const scoop = jungle(id);
  if (scoop) {
    // Dip, lead with the loaded shoulder, stand, then guide the release.
    const lead = id === "signature_dale" ? 1 : -1;
    pivot.rotation.set(.16+.24*gather-.255*drive+.39*cast,
      lead*(.25*gather-.17*drive+.26*cast),lead*(.12*gather-.095*drive));
  }
  center.lerpVectors(left.leg.socket,right.leg.socket,.5).applyQuaternion(pivot.quaternion);
  const length = left.leg.first + left.leg.second;
  const sink = .22*gather + .19*cast;
  const y = left.ankle.y + length*(.865-sink+.057*drive);
  const depth = length*(.025-.113*gather+.058*drive-.095*cast);
  // Preserve the different rotations on the other throw families. Limit
  // the base alone so a spin cannot carry the knees under the ankles.
  const current = center.add(pivot.position);
  pivot.position.x += (scoop ? .065*(gather-drive) : Math.max(-.13,Math.min(.13,current.x)))-current.x;
  pivot.position.z += (scoop ? depth : Math.max(-.19,Math.min(.11,current.z)))-current.z;
  pivot.position.y += (scoop ? y : Math.min(y+.046,Math.max(y-.045,current.y)))-current.y;
  // Shift the hips onto the supporting leg during pickup, then counter
  // the load in front of the chest. Release before the receiver lands.
  // The leg and hand solvers still own the floor and grip constraints.
  if(massRatio>0){
    const load=length*Math.max(.55,Math.min(1.55,massRatio));
    const lead=scoop?(id==="signature_dale"?1:-1):actor.motion.lead;
    pivot.position.x+=lead*load*(.021*gather+.012*drive);
    pivot.position.y-=load*(.029*gather+.013*drive);
    pivot.position.z-=load*(.012*gather+.024*drive);
  }
}

export function releaseArms(stage, side, upper, x, y, z) {
  const drift = smooth((stage-.31)/.36);
  const fall = smooth((stage-.64)/.36);
  const width = upper ? .67+.29*fall : .34+.36*fall;
  const high = upper ? -.38-.53*fall : .16-1.07*fall;
  const front = upper ? .44-.39*fall : .76-.72*fall;
  return [x+(side*width-x)*drift,y+(high-y)*drift,z+(front-z)*drift];
}

// Start clearing the lead shoulder during the gather. The two bodies
// share this envelope so the neck never has to snap out of a crossing.
export function bridgeShoulder(actor,u){
  return actor.motion.lead*smooth((u-.025)/.27)*(1-smooth((u-.78)/.19));
}

// The waist lock rolls over the planted feet. Carry the hips through
// the arch instead of rotating the entire body about the boot soles.
export function bridgeBase(actor,u){
  const {pivot,contacts:[left,right]}=actor;
  if(!left.leg || !right.leg)return;
  const load=Math.sin(Math.PI*smooth(u/.34));
  const drop=smooth((u-.44)/.32)*(1-smooth((u-.79)/.21));
  const drive=smooth((u-.18)/.26)*(1-smooth((u-.45)/.25));
  const length=left.leg.first+left.leg.second;
  pivot.rotation.z+=.15*bridgeShoulder(actor,u);
  center.lerpVectors(left.leg.socket,right.leg.socket,.5).applyQuaternion(pivot.quaternion);
  pivot.position.x=-center.x;
  pivot.position.y=left.ankle.y+length*(.83-.19*load+.06*drive-.21*drop)-center.y;
  pivot.position.z=length*(-.08*load+.02*drive-.23*drop)-center.z;
}

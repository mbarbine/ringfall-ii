// src/strike-handoff.js
import {weaveReturnEligible} from './weave-support.js';
// Preserve adjacent grounded strike support or a fresh running stance, never a seek or paired pose.
export function runningSupport(f,tick) {
  const reaction=f.reaction;
  return !!(f.mode==='ready' && Number.isFinite(f.speed) && f.speed>=2.75 && Number.isFinite(f.gaitPhase) &&
    !f.guard && !f.launch && !f.exploring && !f.salute && !f.landingMotion && !f.kineticBrake &&
    (!reaction || tick-reaction.t>(reaction.duration??0)+(reaction.settle??12)));
}
export function skiddingSupport(f,pose) {
  return !!(f.mode==='ready' && !f.guard && !f.launch && !f.exploring && !f.salute && !f.landingMotion &&
    f.kineticBrake && Number.isFinite(pose?.weight) && pose.weight>=.15);
}
export function keepStrikeSupport(previous, next, tick, standing) {
  const dt=tick-previous.tick;
  const outgoing=weaveReturnEligible(previous,next) || previous.mode==='ready' && (previous.runningSupport || previous.skidSupport) ||
    previous.mode==='attack' && previous.standingStrike && previous.target!=null && previous.target===next.target;
  return !!(standing && outgoing && next.mode==='attack' && next.target!=null && previous.outside===next.outside &&
    Number.isFinite(dt) && dt>0 && dt<=4);
}

// Save the actual solved joint orientations, not the intermediate kick pose.
export function rememberSolvedLeg(foot) {
  if(!foot.leg)return;
  const {upper,lower}=foot.leg;
  if(foot.lastThigh)foot.lastThigh.copy(upper.quaternion);
  else foot.lastThigh=upper.quaternion.clone();
  if(foot.lastShin)foot.lastShin.copy(lower.quaternion);
  else foot.lastShin=lower.quaternion.clone();
}

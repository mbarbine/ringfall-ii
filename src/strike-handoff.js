// src/strike-handoff.js
// Preserve only adjacent grounded strike support, never a seek or paired pose.
export function keepStrikeSupport(previous, next, tick, standing) {
  const dt=tick-previous.tick;
  return !!(standing && previous.standingStrike && previous.mode==="attack" && next.mode==="attack" &&
    previous.target!=null && previous.target===next.target && previous.outside===next.outside &&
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

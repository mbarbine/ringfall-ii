// src/support-handoff.js
// A newly supporting boot must start at the preceding solved strike pose,
// not at its neutral bind target. Only adjacent grounded action instances
// with a fresh final contact sample can reuse that world-space position.
export function seedSupportFoot(foot,ideal,{rules,newStep,discontinuity,previous,next,tick,solvedTick}) {
  const tip=foot.leg?.tipPosition;
  const dt=tick-previous?.tick;
  const carry=rules>=39 && newStep && !discontinuity && previous?.grounded &&
    Number.isSafeInteger(previous.actionInstance) && Number.isSafeInteger(next.actionInstance) &&
    previous.actionInstance!==next.actionInstance && previous.target===next.target &&
    previous.outside===next.outside && solvedTick===previous.tick && dt>0 && dt<=4 &&
    tip && [tip.x,tip.y,tip.z].every(Number.isFinite);
  const origin=carry?tip:ideal;
  foot.anchor.copy(origin);
  foot.takeoff.copy(origin);
  foot.placed.copy(origin);
  return !!carry;
}

// src/support-handoff.js
import {weaveReturnEligible} from './weave-support.js';
// Seed only from a recent final solved boot on the same ground surface.
export function seedSupportFoot(foot,ideal,{rules,newStep,discontinuity,previous,next,tick,solvedTick}) {
  const tip=foot.leg?.tipPosition;
  const dt=tick-previous?.tick;
  const running=previous?.runningSupport===true && next.mode==='attack' && next.target!=null;
  const skid=previous?.skidSupport===true && next.mode==='attack' && next.target!=null;
  const weave=weaveReturnEligible(previous,next);
  const near=tip && Math.hypot(tip.x-ideal.x,tip.y-ideal.y,tip.z-ideal.z)<=((skid||weave)?.45:.70);
  const carry=rules>=39 && newStep && !discontinuity && previous?.grounded &&
    Number.isSafeInteger(previous.actionInstance) && Number.isSafeInteger(next.actionInstance) &&
    previous.actionInstance!==next.actionInstance && (previous.runningSupport||previous.skidSupport||previous.mode==='dodge'?(running||skid||weave)&&near:previous.target===next.target) &&
    previous.outside===next.outside && solvedTick===previous.tick && dt>0 && dt<=4 &&
    tip && [tip.x,tip.y,tip.z].every(Number.isFinite);
  const origin=carry?tip:ideal;
  foot.anchor.copy(origin);
  foot.takeoff.copy(origin);
  foot.placed.copy(origin);
  return !!carry;
}

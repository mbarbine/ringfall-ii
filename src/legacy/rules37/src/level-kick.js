// src/level-kick.js
// Choose a real motion before startup. A block, miss or interruption still
// costs stamina and never fills a target. Steering always takes precedence.
import {moves} from "./league.js";
const strikes={
  leg:["sparrow_low_kick","rattle_calf_kick","heel_calf_kick","curb_low_kick"],
  body:["bell_front_kick","pearl_side_kick","post_front_kick","freight_front_kick"],
  head:["crane_high_kick","halo_crescent_kick","switch_high_kick","high_kick"]
};
export function levelKick(m,f,p,input) {
  if(m.version<37 || m.options.contract!=="levels" || !m.race || !p ||
      f.outside!==p.outside || input.act!=="kick" || input.guard || input.run ||
      Math.max(Math.abs(input.x),Math.abs(input.z))>=.48 ||
      !["ready","stun","attack","taunt"].includes(p.mode))return;
  const gap=Math.hypot(p.x-f.x,p.z-f.z);
  if(gap>1.49)return;
  const seen=m.race.seen[f.slot];
  for(const zone of ["leg","body","head"]) {
    if(seen.includes(zone))continue;
    const options=strikes[zone];
    for(let n=0;n<options.length;n++) {
      const id=options[((m.options.discipline??0)+f.kicks+n)%options.length];
      if(moves[id].staminaCost<=f.stamina && moves[id].minimumRange<=gap)
        return {id,zone};
    }
  }
}

// Don't lose an otherwise legal tap because a more expensive animation
// was selected. A tired fighter still owes the cost of a compact kick.
export function affordableKick(f,id,input) {
  if(moves[id]?.animationKey==="kick" && moves[id].staminaCost<=f.stamina)return id;
  const list=input.z<-.47?strikes.head:Math.abs(input.x)>.47?strikes.body:strikes.leg;
  return list.find(k=>moves[k].staminaCost<=f.stamina) ??
    strikes.leg.find(k=>moves[k].staminaCost<=f.stamina);
}

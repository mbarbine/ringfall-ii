// Deliberate standing kick intent; contact and timing still belong to the authored move.
import {moves} from "./league.js";
import {contactZone} from "./impact.js";
import {leadStep} from "./fight-sense.js";
import {inStride} from "./running.js";

const banks={
  upper:[
    ["lantern_axe_kick","halo_crescent_kick","bell_front_kick"],
    ["crane_high_kick","switch_high_kick","rio_roundhouse"],
    ["rio_roundhouse","serra_roundhouse","freight_front_kick"],
  ],
  lower:[
    ["sparrow_low_kick","inside_shin_kick","switch_low_kick"],
    ["vine_sweep_kick","river_sweep_kick","ankle_reap_kick"],
    ["rattle_calf_kick","heel_calf_kick","pendulum_calf_kick"],
  ],
};
const standing=["ready","attack","stun","taunt"];

export function kickDirection(input) {
  if(input?.act!=="kick" || input.guard || input.run || input.neutral)return null;
  const {x=0,z=0}=input;
  return Math.abs(z)>=.48 && Math.abs(z)>=Math.abs(x) ? z<0?"upper":"lower" : null;
}

// Only the local input translator requests this behavior. Old recordings,
// CPU and room commands have no marker and keep their original selection.
export function aimedKickBand(m,f,p,input) {
  if(m.version<39 || m.options.mode!=="singles" || m.result || m.intermission ||
     m.lock || m.pin || m.standCount || !f || !p || f.eliminated || p.eliminated ||
     f.outside!==p.outside || f.flight || f.airFrom || p.flight || p.airFrom ||
     !standing.includes(f.mode) || !standing.includes(p.mode) || inStride(f))return null;
  return kickDirection(input);
}

export function pickAimedKick(m,f,p,band) {
  const bank=banks[band];
  if(!bank)return null;
  const gap=Math.hypot(p.x-f.x,p.z-f.z);
  if(!Number.isFinite(gap))return null;
  const preferred=gap<.88?0:gap<1.28?1:2;
  const order=preferred===1?[1,0,2]:preferred===0?[0,1,2]:[2,1,0];
  let fallback=null, affordable=false, minimum=Infinity;
  const rotation=Math.max(0,Math.trunc(f.kicks??0));
  for(const index of order){
    const family=bank[index];
    for(let j=0;j<family.length;j++){
      const id=family[(rotation+j)%family.length], move=moves[id];
      minimum=Math.min(minimum,move.staminaCost);
      if(move.staminaCost>f.stamina)continue;
      affordable=true;
      const inRange=gap>=move.minimumRange && gap<=move.maximumRange;
      const margin=inRange?leadStep(m,f,p,move,gap).margin:-Infinity;
      const plan={id,band,zone:contactZone(id),inReach:margin>=0};
      if(plan.inReach)return plan;
      // Keep an intentional miss in the requested band rather than converting
      // it into another attack. Prefer the closest existing contact envelope.
      if(!fallback || margin>fallback.margin)fallback={plan,margin};
    }
  }
  return affordable?fallback.plan:{band,required:minimum};
}


// A preview describes requested height, not the next animation or a hit.
// The target can move before the next decision snapshot and again at contact.
export function directedKickCue(plan) {
  if(!plan)return null;
  const chord=plan.band==="upper"?"Up + Kick · High kick":"Down + Kick · Low kick";
  return !plan.id?chord+" · Not enough stamina":plan.inReach?chord:chord+" · Step closer";
}

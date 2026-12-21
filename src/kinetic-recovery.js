// Fresh local cards record this policy. Unmarked rules-39 tapes retain the
// previous stamina, movement and CPU paths, including during a takeover.
import {balance} from "./league.js";
import {strikeFallContactAge} from "./fall-surface.js";

export const kineticPolicy="recovery-v1";
export const kineticMode=mode=>["singles","gauntlet","tag","royale"].includes(mode);
export const kinetic=m=>m.version===39 && m.options?.kineticPolicy===kineticPolicy;
export const staminaCap=f=>balance.stamina.baseCap+f.stats.stamina*balance.stamina.statScale;

// Rates are points per simulation second. Analog walking interpolates from
// standing. A new action cannot fund itself on the tick it is requested.
export function recoveryRate(f,input,length){
  if(f.mode==="down"){
    // Thrown bodies enter down at contact. A standing knockdown still has
    // the full fall to play even when no directional fall was recorded.
    const landed=f.landed?0:strikeFallContactAge;
    return f.age>landed && f.actionStartedAt!==f.clock && !f.wake && !f.cornerLanding && !f.matPlay &&
      !f.crawl && !input.act && f.hp>0 ? 10 : 0;
  }
  if(f.mode!=="ready")return 0;
  if(f.guard)return -balance.block.holdDrainPerSecond;
  if(input.run && length)return -3;
  if(input.act || f.buffer || f.commit || f.launch || f.wire || f.rebound)return 0;
  return 18-5*length;
}

// Plant before crossing through zero on a hard change of direction.
// Do not limit a button press, an authored launch or an ordinary start.
export function plantWeight(weight,f,input,length,traction){
  if(!length || input.act || input.guard || f.wire || f.launch || f.rebound)return weight;
  const speed=Math.hypot(f.vx,f.vz);
  if(speed<.1)return weight;
  const dot=(f.vx*input.x+f.vz*input.z)/(speed*length);
  if(dot>=0)return weight;
  const turn=Math.min(1,-dot*speed/3);
  return Math.min(weight,weight+(Math.min(.44,.34*traction)-weight)*turn);
}

// An actual retreating strike can check the opponent without dragging the
// attacker's feet straight back into range. Never add travel or retarget.
export function plantedTravel(f,travel) {
  const entry=f.attackEntry;
  return entry?.kind==="run" && entry.forward<0 ?
    travel*(1-Math.min(1,-entry.forward*2)) : travel;
}

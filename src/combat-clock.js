// src/combat-clock.js
// A pose latch belongs to one match and tick. It is not a pause command.
export const maximumCombatCredit=.16;
export const impactPaintDeadline=110;
export function responsiveCombat(match,replay,network,tuning){
 return !!match&&match.version>=39&&match.phase==="live"&&!replay&&!network&&
   match.options?.mode!=="training"&&!(tuning?.hold>0)&&!(tuning?.slam>0);
}
export function impactPaintGate(pending,match,network,now,singleStep,realTime){
 if(!pending||network||pending.game!==match||pending.tick!==match?.tick)return "clear";
 const elapsed=now-pending.at;
 if(realTime&&elapsed>=impactPaintDeadline)return "clear";
 return elapsed<impactPaintDeadline||!singleStep?"wait":"clear";
}
export function combatCredit(credit,elapsed,rate,singleStep=false){
 const valid=n=>Number.isFinite(n)?Math.max(0,n):0;
 return Math.min(valid(credit)+Math.min(.12,valid(elapsed)/1000)*valid(rate),
   singleStep?1/60:maximumCombatCredit);
}
// When an impact needs a paint, retain bounded due ticks in responsive mode.
export function impactCredit(credit,realTime){
 return Math.min(Math.max(0,credit),realTime?maximumCombatCredit:.95/60);
}

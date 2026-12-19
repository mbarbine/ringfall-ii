// src/combat-clock.js
// A pose latch belongs to one match and tick. It is not a pause command.
export const maximumCombatCredit=.16;
export const impactPaintDeadline=110;
export function responsiveCombat(match,replay,network,tuning){
 return !!match&&match.version>=39&&match.phase==="live"&&!replay&&!network&&
   match.options?.mode!=="training"&&!(tuning?.hold>0)&&!(tuning?.slam>0);
}
export function impactPaintGate(pending,match,network,now,singleStep,realTime,painting=false){
 if(!pending||network||pending.game!==match||pending.tick!==match?.tick)return "clear";
 const elapsed=now-pending.at;
 // When drawing, submit the still-current strike pose even if the timer's
 // deadline passed. Timer-only service can expire it so input never waits
 // indefinitely for frames. Match/tick identity above rejects stale poses.
 if(pending.strikePose)return (painting || elapsed<impactPaintDeadline)?"wait":"clear";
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

export function localMovingStrike(match,replay,network,seat=0){
 if(!match || match.version<39 || match.phase!=="live" || replay || network)return false;
 const f=match.players?.[seat];
 return f?.mode==="attack" && f.age===1 && (f.strikeKey==="P" || f.strikeKey==="K");
}

// Standard and Open Rules use the same one-frame guarantee. When rAF is
// already drawing the current tick and cannot advance again, no latch is due.
export function movingStrikePaint(match,replay,network,now,painting,credit,dt,seat=0){
 if(!localMovingStrike(match,replay,network,seat))return null;
 return {resetInterpolation:true,hold:!painting||credit>=dt?
   {game:match,tick:match.tick,at:now,strikePose:true}:null};
}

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
 // A malformed clock sample cannot make a timer-owned latch permanent.
 // A current strike can still be drawn without trusting its timestamp.
 const elapsed=Number.isFinite(now)&&Number.isFinite(pending.at)?now-pending.at:NaN;
 if(!Number.isFinite(elapsed))return painting&&pending.strikePose?"wait":"clear";
 // An earlier rAF sample may paint; timer service uses a monotonic clock.
 if(!painting&&elapsed<0)return "clear";
 // When drawing, submit the still-current strike pose even if the timer's
 // deadline passed. Timer-only service can expire it so input never waits
 // indefinitely for frames. Match/tick identity above rejects stale poses.
 if(pending.strikePose)return (painting || elapsed<impactPaintDeadline)?"wait":"clear";
 // A modern contact already due for a draw must not advance past its exact
 // tick merely because the animation callback arrived after the timer deadline.
 if(painting&&realTime&&match.version===39&&match.phase==="live")return "wait";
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
 return Math.min(Number.isFinite(credit)?Math.max(0,credit):0,realTime?maximumCombatCredit:.95/60);
}

export function localMovingStrike(match,replay,network,seat=0){
 if(!match || match.version<39 || match.phase!=="live" || replay || network)return false;
 const f=match.players?.[seat];
 return f?.mode==="attack" && f.age===1 && (f.strikeKey==="P" || f.strikeKey==="K");
}

function paintOnce(match,now,painting,credit,dt){
 return {resetInterpolation:true,hold:!painting||credit>=dt?
   {game:match,tick:match.tick,at:now,strikePose:true}:null};
}

// Standard and Open Rules use the same one-frame guarantee. When rAF is
// already drawing the current tick and cannot advance again, no latch is due.
export function movingStrikePaint(match,replay,network,now,painting,credit,dt,seat=0){
 return localMovingStrike(match,replay,network,seat)?paintOnce(match,now,painting,credit,dt):null;
}

// A player can earn a strike exactly one tick before an opponent connects.
// In that case there may never be an age-one pose. Preserve the actual first
// pose during a contested start. Never manufacture the missed extension or
// wait on behalf of another player, a room, a replay or a passive CPU.
export function contestedStrikePaint(match,replay,network,now,painting,credit,dt,seat=0){
 if(!match||match.version!==39||match.phase!=="live"||replay||network)return null;
 const f=match.players?.[seat];
 if(f?.mode!=="attack"||f.age!==0||f.actionStartedAt!==match.tick||
    !Number.isSafeInteger(f.actionPressId)||f.actionPressId<0||
    (f.strikeKey!=="P"&&f.strikeKey!=="K"))return null;
 const incoming=match.players.some(p=>p!==f&&!p.eliminated&&p.mode==="attack"&&
   p.target===f.slot&&p.outside===f.outside&&!p.hit);
 return incoming?paintOnce(match,now,painting,credit,dt):null;
}

// A slow local paint can skip the entire strike-extension pose between the
// wind-up and recovery. Submit the actual resolved attempt, or the authored
// apex on a miss. A resolver keeps the live rules' timing aligned with the
// authority and rig; explicit timing maps remain supported by older callers.
// Never wait for the browser on behalf of a room or replay.
export function exchangePaint(match,replay,network,moves,now,painting,credit,dt,seat=0){
 if(!match || match.version<39 || match.phase!=="live" || replay || network)return null;
 const tick=match.tick;
 const due=match.players.some(f=>{
   if(f.mode==="ready" && f.slot===seat && f.guard && f.guardStart===tick-3)return true;
   // Mat actions use a paired clock rather than a standing strikeKey. Keep
   // the actual resolved contact/evade visible without inventing an impact.
   if(f.mode==="mat" && f.matPlay?.id===f.action && Number.isInteger(f.target))
     return match.events.some(e=>e.t===tick && e.mat===true &&
       e.attacker===f.slot && e.defender===f.target &&
       (f.action==="mount" || e.move===f.action) &&
       (e.outcome==="hit" || e.outcome==="block" || e.outcome==="evade" || e.outcome==="miss"));
   if(f.mode!=="attack" || (f.strikeKey!=="P" && f.strikeKey!=="K"))return false;
   if(f.hit)return match.events.some(e=>e.t===tick && (e.attacker??e.slot)===f.slot &&
     (e.move==null || e.move===f.action) &&
     (e.outcome==="hit" || e.outcome==="block" || e.outcome==="evade" || e.outcome==="miss"));
   const move=typeof moves==="function"?moves(f.action,match.version):moves[f.action];
   return f.age===Math.ceil(move?.anticipationDuration*60);
 });
 return due?paintOnce(match,now,painting,credit,dt):null;
}

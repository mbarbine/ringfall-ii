// src/hold-stability.js
export function liveLockFault(lock,players,tick){
 if(!lock)return null;
 const a=players[lock.owner],b=players[lock.defender];
 if(!a||!b||a===b||a.eliminated||b.eliminated||a.mode!=='lock'||b.mode!=='trapped'||a.target!==b.slot||b.target!==a.slot||a.outside!==b.outside)return 'ownership';
 if(!Number.isFinite(lock.age)||lock.age<0||!Number.isFinite(lock.score)||lock.score<0||lock.score>100)return 'clock';
 if(lock.age>=252||Number.isFinite(a.actionStartedAt)&&tick-a.actionStartedAt>252)return 'timeout';
 return null;
}
export function tieSteeringBlocked(f){return !!(f.commit||f.tieFinish||f.releaseMove?.pending);}
export function boundedTieTurn(request,spent,haul=false){
 const used=Number.isFinite(spent)?Math.max(0,spent):0;
 const remaining=Math.max(0,(haul?1.8:1.2)-used);
 const turn=Number.isFinite(request)?Math.sign(request)*Math.min(Math.abs(request),remaining):0;
 return {turn,spent:used+Math.abs(turn)};
}

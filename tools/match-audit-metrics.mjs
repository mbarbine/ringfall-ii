// tools/match-audit-metrics.mjs
// Metrics are calculated from observed committed outcome events only.
export function auditBout(events,endTick,hz=60){
 const seats=[0,1].map(()=>({attempts:0,landed:0,blocked:0,missed:0,moves:{},repeat:0,transitions:0,first:null,last:null,maxLull:0}));
 const seen=new Set();
 for(const e of events){
  if(!Number.isSafeInteger(e.n)||seen.has(e.n)||!Number.isFinite(e.t)||e.t<0||e.t>endTick)continue;
  seen.add(e.n);
  const seat=e.attacker??e.slot;
  if((seat!==0&&seat!==1)||typeof e.move!=="string"||!["hit","block","miss"].includes(e.outcome))continue;
  const s=seats[seat];s.attempts++;
  if(e.outcome==="block"){s.blocked++;continue;}
  if(e.outcome==="miss"){s.missed++;continue;}
  s.landed++;
  Object.defineProperty(s.moves,e.move,{value:(Object.hasOwn(s.moves,e.move)?s.moves[e.move]:0)+1,writable:true,enumerable:true,configurable:true});
  if(s.first===null)s.first=e.t;
  s.maxLull=Math.max(s.maxLull,e.t-(s.last??0));
  if(s.lastMove!==undefined){s.transitions++;if(s.lastMove===e.move)s.repeat++;}
  s.lastMove=e.move;s.last=e.t;
 }
 return seats.map(s=>{
  const {lastMove,...row}=s;
  const counts=Object.values(s.moves),total=s.landed;
  const entropy=total?counts.reduce((a,n)=>{const p=n/total;return a-p*Math.log2(p)},0):0;
  return {...row,distinct:counts.length,entropy,repeatRate:s.transitions?s.repeat/s.transitions:null,
    maxLullSeconds:Math.max(s.maxLull,endTick-(s.last??0))/hz,firstContactSeconds:s.first===null?null:s.first/hz};
 });
}

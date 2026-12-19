// src/phase-maturity.js
// Local presentation and persistence utilities. No authoritative simulation imports.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const houses=["yard","backstage","underground","turkey_dome","dome"];
const gates=[...houses,"gym","cup"];
const mats=["gym/switch","gym/pressure","gym/iron"];
const validList=(value,allowed)=>Array.isArray(value)?[...new Set(value.filter(x=>allowed.includes(x)))]:[];
export function readVisits(value){
 const out=Object.create(null);
 if(!record(value))return out;
 for(const [id,v] of Object.entries(value)){
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||["__proto__","constructor","prototype"].includes(id)||!record(v))continue;
  const position=v.position;
  out[id]={wins:validList(v.wins,houses),spots:validList(v.spots,houses),drills:validList(v.drills,mats),
   cups:clamp(Math.trunc(finite(v.cups)),0,1000000),
   ...(gates.includes(v.track)?{track:v.track}:{}),
   ...([...gates,...mats].includes(v.last)?{last:v.last}:{}),
   ...(record(position)&&[position.x,position.z,position.angle].every(Number.isFinite)?{position:{x:position.x,z:position.z,angle:position.angle}}:{})};
 }
 return out;
}
export function renderDimensions(width,scale=1){
 const w=Math.round(clamp(finite(width,960),320,1280)*clamp(finite(scale,1),.5,1));
 return [w,Math.round(w*9/16)];
}
// Bounded hysteresis: evaluate only full windows, not individual long frames.
export function resolutionDecision(scale,samples,target=60){
 if(!Array.isArray(samples)||samples.length<90||samples.some(v=>!Number.isFinite(v)||v<0))return scale;
 const sorted=[...samples].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],p50=sorted[Math.ceil(sorted.length*.5)-1],budget=1000/target;
 if(p50>budget*1.12&&p95>budget*1.32)return clamp(Math.round((scale-.125)*1000)/1000,.5,1);
 if(p50<=budget*1.015&&p95<budget*1.08)return clamp(Math.round((scale+.125)*1000)/1000,.5,1);
 return scale;
}
export function cueOutcome(event){
 if(["miss","evade","short","out-of-reach","whiff"].includes(event.outcome)||event.type==="dive-miss"||event.type==="miss")return "miss";
 if(event.outcome==="block"||event.type==="block")return "block";
 return null;
}
export function cueArrival(event,seat,habit){
 return event.t+Math.hypot(seat.x-event.x,seat.z-event.z)*1.8+(seat.row??0)*4.3+habit*8;
}

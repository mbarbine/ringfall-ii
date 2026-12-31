// src/gpu-impact-samples.js
// Presentation only: sample observed hits and blocks, never fabricate damage.
import {groundEventFeedback} from "./ground-move-catalog.js";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const noise=n=>{const x=Math.sin(n*12.9898+78.233)*43758.5453;return x-Math.floor(x);};
export function impactKind(event){
 // Recorded serials and clocks are nonnegative integers; render time may interpolate.
 if(!event||!Number.isSafeInteger(event.n)||event.n<0||!Number.isSafeInteger(event.t)||event.t<0)return null;
 if(event.outcome==="block")return "guard";
 if(event.outcome==="hit")return ["throw","dive-hit"].includes(event.type)||event.mat?"mat":"strike";
 if(event.outcome)return null;
 return null;
}
// A recorded string ID alone may select a specialized ground effect.
export const impactGroundFeedback=event=>typeof event?.move==="string"?groundEventFeedback(event):null;
export function impactSamples(packet,tick,blood=true,reduced=false){
 if(!packet)return [];
 const {event,origin,floor}=packet,kind=impactKind(event);
 if(!kind||!origin||![origin.x,origin.y,origin.z,floor,tick].every(Number.isFinite)||reduced)return [];
 const ground=impactGroundFeedback(event);
 const t=(tick-event.t)/60,life=ground?.life??(kind==="guard"?.19:kind==="mat"?.46:.38);
 if(t<0||t>=life)return [];
 const strength=clamp(Number.isFinite(event.impulse)?event.impulse:.8,.25,1.6);
 const marked=blood&&kind!=="guard"&&!!event.mark;
 const count=kind==="guard"?10:marked?36:ground?.particles??(kind==="mat"?22:16);
 const axis=Number.isFinite(event.axis)?event.axis:0,rows=[];
 for(let i=0;i<count;i++){
  const key=event.n*43+i*7;
  const a=axis+(noise(key)-.5)*(ground?.spread??(kind==="mat"?Math.PI*2:1.9));
  const speed=(.5+noise(key+1)*1.65)*strength;
  const vy=(.45+noise(key+2)*1.15)*strength*(ground?.lift??1);
  const y=origin.y+vy*t-4.905*t*t;
  if(y<floor+.008)continue;
  const red=marked&&i%5!==0;
  const size=(red?.014:.007)*(1+noise(key+3)*.65)*(1-(t/life)**2);
  rows.push({x:origin.x+Math.sin(a)*speed*t,y,z:origin.z+Math.cos(a)*speed*t,size,
   stretch:1+Math.min(2,speed*.6),angle:a,color:red?0x981b29:kind==="guard"?0x9ed2e8:kind==="mat"?0xc2aa86:0xe4eef5});
 }
 return rows;
}
export function pressTrace(raw,command,tick){
 if(!raw?.act||!Number.isSafeInteger(raw.pressId))return null;
 return {pressId:raw.pressId,tick,physicalAct:raw.act,sentAct:command.act,
  physical:{x:raw.x,z:raw.z,run:raw.run,guard:raw.guard},
  sent:{x:command.x,z:command.z,run:command.run,guard:command.guard}};
}
export function traceSummary(presses,receipts){
 const latest=new Map();
 for(const r of receipts)if(r.pressId!=null)latest.set(r.pressId,r);
 const counts={physical:0,translated:0,started:0,queued:0,stopped:0,unconfirmed:0};
 const rows=presses.map(p=>{
  const r=latest.get(p.pressId);
  counts.physical++;
  if(p.physicalAct!==p.sentAct)counts.translated++;
  if(r?.status==="started")counts.started++;
  else if(r?.status==="queued")counts.queued++;
  else if(["rejected","canceled","expired"].includes(r?.status))counts.stopped++;
  else counts.unconfirmed++;
  return {...p,receipt:r??null};
 });
 return {counts,rows};
}

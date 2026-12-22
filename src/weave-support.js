// src/weave-support.js
import {slipTravel} from './guard-response.js';
import {easeInOut} from './rhythm.js';
const clamp=t=>Math.max(0,Math.min(1,t));
function contact(f,tick){
 const c=f.guardContact;
 return f.mode==='dodge'&&!f.eliminated&&!f.launch&&c?.weave===true&&[-1,1].includes(c.side)&&
  Number.isSafeInteger(c.attacker)&&c.attacker>=0&&[c.angle,c.impact,tick,f.age,f.duration].every(Number.isFinite)&&
  f.age>=0&&f.age<=f.duration&&tick>=c.impact-6&&tick<=c.impact+10?c:null;
}
// Use the same impact-relative displacement curve as simulation. The outside
// boot steps first, then the inside boot catches up without crossing it.
export function weaveStep(f,tick,side){
 const c=contact(f,tick);
 if(!c||![-1,1].includes(side))return null;
 if(c.duck)return {kind:'duck',x:0,z:0,y:0,roll:0,yaw:0,phase:0,swing:false};
 const t=clamp((tick-c.impact)/9),phase=clamp(side===c.side?t*2:t*2-1);
 const swing=phase>0&&phase<1,arc=swing?Math.sin(Math.PI*phase)**2:0;
 const shift=slipTravel*c.side*(easeInOut(phase)-easeInOut(t));
 return {kind:'weave',x:Math.cos(c.angle)*shift,z:-Math.sin(c.angle)*shift,y:.06*arc,
  roll:.12*arc,yaw:side*.05*arc,phase,swing};
}
export function weaveReturnSource(f,tick){
 const c=contact(f,tick);
 return c?.evaded===true&&tick>=c.impact+5?c.attacker:null;
}
export function weaveReturnEligible(previous,next){
 return previous?.mode==='dodge'&&Number.isSafeInteger(previous.weaveAttacker)&&previous.weaveAttacker>=0&&
  next.mode==='attack'&&next.returning==='weave'&&next.target===previous.weaveAttacker;
}

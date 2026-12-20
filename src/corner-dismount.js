// src/corner-dismount.js
import {cornerClimb} from './paired-motion.js';
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
// A presentation-only handoff. Never extend the simulation's ready state.
export function beginCornerDismount(previous,f,tick,lead){
 if(previous?.mode!=='perched'||f.mode!=='ready'||f.outside||f.eliminated||
    (f.speed??0)>.1||!Number.isFinite(previous.age)||!Number.isFinite(tick)||
    !Number.isFinite(previous.tick)||tick<previous.tick||tick-previous.tick>15)return null;
 const height=cornerClimb(previous.age,lead).height;
 if(height<.06)return null;
 const duration=Math.round(8+6*height/1.12);
 return {start:tick-Math.max(0,Math.min(tick-previous.tick,Number.isFinite(f.age)?f.age:0)),duration,lead:lead===-1?-1:1};
}
export function cornerDismountActive(record,f,tick){
 if(record?.kind==='interrupted')return f.mode==='stun'&&!f.outside&&!f.eliminated&&!f.wire&&!f.guard&&
  f.actionInstance===record.instance&&f.actionStartedAt===record.start&&f.reaction?.t===record.start&&
  Number.isFinite(tick)&&tick>=record.start&&tick<record.start+record.duration;
 return !!(record&&f.mode==='ready'&&!f.outside&&!f.eliminated&&(f.speed??0)<=.1&&
  Number.isFinite(tick)&&tick>=record.start&&tick<record.start+record.duration);
}
export function cornerDismountPlant(record,tick,side){
 const u=Math.max(0,Math.min(1,(tick-record.start)/record.duration));
 return side===record.lead?smooth((u-.10)/.65):smooth((u-.30)/.70);
}

// A confirmed hit can interrupt a climb without starting a full knockdown.
// The existing action history identifies the preceding perch on a cold seek.
export function beginCornerInterruption(previous,f,tick,lead){
 const hit=f.reaction,start=f.actionStartedAt;
 if(f.mode!=='stun'||f.outside||f.eliminated||f.wire||f.guard||
    !Number.isFinite(tick)||!Number.isFinite(start)||hit?.t!==start||
    !Number.isFinite(f.duration)||f.duration<2||tick<start||tick>=start+f.duration)return null;
 let age;
 const history=f.actionTransitions??[];
 const current=history.findLastIndex(row=>row.instance===f.actionInstance&&row.mode==='stun');
 if(current>0){
  const prior=history.slice(0,current).findLast(row=>row.instance!==f.actionInstance);
  if(prior?.mode!=='perched'||!Number.isFinite(prior.actionStartedAt??prior.tick))return null;
  age=start-(prior.actionStartedAt??prior.tick);
 }else if(previous?.mode==='perched'&&Number.isFinite(previous.age)&&
    Number.isFinite(previous.tick)&&previous.tick<=start&&start-previous.tick<=15){
  age=previous.age+start-previous.tick;
 }else return null;
 if(!Number.isFinite(age)||age<0)return null;
 const height=cornerClimb(age,lead).height;
 if(height<.06)return null;
 const duration=Math.min(f.duration,Math.round(6+6*height/1.12));
 if(tick>=start+duration)return null;
 const support=hit.side===-1?1:hit.side===1?-1:lead===-1?-1:1;
 return {kind:'interrupted',start,duration,lead:support,height,instance:f.actionInstance};
}

// Use the same vertical trajectory for a continuous render and a cold seek.
export function cornerInterruptionHeight(record,tick,groundHeight){
 const u=smooth((tick-record.start)/record.duration);
 return groundHeight+(record.height-groundHeight)*(1-u);
}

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
 return !!(record&&f.mode==='ready'&&!f.outside&&!f.eliminated&&(f.speed??0)<=.1&&
  Number.isFinite(tick)&&tick>=record.start&&tick<record.start+record.duration);
}
export function cornerDismountPlant(record,tick,side){
 const u=Math.max(0,Math.min(1,(tick-record.start)/record.duration));
 return side===record.lead?smooth((u-.10)/.65):smooth((u-.30)/.70);
}

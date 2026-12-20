// src/corner-reach-motion.js
import {ownsPerchReach} from './perch-reach.js';
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
// The existing collar reach expires at tick 18. Approach is not a hit.
export function perchReachWeight(f,p){
 return ownsPerchReach(f?.perchReach,f,p)&&Number.isFinite(f.age)&&f.age>=0&&f.age<=18?smooth(f.age/12):0;
}
export function cornerReachPhase(f,p,events,tick){
 if(!f||!p||f.mode!=='attack'||f.action!=='grapple_miss'||f.target!==p.slot||
    f.eliminated||p.eliminated||f.outside||p.outside||!Number.isFinite(tick))return null;
 const weight=perchReachWeight(f,p);
 if(weight)return {stage:'reach',weight};
 if(p.mode!=='down'||!p.cornerLanding||!Number.isFinite(f.actionStartedAt)||
    !Number.isFinite(f.age)||f.age<18||f.age>24)return null;
 const event=events.findLast(e=>e.type==='perch-takedown'&&e.slot===f.slot&&e.target===p.slot&&
   e.contact?.kind==='takedown'&&e.contact.outcome==='takedown'&&
   e.t===f.actionStartedAt+18&&e.t===p.actionStartedAt);
 const age=tick-event?.t;
 if(!Number.isFinite(age)||age<0||age>=6)return null;
 return {stage:'release',weight:1-smooth(age/6)};
}
// Select distinct receiver-side landmarks by total reach, independent of seat
// order or camera orientation. Invalid rig samples produce no correction.
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
export function cornerReachAssignment(left,right,hipLeft,hipRight){
 if(![left,right,hipLeft,hipRight].every(finite))return null;
 return distance(left,hipLeft)+distance(right,hipRight)<=distance(left,hipRight)+distance(right,hipLeft)?[0,1]:[1,0];
}

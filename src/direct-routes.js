// src/direct-routes.js
import {relative} from './breakaway.js';
import {landingThrow} from './first-bell.js';
import {moves} from './league.js';

// One source for the visible control and its match-clock translation.
const dives={kung:'kick',smack:'punch',fly:'grapple'};
const labels={aerial_elbow:'Elbow',aerial_kick:'Dive kick',frog_splash:'Splash',aerial:'Crossbody'};
export function perchedDive(version,f,p,input){
 const {across,drive}=relative(f,p,input);
 const twist=version>=24 && (input.guard || Math.abs(across)>.5 || drive<-.55);
 const key=input.act;
 let id='aerial_kick';
 if(key==='grapple'||(twist && key!=='punch' && (p.mode==='down'||key==='jump')))id='frog_splash';
 else if(version>=4 && key==='punch')id='aerial_elbow';
 else if(version>=4 && key==='jump')id='aerial';
 return {id,label:labels[id],across,drive,twist};
}
const rises={kung:['kick','Sweep'],smack:['punch','Uppercut']};
export function directRoute(m,f,p,input){
 if(!['ring-v1','ring-v2'].includes(m.options?.directRoutes)||!p||m.pin||m.lock||m.standCount||m.intermission||f.eliminated||p.eliminated)return null;
 const key=input.act;
 if(m.options.directRoutes==='ring-v2' && f.mode==='ready' && p.mode==='cornered' &&
    p.target===f.slot && Object.hasOwn(dives,key) && f.outside===p.outside &&
    Math.hypot(f.x-p.x,f.z-p.z)<=11){
   return {act:key==='kung'?'kick':'punch',label:'Corner splash'};
 }
 if(f.mode==='perched' && Object.hasOwn(dives,key)){
   const act=dives[key];
   return {act,label:perchedDive(m.version,f,p,{...input,act}).label};
 }
 if(f.mode==='down' && Object.hasOwn(rises,key) && !f.wake && !f.cornerLanding && f.hp>5 &&
    f.age>=25 && f.outside===p.outside && Math.hypot(f.x-p.x,f.z-p.z)<1.56 &&
    ['ready','taunt','attack','stun'].includes(p.mode)){
   const [act,label]=rises[key];
   return {act,label};
 }
 if(f.mode==='grip' && key==='fly' && f.target===p.slot && p.target===f.slot &&
    p.mode==='held' && f.outside===p.outside){
   const {across,drive}=relative(f,p,input);
   const id=f.rear?'german_suplex':landingThrow(across,drive);
   return {act:'throw',id,label:moves[id].displayName};
 }
 return null;
}

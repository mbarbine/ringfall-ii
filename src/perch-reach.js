// src/perch-reach.js
// A collar reach owns one challenger action and one specific perch.
const validInstance=n=>Number.isSafeInteger(n)&&n>=0;
const eligible=(f,p)=>!!f&&!!p&&f.mode==='attack'&&f.action==='grapple_miss'&&
 f.slot!==p.slot&&f.target===p.slot&&p.mode==='perched'&&!p.eliminated&&!f.eliminated&&
 !f.outside&&!p.outside&&[f.x,f.z,p.x,p.z].every(Number.isFinite)&&
 Math.hypot(f.x-p.x,f.z-p.z)<=1.4;
export function beginPerchReach(f,p){
 if(!eligible(f,p)||!validInstance(f.actionInstance)||!validInstance(p.actionInstance))return null;
 return {slot:p.slot,perchInstance:p.actionInstance,reachInstance:f.actionInstance};
}
export function ownsPerchReach(record,f,p){
 return !!record&&eligible(f,p)&&validInstance(record.perchInstance)&&validInstance(record.reachInstance)&&
  record.slot===p.slot&&record.perchInstance===p.actionInstance&&record.reachInstance===f.actionInstance;
}

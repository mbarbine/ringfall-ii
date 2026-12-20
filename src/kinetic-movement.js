// src/kinetic-movement.js
// Versioned opt-in movement: preserve the untuned rules-39 path and old tapes.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
export const movementDefaults=Object.freeze({version:1,walkSpeed:3.08,runSpeed:5.25,stoppingDistance:.45,jumpHeight:.62,jumpBoost:.40});
export const movementBounds=Object.freeze({walkSpeed:[1.8,3.6],runSpeed:[4,6],stoppingDistance:[.15,.9],jumpHeight:[.35,.9],jumpBoost:[0,.55]});
export const movementV2Defaults=Object.freeze({...movementDefaults,version:2,tractionScale:1,acceleration:28,airMomentum:.85});
export const movementV2Bounds=Object.freeze({...movementBounds,tractionScale:[.7,1.3],acceleration:[18,42],airMomentum:[0,1]});
export function normalizeMovementTuning(raw){
 if(!raw||![1,2].includes(raw.version))return null;
 const result={version:raw.version};
 const bounds=raw.version===2?movementV2Bounds:movementBounds,defaults=raw.version===2?movementV2Defaults:movementDefaults;
 for(const [key,[min,max]] of Object.entries(bounds))result[key]=Number.isFinite(raw[key])?clamp(raw[key],min,max):defaults[key];
 return result;
}
// A distance target is specified at 5 m/s. Compensate for end-of-step
// Euler integration so the fixed-clock stop closely matches that target.
export function brakeVelocity(vx,vz,distance,dt=1/60){
 if(![vx,vz,distance,dt].every(Number.isFinite)||distance<=0||dt<=0)return {vx:0,vz:0};
 const speed=Math.hypot(vx,vz);
 if(speed<.012)return {vx:0,vz:0};
 const decel=25/(2*distance+5*dt),remaining=Math.max(0,speed-decel*dt);
 const scale=remaining/speed;
 return {vx:vx*scale,vz:vz*scale};
}
export function beginSkid(record,vx,vz,tick){
 const speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||!Number.isFinite(tick)||speed<.012)return null;
 if(record&&!Number.isFinite(record.releaseAt))return record;
 return {t:tick,speed,x:vx/speed,z:vz/speed};
}
function skidWeight(record,speed,tick){
 if(!record||![record.t,record.speed,speed,tick].every(Number.isFinite)||record.speed<=0||tick<record.t)return 0;
 if(Number.isFinite(record.releaseAt))return clamp(record.releaseWeight??0)*(1-smooth((tick-record.releaseAt)/4));
 return smooth((record.speed-1.5)/2.5)*smooth((tick-record.t+1)/3)*smooth(speed/record.speed);
}
export function releaseSkid(record,speed,tick){
 if(!record)return null;
 if(Number.isFinite(record.releaseAt))return tick-record.releaseAt<4?record:null;
 const weight=skidWeight(record,speed,tick);
 return weight>0?{...record,releaseAt:tick,releaseWeight:weight}:null;
}
export function skidPose(f,tick){
 const r=f.kineticBrake;
 if(f.mode!=='ready'||f.guard||f.launch||!r||![r.x,r.z,f.angle].every(Number.isFinite))return null;
 const weight=skidWeight(r,f.speed,tick);
 if(!weight)return null;
 const forward=r.x*Math.sin(f.angle)+r.z*Math.cos(f.angle),lateral=r.x*Math.cos(f.angle)-r.z*Math.sin(f.angle);
 return {weight,x:r.x,z:r.z,drop:.085*weight,pitch:-.21*forward*weight,roll:.15*lateral*weight};
}
export function skidBoot(pose,side,lead){
 const along=(side===lead?.19:-.13)*pose.weight,spread=.045*side*pose.weight;
 return {x:pose.x*along+pose.z*spread,z:pose.z*along-pose.x*spread};
}
export function jumpTakeoff(tuning,speed){
 const fraction=clamp((Number.isFinite(speed)?Math.max(0,speed):0)/tuning.runSpeed);
 return {speed:Number.isFinite(speed)?Math.max(0,speed):0,fraction,height:tuning.jumpHeight+tuning.jumpBoost*smooth(fraction)};
}
export function kineticJumpPose(record,u){
 if(!record||![record.height,record.fraction,u].every(Number.isFinite)||record.height<0)return null;
 const t=clamp(u),arc=4*t*(1-t),speed=clamp(record.fraction);
 const load=smooth(t/.10)*(1-smooth((t-.10)/.16));
 const landing=smooth((t-.69)/.16)*(1-smooth((t-.88)/.12));
 return {height:record.height*arc,tuck:arc*(.70+.30*speed),arm:arc*(.62+.38*speed),load,landing,pitch:.14*speed*arc-.08*load+.12*landing};
}

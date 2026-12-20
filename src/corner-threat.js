// src/corner-threat.js
// Presentation only. Read a visible, committed strike; never invent a block.
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
export function cornerThreat(f,p,move,lead=1){
 if(f?.mode!=='perched'||!p||p.mode!=='attack'||p.target!==f.slot||p.eliminated||
    f.eliminated||f.outside||p.outside!==f.outside||!['quick','heavy'].includes(move?.category)||
    ![f.x,f.z,f.angle,p.x,p.z,p.angle,p.age,move.maximumRange,move.anticipationDuration,move.activeDuration].every(Number.isFinite)||
    move.maximumRange<=0||move.anticipationDuration<=0||move.activeDuration<0||p.age<0)return null;
 const dx=f.x-p.x,dz=f.z-p.z,range=Math.hypot(dx,dz);
 if(range<.001)return null;
 const facing=(dx*Math.sin(p.angle)+dz*Math.cos(p.angle))/range;
 const reach=Math.min(2.1,move.maximumRange);
 const wind=move.anticipationDuration*60,active=move.activeDuration*60;
 const time=smooth(p.age/Math.max(1,wind*.72))*(1-smooth((p.age-wind)/Math.max(1,active+4)));
 const weight=time*smooth((reach+.35-range)/.55)*smooth((facing-.2)/.55);
 if(!weight)return null;
 const localX=-dx*Math.cos(f.angle)+dz*Math.sin(f.angle);
 const side=Math.abs(localX)>.10?Math.sign(localX):lead===-1?-1:1;
 return {side,weight};
}
export function cornerThreatArm(threat,side,upper,x,y,z){
 if(!threat||threat.side!==side)return [x,y,z];
 const w=.85*threat.weight;
 return [x+(side*(upper?.36:.18)-x)*w,y+((upper?.42:.88)-y)*w,z+((upper?.66:.35)-z)*w];
}
export function cornerThreatHandWeight(threat,side,weight){
 return threat?.side===side?weight*(1-threat.weight):weight;
}

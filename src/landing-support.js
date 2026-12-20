// src/landing-support.js
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
// Both boots are grounded on touchdown. The lead boot resumes the next
// gait cycle first; the trailing boot continues to absorb the load.
export function landingSupport(f,tick,side,lead){
 const r=f.landingMotion;
 if(f.mode!=='ready'||f.launch||f.exploring||f.salute||!r||
    ![r.t,r.load,r.traction,tick,f.angle].every(Number.isFinite)||
    ![-1,1].includes(side)||![-1,1].includes(lead))return null;
 const age=tick-r.t;
 if(age<0||age>=12||r.load<0||r.load>1||r.traction<=0)return null;
 const front=side===lead,start=front?2:4;
 const gait=smooth((age-start)/(12-start)),weight=1-gait;
 const vx=Number.isFinite(r.vx)?r.vx:0,vz=Number.isFinite(r.vz)?r.vz:0;
 const speed=Math.hypot(vx,vz);
 const along=(front?.18:-.08)*r.load*weight*clamp(speed/5)*clamp(1/r.traction,.75,1.35);
 const spread=side*.055*r.load*weight;
 return {weight,gait,x:Math.cos(f.angle)*spread+(speed>0?vx/speed*along:0),
  z:-Math.sin(f.angle)*spread+(speed>0?vz/speed*along:0)};
}

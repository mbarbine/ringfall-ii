// src/movement-dynamics.js
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const tractionByFloor=Object.freeze({canvas:1,yardTurf:.74,concrete:.88,rubber:1.16});
export function surfaceTraction(venue,outside,scale=1){
 const base=venue?.ring&&outside===true ? .82:tractionByFloor[venue?.floor]??1;
 return clamp(base*(Number.isFinite(scale)?scale:1),.5,1.6);
}
// Limit the change in the velocity vector, not the heading or root position.
export function steerVelocity(vx,vz,tx,tz,traction,acceleration,mass=1,dt=1/60){
 if(![vx,vz,tx,tz,traction,acceleration,mass,dt].every(Number.isFinite)||dt<=0||traction<=0||acceleration<=0||mass<=0)return {vx:0,vz:0};
 const speed=Math.hypot(vx,vz),goal=Math.hypot(tx,tz),dx=tx-vx,dz=tz-vz,gap=Math.hypot(dx,dz);
 const alignment=speed>.05&&goal>.05?clamp((vx*tx+vz*tz)/(speed*goal),-1,1):1;
 const steering=alignment<0?1.25:.62+.38*alignment;
 const amount=gap?Math.min(1,acceleration*traction*mass*steering*dt/gap):0;
 return {vx:vx+dx*amount,vz:vz+dz*amount};
}
export function airVelocity(vx,vz,retention){
 if(![vx,vz,retention].every(Number.isFinite))return {vx:0,vz:0};
 const speed=Math.hypot(vx,vz),scale=clamp(retention,0,1)*Math.min(1,6/(speed||1));
 return {vx:vx*scale,vz:vz*scale};
}
// Stop at a nearby opponent only when the flight vector is actually closing.
export function airStep(f,p,dt=1/60){
 let vx=f.vx??0,vz=f.vz??0;
 if(![vx,vz,f.x,f.z,dt].every(Number.isFinite)||dt<=0)return {x:0,z:0,vx:0,vz:0};
 const speed=Math.hypot(vx,vz);
 if(p&&!p.eliminated&&p.outside===f.outside&&[p.x,p.z].every(Number.isFinite)&&speed>.001){
  const dx=p.x-f.x,dz=p.z-f.z,along=(dx*vx+dz*vz)/speed,lateral=Math.abs(dx*vz-dz*vx)/speed;
  if(along>=0&&lateral<.8){
   const allowed=Math.max(0,along-Math.sqrt(.8**2-lateral**2));
   const scale=Math.min(1,allowed/(speed*dt));vx*=scale;vz*=scale;
  }
 }
 return {x:vx*dt,z:vz*dt,vx,vz};
}
export function landingRecord(jump,tick,traction,vx,vz){
 if(!jump||![jump.height,jump.speed,tick,traction].every(Number.isFinite))return null;
 return {t:tick,load:clamp((jump.height-.2)/1.1+.12*jump.speed/6,.12,1),traction:clamp(traction,.5,1.6),...([vx,vz].every(Number.isFinite)?{vx,vz}:{})};
}
// At foot contact a larger vertical load takes more momentum out of the
// horizontal slide. Only the actual surviving air velocity can carry over.
export function touchdown(jump,tick,traction,vx,vz,massKg){
 const record=landingRecord(jump??{height:.72,speed:0},tick,traction,vx,vz);
 if(!record)return null;
 record.load=clamp(record.load*clamp(Math.sqrt(massKg/100),.85,1.3),.12,1);
 return record;
}
export function landingRetention(record,input){
 const retain=clamp(.93-.29*record.traction-.28*record.load,.18,.68);
 // Bracing against the slide spends part of the remaining momentum.
 // Never reverse the velocity or add travel to a blocked landing.
 if(!input || input.act || input.guard || !Number.isFinite(input.x) || !Number.isFinite(input.z))return retain;
 const speed=Math.hypot(record.vx,record.vz);
 if(!(speed>.1))return retain;
 const oppose=clamp(-(input.x*record.vx+input.z*record.vz)/speed,0,1);
 return retain*(1-.25*oppose*record.traction);
}
export function landingPose(record,tick){
 if(!record||![record.t,record.load,record.traction,tick].every(Number.isFinite))return null;
 const age=tick-record.t;if(age<0||age>=12)return null;
 const weight=record.load*smooth((age+1)/3)*(1-smooth((age-3)/9));
 return {weight,drop:.12*weight,pitch:.16*weight};
}

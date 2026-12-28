// src/pivot-support.js
const finite=Number.isFinite;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u);};
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const point=p=>p&&[p.x,p.y,p.z].every(finite);
// A brief presentation-only pivot. The previous final solved support boot
// is a world-space sample, never an authoritative position or combat lock.
export function updatePivot(record,previous,f,tick,solvedTick,feet,duty){
 if(f.mode!=='ready'||f.guard||f.launch||f.exploring||f.salute||f.landingMotion||f.kineticBrake||
    ![tick,f.x,f.z,f.angle,f.vx,f.vz,f.speed,f.gaitPhase,duty].every(finite)||
    !Number.isSafeInteger(f.actionInstance)||f.actionInstance<0||f.speed<.15||
    f.reaction&&tick-f.reaction.t<=(f.reaction.duration??0)+(f.reaction.settle??12))return null;
 const dt=tick-previous?.tick;
 if(!previous?.grounded||!previous.pivotEligible||previous.mode!=='ready'||previous.actionInstance!==f.actionInstance||previous.outside!==f.outside||
    ![previous.x,previous.z].every(finite)||
    solvedTick!==previous.tick||!finite(dt)||dt<0||dt>4||Math.hypot(f.x-previous.x,f.z-previous.z)>.5)return null;
 if(record&&record.instance===f.actionInstance&&record.outside===f.outside&&tick>=record.t&&tick<record.t+8)return record;
 if(record&&tick>=record.t&&tick<record.t+12||dt===0)return null;
 if(![previous.vx,previous.vz,previous.angle].every(finite))return null;
 const speed=Math.hypot(previous.vx,previous.vz);
 if(speed<2.2)return null;
 const braking=clamp(-(previous.vx*(f.vx-previous.vx)+previous.vz*(f.vz-previous.vz))/speed/dt/.42);
 const turn=angleDelta(f.angle,previous.angle)/dt;
 const steer=Math.hypot(f.vx,f.vz)>.35?angleDelta(Math.atan2(f.vx,f.vz),Math.atan2(previous.vx,previous.vz))/dt:0;
 const signed=Math.abs(steer)>Math.abs(turn)?steer:turn;
 const intensity=Math.max(braking,clamp(Math.abs(signed)/.18));
 if(intensity<.55)return null;
 const foot=feet.filter(c=>[-1,1].includes(c.side)&&finite(c.phase)&&c.phase>=0&&c.phase<duty&&point(c.leg?.tipPosition))
   .sort((a,b)=>a.phase-b.phase)[0];
 if(!foot)return null;
 const tip=foot.leg.tipPosition;
 return {t:tick,instance:f.actionInstance,outside:f.outside,side:foot.side,phase:foot.phase,anchor:[tip.x,tip.y,tip.z],
  intensity,braking,turn:clamp(signed/.18,-1,1)};
}
export function pivotPose(record,tick){
 if(!record||![record.t,record.intensity,record.braking,record.turn,tick].every(finite))return null;
 const age=tick-record.t;if(age<0||age>=8)return null;
 const weight=record.intensity*smooth((age+1)/2)*(1-smooth((age-2)/6));
 return {weight,drop:.055*weight,pitch:-.10*record.braking*weight,roll:-.12*record.turn*weight,yaw:-.15*record.turn*weight};
}
export function pivotFootTarget(record,tick,side,phase,duty,goal){
 const pose=pivotPose(record,tick);
 if(!pose||record.side!==side||![phase,duty,record.phase].every(finite)||phase<record.phase||phase>=duty||
    !Array.isArray(record.anchor)||record.anchor.length!==3||!record.anchor.every(finite)||!point(goal))return null;
 const [x,y,z]=record.anchor,distance=Math.hypot(x-goal.x,y-goal.y,z-goal.z);
 if(distance>=.45)return null;
 // Release an old world-space plant before it reaches the hard cutoff.
 // Keep the existing nearby correction, but fade smoothly over the final
 // fifteen centimetres so crossing the reach limit cannot snap the boot.
 const reachFade=distance<=.30?1:smooth((.45-distance)/.15);
 const weight=pose.weight*smooth((duty-phase)/.12)*Math.min(1,.20/Math.max(distance,1e-9))*reachFade;
 if(weight<=0)return null;
 return {weight,x:goal.x+(x-goal.x)*weight,y:goal.y+(y-goal.y)*weight,z:goal.z+(z-goal.z)*weight};
}

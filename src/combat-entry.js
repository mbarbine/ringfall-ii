// src/combat-entry.js
const finite=Number.isFinite;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u);};
// Capture real velocity before state() clears it. Never infer a successful hit.
export function captureAttackEntry(f,p,move){
 if(!f||!p||!(f.rules>=39)||f.mode!=='ready'||f.guard||f.launch||f.landingMotion||f.wire||f.exploring||f.salute||
    !['quick','heavy'].includes(move?.category)||f.outside!==p?.outside||
    ![f.x,f.z,p.x,p.z,f.vx,f.vz].every(finite))return null;
 const speed=Math.hypot(f.vx,f.vz),angle=Math.atan2(p.x-f.x,p.z-f.z);
 if(speed<1.8||Math.hypot(p.x-f.x,p.z-f.z)<.01)return null;
 return {kind:'run',forward:clamp((f.vx*Math.sin(angle)+f.vz*Math.cos(angle))/6,-1,1),
  lateral:clamp((f.vx*Math.cos(angle)-f.vz*Math.sin(angle))/6,-1,1)};
}
export function captureReturnEntry(f,p,c){
 if(!f||!p||!(f.rules>=39)||!c||c.attacker!==p?.slot||f.outside!==p.outside||
    !(c.parry||c.weave&&c.evaded)||![-1,1].includes(c.side))return null;
 const side=!c.weave&&[-1,1].includes(c.redirect)?c.redirect:c.side;
 return {kind:c.weave?'weave':'parry',forward:.14,lateral:c.duck?0:side*(c.weave?.42:c.redirect?.24:.12)};
}
export function attackEntryPose(f,wind){
 const r=f.attackEntry;
 if(f.mode!=='attack'||!r||!['run','weave','parry'].includes(r.kind)||
    ![r.forward,r.lateral,f.age,wind].every(finite)||wind<=0||f.age<0||f.age>=wind||
    f.flight||f.airFrom||f.launch||f.rack||f.stepIn?.drive)return null;
 const u=f.age/wind,w=smooth(u/.24)*(1-smooth((u-.24)/.76));
 const forward=clamp(r.forward,-1,1),lateral=clamp(r.lateral,-1,1);
 return {kind:r.kind,weight:w,drop:.045*Math.hypot(forward,lateral)*w,
  pitch:.085*forward*w,roll:-.08*lateral*w,yaw:-.10*lateral*w};
}
// The authority uses discrete 6*u*(1-u)/8 increments over eight ticks.
// Fractional samples interpolate adjacent authoritative positions.
export function redirectProgress(age){
 if(!finite(age))return 0;
 const t=clamp(age,0,8),k=Math.floor(t);
 const sum=6*(8*k*(k+1)/2-k*(k+1)*(2*k+1)/6)/512;
 const next=k<8?6*(k+1)*(7-k)/512:0;
 return sum+(t-k)*next;
}
export function guardFoot(f,tick,side){
 const c=f.guardContact;
 if(f.mode!=='ready'||!c||f.wire||f.launch||f.landingMotion||f.kineticBrake||f.exploring||f.salute||
    ![-1,1].includes(side)||![tick,c.t,f.angle].every(finite))return null;
 const age=tick-c.t;
 if(c.check===true&&[-1,1].includes(c.side)&&age>=0&&age<12){
  const swing=side===-c.side,w=Math.sin(Math.PI*clamp(age/12))**2;
  return {kind:'check',x:0,z:0,y:swing?.12*w:0,roll:swing?.18*w:0,yaw:0,swing:swing&&w>0,phase:clamp(age/12)};
 }
 if(![-1,1].includes(c.redirect)||age<0||age>8||![c.start?.x,c.start?.z,c.goal?.x,c.goal?.z].every(finite))return null;
 const dx=c.goal.x-c.start.x,dz=c.goal.z-c.start.z;
 if(Math.hypot(dx,dz)>.25)return null;
 const phase=clamp(side===c.redirect?age/4:(age-4)/4),swing=phase>0&&phase<1;
 const shift=redirectProgress(8)*smooth(phase)-redirectProgress(age),arc=swing?Math.sin(Math.PI*phase)**2:0;
 return {kind:'redirect',x:dx*shift,z:dz*shift,y:.05*arc,roll:.10*arc,yaw:side*.04*arc,swing,phase};
}
export function guardBreakPose(f,tick){
 const c=f.guardContact;
 if(f.mode!=='stun'||!c?.brokenGuard||![-1,1].includes(c.side)||
    ![c.t,c.force,tick,f.actionStartedAt,f.duration].every(finite)||c.t!==f.actionStartedAt)return null;
 const age=tick-c.t,end=Math.min(21,f.duration);
 if(age<0||age>=end||end<=0)return null;
 const w=smooth((age+1)/3)*(1-smooth((age-3)/Math.max(1,end-3)))*clamp(c.force,.2,1);
 return {weight:w,side:c.side,pitch:-.17*w,roll:.11*c.side*w,drop:.065*w};
}

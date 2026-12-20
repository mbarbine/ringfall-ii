// src/air-handoff.js
const finite=Number.isFinite;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
// Preserve the parabola's vertical velocity in metres per simulation tick.
export function recordJumpHandoff(f){
 const h=f.jumpMotion?.height,d=f.duration,a=f.age;
 if(f.mode!=='jump'||![h,d,a].every(finite)||h<0||h>1.45+1e-9||d<=0||a<0||a>=d)return null;
 const u=a/d;
 return {apex:h,velocity:4*h*(1-2*u)/d,ascentTicks:Math.max(0,d/2-a)};
}
// A monotone Hermite segment, with a bounded incoming tangent and a flat end.
function segment(a,b,v,age,duration){
 const t=clamp(age/duration,0,1),s=smooth(t),span=b-a;
 const tangent=span>=0?clamp(v*duration,0,3*span):clamp(v*duration,3*span,0);
 return clamp(a+span*s+tangent*t*(1-t)**2,Math.min(a,b),Math.max(a,b));
}
export function airHandoffHeight(flight,age,wind,end,lift,catching=false){
 const r=flight?.jumpHandoff,start=flight?.start;
 if(!r||![r.apex,r.velocity,r.ascentTicks,start,age,wind,end,lift].every(finite)||
    r.apex<0||r.apex>1.45+1e-9||start<0||start>r.apex+1e-9||r.ascentTicks<0||wind<=0||end<=wind||lift<0)return null;
 const land=catching?wind:Math.max(wind+1,end-6);
 if(age<=0)return start;
 if(age>=land)return 0;
 if(r.velocity<=0||r.ascentTicks===0)return segment(start,0,r.velocity,age,land);
 const rise=catching?Math.min(wind*.5,r.ascentTicks):wind;
 const continued=Math.min(r.apex,start+r.velocity*rise*.5);
 const peak=catching?Math.max(start,continued):Math.max(start,lift,continued);
 if(age<=rise)return segment(start,peak,r.velocity,age,rise);
 return segment(peak,0,0,age-rise,land-rise);
}

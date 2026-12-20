// src/defensive-step.js
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
// Ordinary backstep moves 2.4 m/s for 17 ticks. The rear boot retreats first,
// then the lead boot catches up. The weave retains its dedicated motion.
export function defensiveStep(f,side,lead){
 if(f.mode!=='dodge'||f.guardContact?.weave||f.launch||f.eliminated||
    ![f.age,f.duration,f.angle].every(Number.isFinite)||f.duration!==17||f.age<0||f.age>f.duration||
    ![-1,1].includes(side)||![-1,1].includes(lead))return null;
 const t=clamp(f.age/f.duration),split=.5;
 const rear=side!==lead;
 const phase=clamp(rear?t/split:(t-split)/(1-split));
 const swing=phase>0&&phase<1;
 // Each boot travels the backstep distance once. Subtract root travel,
 // so the non-swinging boot remains stationary on an unobstructed floor.
 const along=Math.max(-.34,Math.min(.34,2.4*f.duration/60*(t-smooth(phase))));
 const arc=swing?Math.sin(Math.PI*phase)**2:0;
 return {x:Math.sin(f.angle)*along,z:Math.cos(f.angle)*along,y:.075*arc,
  roll:.16*arc,yaw:side*.07*arc,swing,phase};
}

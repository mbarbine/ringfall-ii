// src/defensive-step.js
import {contactZone} from "./impact.js";
import {cutsTable,tableOnFloor} from "./table.js";
import {venues} from "./league.js";

export function captureGuard(m,f,cmd,p) {
  if(f.guardStart==null){delete f.guardStep;return;}
  if(f.guardStart!==m.tick || !p || m.options.mode==="training")return;
  const x=p.x-f.x,z=p.z-f.z,d=Math.hypot(x,z)||1;
  const lateral=(cmd.x*z-cmd.z*x)/d;
  f.guardStep={slot:p.slot,side:Math.abs(lateral)>.55?Math.sign(lateral):0,
    low:cmd.z>.55 || (cmd.x*x+cmd.z*z)/d<-.55};
}

// A timed redirect moves the defender around the line of attack. It never
// changes the attacker's target, extends reach or scores a second impact.
export function redirect(m,f,p) {
  const read=f.guardStep;
  if(!read || read.slot!==p.slot)return;
  const c=f.guardContact;
  if(read.low && contactZone(p.action)==="leg") {
    c.check=true;
    f.poise=Math.min(100,f.poise+6);
    return;
  }
  if(!read.side || f.stamina<5)return;
  const v=venues[m.options.venue],s=read.side;
  const goal={x:f.x+Math.cos(f.angle)*s*.24,z:f.z-Math.sin(f.angle)*s*.24};
  if(f.outside || Math.abs(goal.x)>v.x-.52 || Math.abs(goal.z)>v.z-.52 ||
     tableOnFloor(m,f) && cutsTable(m.table,f,goal,.38))return;
  f.stamina-=3;
  c.redirect=s;c.start={x:f.x,z:f.z};c.goal=goal;
}

export function redirectStep(m,f) {
  const c=f.guardContact;
  if(!c?.redirect || f.mode!=="ready")return;
  const u=(m.tick-c.t)/8;
  if(u<=0 || u>1)return;
  const w=6*u*(1-u)/8;
  f.x+=(c.goal.x-c.start.x)*w;
  f.z+=(c.goal.z-c.start.z)*w;
  f.distance+=w*.24;
}

export function slowGuard(m,p,move) {
  const run=m.tick-(p.bracedAt??-180)<78?(p.braced??0)+1:1;
  p.braced=run;p.bracedAt=m.tick;
  p.poise=Math.max(0,p.poise-2.2-move.damage*.19-Math.min(8,Math.max(0,run-2)*1.7));
  if(p.poise>1 || run<3)return false;
  p.braced=0;p.poise=12;
  return true;
}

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

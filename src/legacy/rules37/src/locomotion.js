// src/locomotion.js
// Distance advances one continuous gait clock; speed changes stride, never phase.
import { fighters } from "./league.js";

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=v=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
export function gaitProfile(id,speed,height=fighters[id].physics.standingHeightM) {
  const run=smooth((Math.max(0,speed)-3)/2.2);
  const signature=clamp(.94+(fighters[id].style.stride-.8)*.17,.94,1.03);
  return {
    run,
    strideLength:height*(.9+.36*run)*signature,
    duty:.57-.19*run,
    lift:(.065+.15*run)*Math.sqrt(height/1.85),
    bounce:.018+.032*run,
  };
}

export function advanceGait(m) {
  if(m.version<21)return;
  for(const f of m.players) {
    const delta=Math.max(0,Math.min(.22,f.distance-(f.gaitDistance??0)));
    const profile=gaitProfile(f.design?.motion??f.id,f.speed,fighters[f.id].physics.standingHeightM);
    // Settle into double support while still. The next short tap starts a
    // step instead of resuming the airborne phase of the previous sprint.
    if(m.version>=32 && f.speed<.1 && f.mode==="ready") {
      const phase=f.gaitPhase??0;
      const rest=phase>.25 && phase<.75?.5:phase>.75?1:0;
      f.gaitPhase=(phase+(rest-phase)*.45)%1;
    } else f.gaitPhase=((f.gaitPhase??0)+delta/profile.strideLength)%1;
    f.gaitDistance=f.distance;
  }
}

export function sampleGait(a,b,k) {
  if(!Number.isFinite(a)||!Number.isFinite(b))return b??a;
  // A room interval is shorter than half a stride. Follow the forward wrap.
  const delta=(b-a+1)%1;
  return (a+delta*k)%1;
}

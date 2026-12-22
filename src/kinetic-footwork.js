// A short rest is a movement decision, never a stored attack. Keep the
// outside lane when clear, turn toward the center when the ropes close it.
import {sample} from "./initiative.js";
import {venues} from "./league.js";

export function exitLane(m,f,dx,dz,dist,side){
  const v=venues[m.options.venue], nearX=Math.abs(f.x)>v.x-.85, nearZ=Math.abs(f.z)>v.z-.85;
  const radial=dist<1.18?.62:dist<1.65?.31:dist>2.05?-.36:0;
  const lateral=dist<1.8?.48:.24;
  let x=radial*dx-side*lateral*dz,z=radial*dz+side*lateral*dx;
  // Cut across a blocked lane instead of holding a zeroed movement vector.
  if(nearX && x*f.x>0){
    x=-Math.sign(f.x)*.17;
    z=(Math.abs(f.z)>.5?-Math.sign(f.z):side)*.64;
  }
  if(nearZ && z*f.z>0){
    z=-Math.sign(f.z)*.17;
    x=(nearX || Math.abs(f.x)>.5?-Math.sign(f.x):side)*.64;
  }
  return {x,z};
}

export function paceFootwork(m,f,rival,cmd,brain,dist,dx,dz,persona,desperate){
  if(f.mode!=="ready" || rival.mode!=="ready" || f.outside || rival.outside ||
     brain.lastAct || f.buffer || f.wire || f.rebound || f.launch || f.reserveGoal || f.commit || f.combo?.code ||
     f.pendingPresses?.length || f.runTicks || m.pin || m.lock || m.standCount ||
     (cmd.act && !["punch","kick","grapple","headbutt"].includes(cmd.act))) {
    delete brain.breather;
    return;
  }
  // A low reserve changes aggression, never the cost or result of a move.
  // Keep a gap between entry and exit so the bot does not stutter at 12.
  let plan=brain.breather;
  if(plan && (plan.slot!==rival.slot || m.tick>=plan.until || f.stamina>=plan.target)){
    delete brain.breather;
    plan=null;
  }
  if(cmd.guard || dist>2.75 || dist<.01)return;
  if(!plan && f.stamina<14 && !desperate){
    plan=brain.breather={slot:rival.slot,until:m.tick+54,
      target:24-5*persona.risk,side:sample(m,f,m.tick,9181)<.5?-1:1};
    delete brain.stepPlan;
    delete brain.gripRead;
  }
  if(plan)return exitLane(m,f,dx,dz,dist,plan.side);
  if(cmd.act || cmd.run || f.stamina<18 || dist<1.28 || dist>2.25)return;

  // A fresh fighter can take the open lane after a breakaway. Do not chase
  // a circling rival or erase the previous read's hesitation window.
  if(!(brain.readAgain>m.tick) || brain.readAgain>m.tick+29 || rival.vx*dx+rival.vz*dz>=-1.1 ||
     (cmd.x??0)*dx+(cmd.z??0)*dz>0)return;
  const close=.56+.24*persona.risk;
  return {x:-dx*close,z:-dz*close};
}

// src/interception.js
// Advisory kinematics for existing rushes. Never move a fighter or award contact.
import {rushBook} from './breakneck.js';
const HZ=60,MAX_SPEED=7,EDGE_MARGIN=.18,RECOVERY_MARGIN=2;
const finite=(...values)=>values.every(Number.isFinite);

export function relativeMovement(f,p){
  const dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
  if(!finite(dx,dz,f.vx,f.vz,p.vx,p.vz)||gap<.001)return null;
  const vx=p.vx-f.vx,vz=p.vz-f.vz;
  return {gap,closing:-(dx*vx+dz*vz)/gap,
    targetClosing:-(dx*p.vx+dz*p.vz)/gap,lateral:(dx*vz-dz*vx)/gap};
}

// Only predict a stationary recovery when the complete contact window falls
// before release. A late recovery, bait, or moving special state is unknown.
function targetMotion(p,wind,context){
  if(!finite(p.vx,p.vz)||Math.hypot(p.vx,p.vz)>MAX_SPEED||p.wire||p.flight||p.airFrom||p.whip||p.launch||p.cross||p.spillLanding)return null;
  if(p.mode==='ready')return {vx:p.vx,vz:p.vz,recoveryTicks:0};
  if(p.mode==='attack'&&context?.window?.kind==='whiff'&&
     context.window.recoveryTicks>=wind+4+RECOVERY_MARGIN)return {vx:0,vz:0,recoveryTicks:context.window.recoveryTicks};
  if(!['stun','taunt'].includes(p.mode)||p.bait||p.wake||p.returning||p.guard||
     !finite(p.duration,p.age)||p.age<0||Math.hypot(p.vx,p.vz)>.05)return null;
  const recoveryTicks=p.duration-p.age;
  if(recoveryTicks<wind+4+RECOVERY_MARGIN)return null;
  return {vx:0,vz:0,recoveryTicks};
}

// Prepare the capped acceleration once for this forecast. All authored rushes
// enter contact after the eight-tick drive, so the terminal velocity is shared
// by every contact sample. Earlier future windows retain the same integration.
const DRIVE_TIME=8/HZ;
function accelerationPlan(vx,vz,ax,az,drive){
  const dx=ax*drive,dz=az*drive;
  const speed=Math.hypot(vx+dx,vz+dz);
  const scale=speed>MAX_SPEED?MAX_SPEED/speed:1;
  const ex=(vx+dx)*scale,ez=(vz+dz)*scale;
  return {ex,ez,x:(vx+ex)*.5*drive,z:(vz+ez)*.5*drive};
}

export function rushInterception(f,p,id,venue,context=null){
  if(!Object.hasOwn(rushBook,id)||!finite(f.x,f.z,p.x,p.z)||
     f.outside!==p.outside||p.eliminated)return null;
  const dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
  if(gap<.001)return null;
  const [, ,wind,,, ,close,travel]=rushBook[id];
  const motion=targetMotion(p,wind,context);
  if(!motion)return null;
  const {vx,vz,recoveryTicks}=motion;
  const ux=dx/gap,uz=dz/gap;
  // flightPlan/fly commit this much travel toward the launch-time target;
  // at wind the entire authored translation has been integrated.
  const advance=Math.min(travel,Math.max(0,gap-close));
  const reach=close+.17;
  let bestGap=Infinity,bestLateral=Infinity,possible=false;
  let firstContactTick=null,lastContactTick=null,contactTicks=0;
  const targetClosing=-(ux*vx+uz*vz);
  const acceleration=recoveryTicks?null:context?.acceleration;
  let ax,az,terminal=null;
  const accelerated=!!acceleration&&finite(acceleration.ax,acceleration.az);
  if(accelerated){
    ({ax,az}=acceleration);
    const mag=Math.hypot(ax,az);
    if(mag>12){ax*=12/mag;az*=12/mag;}
    if(wind>=8)terminal=accelerationPlan(vx,vz,ax,az,DRIVE_TIME);
  }
  for(let tick=wind;tick<=wind+4;tick++){
    const time=tick/HZ;
    let dx=vx*time,dz=vz*time;
    if(accelerated){
      const drive=Math.min(time,DRIVE_TIME),tail=time-drive;
      const plan=terminal??accelerationPlan(vx,vz,ax,az,drive);
      dx=plan.x+plan.ex*tail;dz=plan.z+plan.ez*tail;
    }
    const tx=p.x+dx,tz=p.z+dz;
    // An extrapolated rope/wall crossing may change velocity abruptly.
    if(venue?.ring&&!p.outside&&(Math.abs(tx)>venue.x||Math.abs(tz)>venue.z))return null;
    const rx=tx-f.x-ux*advance,rz=tz-f.z-uz*advance;
    const forward=rx*ux+rz*uz,lateral=Math.abs(rx*uz-rz*ux),distance=Math.hypot(rx,rz);
    bestGap=Math.min(bestGap,distance);bestLateral=Math.min(bestLateral,lateral);
    if(forward>=.12&&lateral<=.62&&distance<=reach){
      firstContactTick??=tick;lastContactTick=tick;contactTicks++;
    }
    if(forward>=.12-EDGE_MARGIN&&lateral<=.62+EDGE_MARGIN&&distance<=reach+EDGE_MARGIN)possible=true;
  }
  return {status:contactTicks?'plausible':possible?'uncertain':'unlikely',
    contactTick:wind,firstContactTick,lastContactTick,contactTicks,recoveryTicks,
    targetClosing,bestGap,bestLateral,reach};
}

export function allowRushInterception(f,p,id,venue,gap,minGap,context=null){
  if(!Number.isFinite(gap)||gap<minGap||gap>2.6)return false;
  const estimate=rushInterception(f,p,id,venue,context);
  // Within the existing selection band, only a clearly poor forecast vetoes
  // an assisted route. A prediction never vetoes an explicit native command.
  if(gap<=2.1)return estimate?.status!=='unlikely';
  // Earlier assistance needs more than a single optimistic sample. Closing
  // targets and still-committed recoveries qualify only on the fixed line.
  return !!(estimate?.contactTicks>=2&&(estimate.targetClosing>.5||estimate.recoveryTicks>0));
}

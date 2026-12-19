// src/interception.js
// Advisory kinematics for existing rushes. Never move a fighter or award contact.
import {rushBook} from './breakneck.js';
const HZ=60,MAX_SPEED=7,EDGE_MARGIN=.18;
const finite=(...values)=>values.every(Number.isFinite);

export function relativeMovement(f,p){
  const dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
  if(!finite(dx,dz,f.vx,f.vz,p.vx,p.vz)||gap<.001)return null;
  const vx=p.vx-f.vx,vz=p.vz-f.vz;
  return {gap,closing:-(dx*vx+dz*vz)/gap,
    targetClosing:-(dx*p.vx+dz*p.vz)/gap,lateral:(dx*vz-dz*vx)/gap};
}

export function rushInterception(f,p,id,venue){
  if(!Object.hasOwn(rushBook,id)||!finite(f.x,f.z,p.x,p.z,p.vx,p.vz)||
     f.outside!==p.outside||p.eliminated||p.mode!=='ready'||p.wire||p.flight||p.airFrom||
     Math.hypot(p.vx,p.vz)>MAX_SPEED)return null;
  const dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
  if(gap<.001)return null;
  const [, ,wind,,, ,close,travel]=rushBook[id];
  const ux=dx/gap,uz=dz/gap;
  // flightPlan/fly commit this much travel toward the launch-time target;
  // at wind the entire authored translation has been integrated.
  const advance=Math.min(travel,Math.max(0,gap-close));
  const reach=close+.17;
  let bestGap=Infinity,bestLateral=Infinity,plausible=false,possible=false;
  const targetClosing=-(ux*p.vx+uz*p.vz);
  for(let tick=wind;tick<=wind+4;tick++){
    const tx=p.x+p.vx*tick/HZ,tz=p.z+p.vz*tick/HZ;
    // An extrapolated rope/wall crossing may change velocity abruptly.
    if(venue?.ring&&!p.outside&&(Math.abs(tx)>venue.x||Math.abs(tz)>venue.z))return null;
    const rx=tx-f.x-ux*advance,rz=tz-f.z-uz*advance;
    const forward=rx*ux+rz*uz,lateral=Math.abs(rx*uz-rz*ux),distance=Math.hypot(rx,rz);
    bestGap=Math.min(bestGap,distance);bestLateral=Math.min(bestLateral,lateral);
    if(forward>=.12&&lateral<=.62&&distance<=reach)plausible=true;
    if(forward>=.12-EDGE_MARGIN&&lateral<=.62+EDGE_MARGIN&&distance<=reach+EDGE_MARGIN)possible=true;
  }
  return {status:plausible?'plausible':possible?'uncertain':'unlikely',
    contactTick:wind,targetClosing,bestGap,bestLateral,reach};
}

export function allowRushInterception(f,p,id,venue,gap,minGap){
  if(!Number.isFinite(gap)||gap<minGap||gap>2.6)return false;
  const estimate=rushInterception(f,p,id,venue);
  // Within the existing selection band, only a clearly poor forecast vetoes
  // an assisted route. A prediction never vetoes an explicit native command.
  if(gap<=2.1)return estimate?.status!=='unlikely';
  // Slightly earlier commitment only if the opponent is visibly approaching
  // and the original fixed flight line can plausibly intercept them.
  return estimate?.status==='plausible'&&estimate.targetClosing>.5;
}

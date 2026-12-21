// src/contextual-motion-input.js
import {returnPreview} from "./parry.js";
// Reuse authored motion families. Explicit native commands always win.
const perchAliases=Object.freeze({kung:'kick',smack:'punch',headbutt:'punch',fly:'jump',slam:'grapple',throw:'grapple'});
const diveTargets=new Set(['ready','stun','attack','taunt','dodge','jump','down']);

export function approachIntent(x,z,dx,dz,angle=0){
  if(![x,z,dx,dz,angle].every(Number.isFinite))return false;
  const gap=Math.hypot(dx,dz),motion=Math.hypot(x,z);
  if(gap<=0)return false;
  const toward=motion?(x*dx+z*dz)/(gap*motion):0;
  const facing=(Math.sin(angle)*dx+Math.cos(angle)*dz)/gap;
  const cross=Math.abs(x*dz-z*dx)/gap;
  // A deliberate diagonal chord must be able to reach the existing cross lane.
  // Do not mistake a pure sidestep or retreat for an attack toward the rival.
  return motion>=.48 ? toward>.75 || (motion>=.65 && toward>.48 && facing>.60 && cross>.42)
    : motion<.3 && facing>.85;
}

export function perchedAttackInput(f,p,input,venue,gap){
  if(f.mode!=='perched'||!venue?.ring||input.guard||input.neutral||
    f.eliminated||p.eliminated||f.outside!==p.outside||!diveTargets.has(p.mode)||
    !Number.isFinite(gap)||gap<0||gap>4.5||!Object.hasOwn(perchAliases,input.act))return input;
  // Only aliases with no native perched branch. Direction and press identity
  // survive, so the existing dive selector and authority own the outcome.
  return {...input,act:perchAliases[input.act]};
}

// One read-only assessment of the current exchange. A movement chord expresses
// intent; actual velocity and committed flight heading determine opportunity.
export function motionSituation(m,f,p,input,venue){
  const x=input.x??0,z=input.z??0,dx=p.x-f.x,dz=p.z-f.z;
  const valid=[x,z,dx,dz].every(Number.isFinite)&&!f.eliminated&&!p.eliminated&&
    !m.result&&(m.phase==null||m.phase==='live');
  const gap=Math.hypot(dx,dz),motion=Math.hypot(x,z),same=f.outside===p.outside;
  const toward=gap&&motion?(x*dx+z*dz)/(gap*motion):0;
  const angle=f.angle??0;
  const facing=gap&&Number.isFinite(angle)?(Math.sin(angle)*dx+Math.cos(angle)*dz)/gap:0;
  const hasVelocity=[f.vx,f.vz].every(Number.isFinite);
  const speed=hasVelocity?Math.hypot(f.vx,f.vz):0;
  const travel=hasVelocity&&speed>.3&&gap?(f.vx*dx+f.vz*dz)/(gap*speed):null;
  const forward=approachIntent(x,z,dx,dz,angle);
  // Live fighters always carry vx/vz. A zero or backwards velocity is not
  // a run-up, even if a stale sprint/rebound counter says otherwise.
  const heading=Number.isFinite(f.angle)?facing>.55:forward;
  const closing=hasVelocity?speed>=1.5&&travel>.25:
    (!Number.isFinite(f.speed)||f.speed>=1.5)&&heading;
  const counterAge=m.tick-f.guardContact?.t;
  const counter=counterAge>=0&&counterAge<=16 || returnPreview(m,f,p);
  const prop=!!m.objects?.some(o=>o.owner===f.slot&&o.brokenAt==null);
  const owned=!!(f.wire||f.surge||f.commit||f.inside||f.haul||f.rack||f.matPlay||f.groundPress||f.afterThrow);
  const nearCorner=!!(venue?.ring&&!f.outside&&Math.abs(f.x)>venue.x-.65&&Math.abs(f.z)>venue.z-.65);
  const targetState=!same?'other-surface':p.mode==='down'?'grounded':p.flight||p.airFrom||p.mode==='jump'?'airborne':
    ['ready','stun','attack','taunt'].includes(p.mode)?'upright':'occupied';
  const stride=f.runTicks>=9||f.rebound>0||f.coast>0;
  const coastAttack=!input.run&&(f.coast>0||f.rebound>0)&&f.speed>1.5;
  const free=valid&&same&&!counter&&!prop&&!owned&&!input.guard&&!input.neutral;
  const upright=targetState==='upright';
  return {valid,gap,motion,toward,same,facing,travel,closing,counter,prop,owned,nearCorner,targetState,
    // Preserve native explicit routes even when assist is unavailable.
    runningRush:free&&upright&&f.mode==='ready'&&stride&&(input.run||coastAttack)&&forward&&closing,
    airborneRush:free&&upright&&f.mode==='jump'&&f.jumpRun&&forward&&heading,
    diveAssist:free&&f.mode==='perched'&&!!venue?.ring};
}

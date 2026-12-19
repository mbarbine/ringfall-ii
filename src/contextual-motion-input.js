// src/contextual-motion-input.js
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

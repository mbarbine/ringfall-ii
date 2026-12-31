// src/material-impact.js
// Sample recorded landings without mutating authority or using render history.
import {gearFamily} from "./ringside-kit.js";
import {envImpactMove} from "./environment-moves.js";

const profiles={
  "canvas": {
    "damping": 5.8,
    "jointFriction": 0.82,
    "tipFriction": 0.76,
    "restitution": 0.18,
    "maxBounce": 0.44,
    "vertical": 1,
    "coupling": 1
  },
  "concrete": {
    "damping": 7.2,
    "jointFriction": 0.69,
    "tipFriction": 0.63,
    "restitution": 0.08,
    "maxBounce": 0.23,
    "vertical": 0.84,
    "coupling": 1.22
  },
  "rubber": {
    "damping": 6.5,
    "jointFriction": 0.72,
    "tipFriction": 0.68,
    "restitution": 0.13,
    "maxBounce": 0.32,
    "vertical": 0.91,
    "coupling": 1.08
  },
  "yardTurf": {
    "damping": 7.7,
    "jointFriction": 0.66,
    "tipFriction": 0.6,
    "restitution": 0.07,
    "maxBounce": 0.18,
    "vertical": 0.79,
    "coupling": 0.87
  }
};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const authorityTick=t=>Number.isSafeInteger(t)&&t>=0;
export function impactSurface(floor,ring=false,outside=false){
  const key=ring&&outside?"concrete":floor;
  return Object.freeze({... (Object.hasOwn(profiles,key)?profiles[key]:profiles.canvas)});
}
export function coupledRecoil(time,force,material,side=1){
  if(!Number.isFinite(time)||!Number.isFinite(force)||time<=0||time>=.85||force<=0)return {torso:0,neck:0,roll:0};
  const duration=Math.min(time,.85),dt=1/120;
  const strength=clamp(force,0,1.7)*material.coupling;
  let trunk=0,head=0,tv=1.15*strength,hv=0;
  for(let t=0;t<duration;t+=dt){
    const h=Math.min(dt,duration-t);
    const link=37*(head-trunk)+4.1*(hv-tv);
    tv+=h*(-105*trunk-12*tv+link);
    hv+=h*(-128*head-13*hv-link*1.4);
    trunk+=h*tv;head+=h*hv;
  }
  const f=clamp((.85-time)/.20,0,1),fade=f*f*(3-2*f);
  return {torso:clamp(trunk,-.12,.12)*fade,neck:clamp(head,-.10,.10)*fade,roll:clamp(side,-1,1)*clamp(trunk-head,-.11,.11)*fade};
}
export function landingContact(events,slot,tick,age){
  if(!Number.isFinite(tick)||!Number.isFinite(age))return undefined;
  for(let i=events.length-1;i>=Math.max(0,events.length-96);i--){
    const e=events[i];
    // Reject malformed clocks before the ordered history cutoff.
    if(!authorityTick(e?.t))continue;
    if(e.t<tick-age-3)break;
    if(e.t>tick||!Number.isFinite(e.impulse)||e.impulse<=0)continue;
    if(e.outcome!=null&&e.outcome!=="hit")continue;
    if((e.defender??e.target)===slot)return e;
  }
}

// A hinged chair folds, a rail springs back, a board absorbs the fall.
// These are art-directed response coefficients, not damage multipliers.
const collisions={
  table:[.76,.83,8.2,.06], pallet:[.85,.94,7.8,.08],
  chair:[.91,1.04,7.5,.11], bin:[.8,.96,7.7,.09],
  rail:[1.22,1.16,5.4,.21], steps:[1.12,1.3,6.8,.14],
  speaker:[.93,1.13,7.4,.1],ladder:[1.06,1.14,6.1,.17],
  door:[.86,.91,8.4,.08],case:[.95,1.08,7.1,.12]
};
export function landingObstacle(events,hit){
  if(hit?.type!=="throw" || hit.outcome!=="hit" || !authorityTick(hit.t) ||
    !Number.isInteger(hit.attacker) || !Number.isInteger(hit.defender))return null;
  // A board can give way during descent, well before a long carry settles.
  // Restrict that exception to the latter half of this recorded flight.
  // Tapes without a usable duration can only establish same-tick contact.
  const air=Number.isSafeInteger(hit.airTicks) && hit.airTicks>0 && hit.airTicks<=hit.t ? hit.airTicks : 0;
  const start=hit.t-Math.floor(air/2);
  for(let i=events.length-1;i>=Math.max(0,events.length-96);i--){
    const e=events[i];
    if(!authorityTick(e?.t) || e.t>hit.t)continue;
    if(e.t<start)break;
    if(e.t<hit.t && (e.type==="lift" || e.type==="throw") && (e.defender??e.target)===hit.defender)break;
    if(e.type!=="break" || e.slot!==hit.attacker || e.target!==hit.defender ||
      (e.prop!=="table" && e.t!==hit.t) || typeof e.prop!=="string" ||
      !e.moveId)continue;
    const crash=envImpactMove(e.prop,true);
    if(e.moveId!==crash && !(crash && ["takedown","arm_drag"].includes(hit.move) &&
      e.moveId===crash.replace(/_crash$/,"_drop")))continue;
    const kind=gearFamily(e.prop).replace(/(Left|Right)$/,"");
    if(!Object.hasOwn(collisions,kind))continue;
    const [lift,coupling,damping,restitution]=collisions[kind];
    return {kind,lift,coupling,damping,restitution};
  }
  return null;
}

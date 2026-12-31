// src/impact-accent.js
const authorityTick=t=>Number.isSafeInteger(t)&&t>=0;
const confirmedLoss=e=>e?.outcome==='hit'&&Number.isFinite(e.loss)&&e.loss>0;

// Recorded hits only. Never infer a hit from an animation or a move's nominal damage.
export function impactAccent(m,f){
 if(!(m.version>=39) || !f.damageMap)return null;
 const tick=f.damageMap.t;
 if(!Number.isFinite(m.tick)||!authorityTick(tick))return null;
 const age=m.tick-tick;
 if(!(age>=0 && age<36))return null;
 const events=m.events;
 if(!Array.isArray(events))return null;
 // Native event history is tick ordered. Keep the short live-tail scan,
 // but locate the last eligible event logarithmically on a long rewind.
 let end=events.length;
 if(end>16 && authorityTick(events[end-16]?.t) && events[end-16].t>tick){
  let low=0,high=end-16;
  while(low<high){
   const mid=low+Math.floor((high-low)/2);
   const clock=events[mid]?.t;
   // Malformed probes cannot establish a seek boundary; retain the full tail.
   if(!authorityTick(clock)){low=end;break;}
   if(clock<=tick)low=mid+1;
   else high=mid;
  }
  end=low;
 }
 for(let i=end-1;i>=0;i--){
  const e=events[i];
  if(!authorityTick(e?.t))continue;
  if(e.t<tick)break;
  if(e.t!==tick || e.defender!==f.slot || !confirmedLoss(e))continue;
  const zone=e.zone==='leg'?'leg':e.zone==='head'?'head':'body';
  // A malformed optional force must not send NaN into the visual accent.
  const recordedForce=Number.isFinite(e.landingForce)?e.landingForce:
    Number.isFinite(e.impulse)?e.impulse:.65;
  const force=Math.min(1.5,Math.max(.2,recordedForce));
  const pulse=Math.sin(Math.PI*Math.sqrt(age/36))**2*Math.min(1,force);
  return {zone,pulse,force,age};
 }
 return null;
}

// A heavier landing displaces the canvas further. Limit the extra deflection
// so the active contacts can follow it. Never add a deck event on a miss.
export function deckGain(e,players){
 if(!players || !confirmedLoss(e) || !Number.isFinite(e.landingForce))return 1;
 const mass=players[e.defender]?.mass;
 return Number.isFinite(mass)?Math.max(.86,Math.min(1.16,1+.15*(mass/105-1)+.12*(e.landingForce-1))):1;
}

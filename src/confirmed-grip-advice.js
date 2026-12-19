// src/confirmed-grip-advice.js
// Offer the existing confirmed-string power release only in its ordinary
// tie-up context. This does not issue commands or promise a successful grip.
export function confirmedGripAdvice(m,f,p,obstructed=false){
  const c=f?.combo;
  if(m.version<39||m.phase!=="live"||m.options.mode!=="singles"||m.pin||m.lock||
     m.standCount||m.intermission||m.result||!f||!p||f.eliminated||p.eliminated||
     obstructed||f.outside!==p.outside||f.guard||f.flight||f.airFrom||f.commit||f.groundPress||
     f.buffer||f.pendingPresses?.length||f.runTicks>18||f.rebound>0||f.coast>0||
     !c||typeof c.code!=="string"||! /^[PK]{2,6}$/.test(c.code)||c.target!==p.slot||
     !Number.isFinite(c.until)||c.until<m.tick||!Number.isFinite(f.stamina)||f.stamina<10||
     !["ready","stun","taunt"].includes(p.mode)||
     !(f.mode==="ready"||f.mode==="attack"&&f.confirmed&&f.target===p.slot))return null;
  const gap=Math.hypot(p.x-f.x,p.z-f.z);
  if(!Number.isFinite(gap)||gap>1.4)return null;
  return {cue:"Grab → Throw · Link the confirmed strikes",remaining:c.until-m.tick};
}

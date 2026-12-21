// src/flight-response.js
// All responses are read from resolved strikes. No input prediction or
// animation state is written into the simulation or replay.
const drives={spear:'crash',rebound:'turn',jumping_knee:'lift',running_uppercut:'lift',diving_forearm:'push'};
const reactions={
 // Chest fold, lateral give, neck flexion, neck yaw, timing, arm and leg impulse, heat.
 lift:[-.15,.052,-.245,.08,33,1.18,.92,2],
 turn:[-.06,.17,-.12,.32,30,1.13,.96,3],
 trip:[.084,.23,.05,.09,23,.85,1.28,2],
 crash:[.29,.11,.135,.066,25,1.23,1.09,5],
 push:[.225,.06,.104,.035,21,1.05,1.12,3]
};
// Reuse the contact-clock solver for the seven unarmed replies. Several
// IDs also occur outside a reversal, so the counter receipt is essential.
const replies={
 return_high_cross:[-.086,.036,-.18,.095,35,1.05,.94,2],
 corkscrew_uppercut:[-.169,.054,-.25,.088,34,1.2,.93,4],
 check_hook:[-.055,.161,-.113,.302,32,1.14,.97,3],
 shovel_hook:[.238,.087,.108,.115,26,1.1,1.04,3],
 return_sweep_kick:[.066,.212,.043,.064,22,.88,1.25,3],
 wheel_kick:[-.096,.182,-.154,.279,31,1.17,1.04,4],
 step_kick:[.245,.04,.116,.037,23,1.07,1.13,3]
};
const accents={faultline_kick:.72,summit_high_kick:.68,rockslide_cross:.64,eclipse_hook:.69,spear:.78};
export function flightResponse(e){
 if((e?.type!=='punch'&&e?.type!=='kick')||e.outcome!=='hit'||!(e.loss>0))return;
 if(e.counter && Object.hasOwn(replies,e.move))return replies[e.move];
 const kind=e.flight??drives[e.move];
 if(Object.hasOwn(reactions,kind))return reactions[kind];
}
export function flightRate(e){
 return Object.hasOwn(accents,e?.move)&&flightResponse(e)?accents[e.move]:1;
}
export function flightHeat(e){
 const profile=flightResponse(e);
 return profile?profile[7]+(Object.hasOwn(accents,e.move)?5:0):0;
}
export function receivedFlight(f,events){
 const t=f.reaction?.t;
 if(!Number.isFinite(t))return;
 const hit=events.findLast(e=>e.t===t&&e.defender===f.slot&&flightResponse(e));
 return flightResponse(hit);
}

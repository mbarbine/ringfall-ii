// src/pressure.js
// A run belongs to one pair. Only confirmed contacts can advance it.
// The same public events drive the HUD, replay and simulation.
export function pressure(m,f,p) {
  if(m.version<27 || m.options.mode==="training" || !p || f.outside!==p.outside)return;
  for(let i=m.events.length-1;i>=0;i--) {
    const e=m.events[i];
    if(m.tick-e.t>75)return;
    if(![e.slot,e.target].some(s=>s===f.slot || s===p.slot))continue;
    if(e.outcome || ["grip","reversal","switch","cover","escape","round","standing-count"].includes(e.type))
      return e.attacker===f.slot && e.defender===p.slot && e.pressure<3 ? e : undefined;
  }
}

export function strikeRun(m,f,p,prior,event) {
  if(m.version<27 || m.options.mode==="training" || !f.strikeKey || f.flight ||
     !["punch","kick"].includes(event.type))return;
  const brawl=m.options.format==="brawl";
  const change=prior && prior.zone!==event.zone;
  event.pressure=change?prior.pressure+1:1;
  if(event.pressure!==3)return;
  const h=p.reaction;
  h.surge=true;
  h.accent=h.zone==="head"?"turn":h.zone==="leg"?"trip":"crash";
  h.impulse=Math.min(1.5,h.impulse+(brawl?.45:.28));
  h.travel=Math.min(.74,h.travel+(brawl?.36:.2));
  event.impulse=h.impulse;
  event.label+=" · Aftershock";
  f.hype=Math.min(100,f.hype+(brawl?10:6));
}

// Eight compact performances for contested exchanges. Each row controls
// stance, motion before contact, follow-through and the receiver's response.
export const pressureBook=[
  [
    ["flash_high_palm","Flashpoint","high_punch",9,15,5,6,.065,.11,-.17,.02,.125,"snap","check"],
    ["drift_low_kick","Undertow","low_kick",13,18,8,9,-.16,.08,.19,-.105,.11,"trip","switch"]
  ],[
    ["carousel_hook","Carousel","left_hook",14,19,8,10,.275,-.13,.49,-.13,.215,"turn","sail"],
    ["foguete_front_kick","Foguete","front_kick",15,20,9,11,-.11,.25,-.33,.045,-.22,"push","draw"]
  ],[
    ["pivot_punch","Cross Frame","low_punch",10,14,5,6,-.11,-.125,.23,-.06,-.09,"fold","dip"],
    ["slide_calf_kick","Floor Switch","calf_kick",12,18,7,8,.135,-.08,-.14,-.11,.175,"trip","switch"]
  ],[
    ["breaker_uppercut","Breaker","uppercut",16,22,10,13,.083,-.305,.325,-.17,.25,"lift","dip"],
    ["freight_side_kick","Freight Train","side_kick",19,24,12,14,.13,.16,-.29,-.07,.32,"crash","draw"]
  ]
];

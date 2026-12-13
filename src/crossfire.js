// src/crossfire.js
// Motion samples use the spotbook's tick, metre and radian conventions.
// Keep each discipline's compact entry distinct from its long release.
export const crossfireStrikes=[
  [
    ["dart_high_cross","Blue Dart","high_punch",9,14,5,6,.058,.13,-.12,.015,.09,"snap","feint"],
    ["reed_punch","Reed Splitter","low_punch",12,16,6,8,-.17,-.16,.18,-.14,-.12,"fold","roll"],
    ["needle_calf_kick","Needle Step","calf_kick",12,16,7,7,-.12,.11,-.16,-.07,.15,"trip","stamp"],
    ["kite_front_kick","Kite Rising","front_kick",17,20,10,12,.12,.26,.23,.06,-.18,"push","feint"]
  ],[
    ["vine_hook","Grapevine","left_hook",14,19,8,10,.27,-.13,.36,-.16,.24,"turn","roll"],
    ["ginga_punch","Ginga Cross","low_punch",12,16,7,8,-.23,.08,-.29,-.11,-.21,"fold","feint"],
    ["marola_sweep_kick","Marola","sweep_kick",16,21,10,11,.28,-.15,.33,-.14,.24,"trip","roll"],
    ["serra_roundhouse","Serra Arc","roundhouse",20,24,13,14,-.29,.17,-.39,-.045,.29,"turn","stamp"]
  ],[
    ["collar_high_palm","Collar Post","high_punch",10,15,6,7,-.07,.06,-.14,.03,-.1,"push","stamp"],
    ["body_lock_punch","Body Lock","low_punch",10,16,6,7,.13,-.13,.21,-.13,.1,"fold","roll"],
    ["anchor_low_kick","Ankle Pick","low_kick",13,18,7,8,.16,-.07,.19,-.09,.13,"trip","feint"],
    ["pivot_side_kick","Pivot Out","side_kick",16,22,10,12,-.12,.17,-.24,-.06,-.23,"push","stamp"]
  ],[
    ["foundry_uppercut","Foundry","uppercut",16,21,10,13,-.11,-.28,.32,-.19,.28,"lift","roll"],
    ["doorframe_punch","Doorframe","low_punch",12,20,8,10,.21,-.15,-.23,-.11,-.18,"crash","stamp"],
    ["breakline_low_kick","Break Line","low_kick",14,20,8,10,-.19,.06,-.25,-.09,-.15,"trip","stamp"],
    ["switchback_front_kick","Switchback","front_kick",18,25,12,15,.13,.19,.31,-.065,.28,"crash","feint"]
  ]
];

export const crossfireThrows=[
  [["willow_side_toss","Willow Wheel","side_toss",47,16,.41,.18,-.42,.16,-1,-.61,1.35,"sleeve"]],
  [["cascade_whirl","Cascade","f5_whirlwind",50,18,.48,.19,.48,.21,1,.71,1.42,"rack"]],
  [["pivot_gutwrench","Cross Step","gutwrench",49,18,.44,.27,-.32,.19,-1,.29,1.32,"bridge"]],
  [["foundry_spinebuster","Foundry Drop","spinebuster",51,21,.53,.26,.39,.28,1,-.38,1.43,"seat"]]
];

// The defender earns a short reply on a plain block or whiff. A parry or
// weave already has its own return. Any intervening exchange spends it.
export function opening(m,f,p) {
  if(m.version<28 || m.options.mode==="training" || !p || f.outside!==p.outside)return;
  for(let i=m.events.length-1;i>=0;i--) {
    const e=m.events[i],elapsed=m.tick-e.t;
    if(elapsed>26)return;
    if(e.slot!==f.slot && e.target!==f.slot && e.slot!==p.slot && e.target!==p.slot)continue;
    if(!e.outcome) {
      if(["grip","reversal","cover","switch","lift","escape","round","standing-count","clutch"].includes(e.type))return;
      continue;
    }
    if(e.attacker!==p.slot || e.defender!==f.slot || e.mat || e.inside || e.weave || e.brokenGuard)return;
    if(e.type==="block" || e.type==="miss")return {ticks:26-elapsed,blocked:e.type==="block"};
    return;
  }
}

export function riposte(m,f,p,event,window) {
  if(!window || f.returning || !f.strikeKey || f.flight || !p.reaction)return;
  const h=p.reaction;
  event.counter=event.riposte=h.riposte=true;
  event.label+=" · Riposte";
  h.accent=h.zone==="leg"?"trip":h.zone==="head"?"snap":"fold";
  const rough=m.options.format==="brawl";
  event.impulse=h.impulse=Math.min(1.45,h.impulse+(rough?.32:.21));
  h.travel=Math.min(.61,h.travel+(rough?.23:.12));
  f.hype=Math.min(100,f.hype+(rough?7:4));
}

// src/breakneck.js
// Timings are ticks at 60 Hz. Separation, travel and rise are metres.
// Each route has a fixed landing line, with no homing after commitment.
export const rushBook={
  ridge_high_punch:["Ridge Runner","high_punch",12,27,12,9,.77,1.21,.14,.53,"lift"],
  canyon_hook:["Canyon Hook","left_hook",13,29,13,10,.76,1.12,.18,.59,"turn"],
  stampede_kick:["Stampede","front_kick",14,31,15,12,.92,1.43,.27,.66,"push"],
  scythe_sweep:["Grass Cutter","sweep_kick",13,31,12,10,.88,1.25,.10,.58,"trip"],
  rail_crossbody:["Freight Express","high_punch",15,34,16,13,.72,1.53,.24,.73,"crash"],
  switch_uppercut:["High Rail","uppercut",14,30,14,11,.75,1.24,.19,.61,"lift"],
  overpass_high_kick:["Overpass","high_kick",18,37,17,16,.84,1.54,.38,.71,"turn"],
  blue_ridge_kick:["Blue Ridge Boot","side_kick",16,36,16,15,.94,1.68,.39,.75,"push"],
  thunder_high_punch:["Thunderclap","high_punch",10,26,14,10,.8,1.21,.57,.62,"lift"],
  hawk_hook:["Screaming Hawk","left_hook",12,30,16,13,.77,1.34,.56,.68,"turn"],
  switchback_kick:["Switchback","front_kick",13,32,17,15,.94,1.55,.63,.72,"push"],
  skyline_high_kick:["Skyline","high_kick",15,34,18,15,.86,1.34,.59,.71,"turn"],
  falling_cross:["Falling Star","high_punch",14,33,18,14,.71,1.48,.53,.74,"crash"],
  sunset_high_punch:["Sunset Smash","high_punch",11,28,15,12,.77,1.28,.61,.67,"crash"],
  cascade_kick:["Cascade","side_kick",16,35,19,16,.94,1.49,.61,.79,"push"],
  comet_crescent:["Comet Arc","high_kick",17,37,19,16,.86,1.43,.68,.76,"turn"],
  faultline_kick:["Fault Line","front_kick",20,43,26,19,.96,1.91,.54,.94,"push"],
  summit_high_kick:["Summit Breaker","high_kick",19,42,27,20,.83,1.72,.69,.96,"turn"],
  rockslide_cross:["Rockslide","high_punch",20,44,26,18,.7,1.78,.42,.98,"crash"],
  eclipse_hook:["Total Eclipse","left_hook",18,40,25,18,.78,1.61,.58,.9,"turn"],
};
const lanes={
  smack:["ridge_high_punch","canyon_hook","thunder_high_punch","hawk_hook"],
  kung:["stampede_kick","scythe_sweep","switchback_kick","skyline_high_kick"],
  headbutt:["rail_crossbody","switch_uppercut","falling_cross","sunset_high_punch"],
  fly:["overpass_high_kick","blue_ridge_kick","cascade_kick","comet_crescent"]
};
const finish=["faultline_kick","rockslide_cross","summit_high_kick","eclipse_hook"];
export const isSpecial=id=>finish.includes(id);
export function rushRoute(m,f,p,input) {
  if(m.version<38 || m.options.mode==="training" || !p || p.outside!==f.outside ||
     !Object.hasOwn(lanes,input.act) || !["ready","stun","attack","taunt"].includes(p.mode))return;
  const air=f.mode==="jump" && f.jumpRun && f.age<29;
  if(!air && !(f.mode==="ready" && (f.runTicks>=9 || f.rebound>0 || f.coast>0)))return;
  const dx=p.x-f.x,dz=p.z-f.z,range=Math.hypot(dx,dz)||1;
  const cross=Math.abs((input.x||0)*dz-(input.z||0)*dx)>.42*range;
  const i=(air?2:0)+(cross?1:0);
  const finisher=finish[i];
  if(input.act==="fly" && f.hype>=75 && f.stamina>=rushBook[finisher][5])return finisher;
  const id=lanes[input.act][i];
  if(f.stamina>=rushBook[id][5])return id;
}
export function rushLabels(m,f,p,aim) {
  const labels={};
  for(const act of Object.keys(lanes)) {
    const id=rushRoute(m,f,p,{...aim,act});
    if(id)labels[act]=(isSpecial(id)?"★ ":"")+rushBook[id][0];
  }
  return labels;
}
// Body rotation, flight bank, coil and two-boot extension. Resolve the
// attacking limb against the fitted target after moving the pelvis.
export const aerialStyle={
  ridge_high_punch:[.16,-.07,.22], canyon_hook:[.15,.27,.92],
  stampede_kick:[-.4,.07,.23],scythe_sweep:[.1,.61,1.04],
  rail_crossbody:[.77,.67,.25],switch_uppercut:[-.12,-.29,.72],
  overpass_high_kick:[-.36,.37,.68],blue_ridge_kick:[-.69,.16,.25,true],
  thunder_high_punch:[.31,-.12,.29],hawk_hook:[.21,.54,.93],
  switchback_kick:[-.64,.22,.31],skyline_high_kick:[-.34,.63,.91],
  falling_cross:[.79,.33,.31],sunset_high_punch:[.49,-.38,.54],
  cascade_kick:[-.89,.12,.17,true],comet_crescent:[-.37,.45,.77],
  faultline_kick:[-.81,.19,.26,true],summit_high_kick:[-.38,.52,1.1],
  rockslide_cross:[.86,.34,.17],eclipse_hook:[.42,-.52,1.16]
};

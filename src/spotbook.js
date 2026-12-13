// src/spotbook.js
// Four influences per wrestler, independent of mode. Punch, kick and
// tie-up use the same blend but have separate spatial and timing costs.
export const disciplines=["Kung fu","Capoeira","Jiu-jitsu","Prison brawl"];
export const blends={
  chad:[5,1,4,7], holly_claw:[7,4,6,2], chad_young:[7,5,2,5],
  dale:[2,2,6,9], dale_young:[4,6,3,7], thomas:[4,1,9,4],
  atlas:[2,1,5,10], sonny:[9,5,2,4], sonny_young:[7,9,1,3],
  wrecking_ball:[1,2,4,10], steve:[10,4,3,2], vex:[5,10,2,2],
  john:[2,2,7,8], justin:[5,8,4,3], mondo:[3,4,3,9], nova:[4,7,1,7],
  gil:[7,2,9,3], josh:[3,2,8,7], chelsea:[9,6,4,1], brick:[2,1,8,9],
  britt:[5,9,6,1], beer_bandit_bill:[2,3,3,10], beer_bandit_ted:[3,1,6,9]
};
export const blendFor=f=>blends[f.design?.motion??f.id]??blends.chad;

// Timing in simulation ticks. Curve samples are in the fighter's facing
// plane, in metres for hand/boot excursion and radians for trunk rotation.
// ID, HUD, source contract, wind, recovery, cost, damage, lateral bow,
// vertical bow, coil, level change, late shoulder follow-through.
const striking=[
  [
    ["crane_high_palm","White Crane Palm","high_punch",13,17,7,9,.16,.17,-.19,.04,.23],
    ["tiger_hook","Tiger Claw Hook","left_hook",16,21,10,12,.21,-.12,.31,-.06,.25],
    ["bridge_palm","Iron Bridge Palm","low_punch",11,16,6,8,-.13,-.15,.15,-.08,.09],
    ["dragon_uppercut","Rising Dragon","uppercut",19,25,14,15,-.08,-.17,.38,-.11,.32],
    ["mantis_high_kick","Mantis Snap","high_kick",18,23,12,13,-.14,-.23,.26,-.05,.13],
    ["lotus_crescent_kick","Lotus Crescent","crescent_kick",23,29,15,15,.22,.16,.39,.04,.26],
    ["tiger_side_kick","Tiger Step","side_kick",17,22,11,12,-.15,.14,-.21,-.05,.17],
    ["silk_low_kick","Silk Cutter","low_kick",14,20,8,9,.17,.16,.21,-.09,.12],
  ],[
    ["ginga_hook","Ginga Hook","right_hook",17,19,10,11,.23,-.14,-.38,-.1,.33],
    ["balanco_palm","Balanço Palm","low_punch",14,20,8,9,-.11,.15,-.29,-.09,-.21],
    ["volta_high_cross","Volta Cross","high_punch",16,22,10,12,-.15,.115,.42,-.03,.31],
    ["armada_roundhouse","Armada","roundhouse",25,30,18,16,.27,.21,.68,-.16,.39],
    ["queixada_crescent_kick","Queixada","crescent_kick",21,25,14,14,-.24,.14,-.31,-.08,.31],
    ["bencao_front_kick","Bênção","front_kick",19,22,11,12,.14,.21,-.28,-.12,-.17],
    ["rasteira_sweep_kick","Rasteira","sweep_kick",22,29,14,12,.33,-.12,.53,-.21,.44],
    ["lua_high_kick","Meia Lua","high_kick",24,32,17,16,-.27,.22,-.49,-.15,-.32],
  ],[
    ["frame_palm","Frame Check","low_punch",10,16,5,7,-.11,-.08,-.08,-.05,-.12],
    ["collar_hook","Collar Hook","left_hook",13,17,8,9,.14,.09,.27,-.08,.17],
    ["level_uppercut","Level Change","uppercut",16,22,10,11,.18,-.17,-.15,-.16,.27],
    ["posting_high_cross","Post and Cross","high_punch",15,18,8,10,-.16,-.08,.21,-.07,.15],
    ["ankle_reap_kick","Ankle Reap","sweep_kick",20,25,13,12,-.24,-.09,-.29,-.15,.29],
    ["pendulum_calf_kick","Pendulum Cut","calf_kick",17,21,10,10,.18,.12,.28,-.11,.25],
    ["checking_front_kick","Distance Check","front_kick",15,20,9,9,-.19,.14,-.22,-.03,-.14],
    ["switch_reap_kick","Switch Reap","sweep_kick",23,26,14,12,.24,.11,-.41,-.18,-.31],
  ],[
    ["yard_high_cross","Yard Overhand","heavy",19,26,14,16,.16,.28,.32,-.11,.32],
    ["cell_hook","Cell Block Hook","right_hook",15,21,11,13,.24,.09,.37,-.07,.33],
    ["rush_punch","Rush Hammer","heavy",18,24,13,14,-.22,.21,.33,-.15,.29],
    ["riot_uppercut","Riot Lift","uppercut",18,26,14,15,.16,-.16,.29,-.14,.37],
    ["scrap_punch","Scrap Swing","low_punch",12,17,6,8,.16,-.15,-.22,-.1,.17],
    ["yard_thrust_kick","Yard Boot","front_kick",18,24,12,13,-.17,.18,.19,-.09,.25],
    ["lockup_low_kick","Lockup Cut","low_kick",14,20,9,10,.19,-.08,.23,-.08,.16],
    ["gate_axe_kick","Gate Drop","axe_kick",26,31,18,16,.19,.23,.42,-.14,.36],
  ]
];

// Time at load apex, dip, turn, clearance, cast side, release azimuth,
// travel and opposing grip targets. The thrower and receiver share a clock.
const paired=[
  [
    ["crane_side_toss","White Crane Toss","side_toss",54,17,.43,.13,.42,.14,-1,-.54,1.27,"sleeve"],
    ["lotus_suplex","Lotus Arch","suplex",59,20,.53,.19,-.29,.21,1,.29,1.37,"bridge"],
    ["dragon_cutter","Dragon Twist","cutter",43,16,.42,.12,.51,.11,1,.69,1.19,"collar"],
    ["tiger_spinebuster","Tiger Descent","spinebuster",50,19,.54,.26,-.32,.24,-1,-.31,1.48,"seat"]
  ],[
    ["volta_whirl","Volta Whirl","f5_whirlwind",63,19,.48,.15,-.52,.18,1,.82,1.52,"rack"],
    ["ginga_side_toss","Ginga Scissor Toss","side_toss",51,16,.39,.24,.59,.09,-1,-.78,1.34,"sleeve"],
    ["lua_destroyer","Moonfall","canadian_destroyer",62,20,.56,.22,-.39,.25,-1,-.47,1.45,"waist"],
    ["samba_cutter","Samba Switch","cutter",46,17,.38,.18,.56,.12,1,-.87,1.18,"collar"]
  ],[
    ["collar_side_toss","Collar Wheel","side_toss",47,15,.39,.25,.28,.06,-1,-.71,1.12,"sleeve"],
    ["butterfly_suplex","Butterfly Sweep","suplex",56,17,.46,.24,-.19,.14,1,-.42,1.23,"bridge"],
    ["rolling_gutwrench","Rolling Gutwrench","gutwrench",61,19,.57,.29,.41,.19,-1,.56,1.31,"waist"],
    ["switch_ddt","Switchback DDT","hammerlock_ddt",44,16,.45,.22,-.43,.08,1,.53,1.13,"collar"]
  ],[
    ["block_powerslam","Block Rush","running_powerslam",44,19,.39,.24,.31,.16,1,.34,1.58,"rack"],
    ["riot_powerbomb","Riot Bomb","powerbomb",58,22,.59,.28,-.34,.28,-1,-.19,1.52,"seat"],
    ["yard_press","Yard Press","gorilla_press_slam",71,23,.62,.23,.32,.29,1,.26,1.59,"rack"],
    ["lockup_lariat","Lockup Lariat","lariat_driver",39,16,.42,.13,-.54,.10,-1,-.76,1.21,"collar"]
  ]
];

export const strikes={}, throws={};
for(const [style,rows] of striking.entries())
  for(const [id,displayName,base,wind,recovery,cost,damage,bow,arc,coil,dip,follow] of rows)
    strikes[id]={style,displayName,base,wind,recovery,cost,damage,bow,arc,coil,dip,follow};
for(const [style,rows] of paired.entries())
  for(const [id,displayName,base,ticks,damage,peak,depth,wind,lift,side,angle,reach,grip] of rows)
    throws[id]={style,displayName,base,ticks,damage,peak,depth,wind,lift,side,angle,reach,grip};

export function expand(base) {
  const book={};
  for(const [id,p] of Object.entries(strikes)) {
    const kick=base[p.base].animationKey==="kick";
    book[id]={...base[p.base],id,displayName:p.displayName,damage:p.damage,
      anticipationDuration:p.wind/60,activeDuration:kick?.16:.13,
      recoveryDuration:p.recovery/60,staminaCost:p.cost,
      knockback:.44+p.damage*.047,knockdownStrength:.12+p.damage*.022};
  }
  for(const [id,p] of Object.entries(throws))
    book[id]={...base[p.base],id,displayName:p.displayName,damage:p.damage,anticipationDuration:p.ticks/60};
  return book;
}

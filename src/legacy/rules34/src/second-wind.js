// src/second-wind.js
// A family owns contact legality. Each performance specifies an approach,
// a change of direction, the body's transfer and the reaction at contact.
// Row order follows the four blends in spotbook. Angles are radians.
export const handsAndFeet=[
  [
    ["kite_high_cross","Kite String","high_punch",10,13,5,6,.095,.14,.095,-.03,.14,"snap","check"],
    ["cloud_palm","Parting Cloud","low_punch",13,16,7,9,-.13,.17,-.35,-.11,.06,"push","dip"],
    ["heron_hook","Heron Wing","left_hook",17,18,9,12,.31,.22,.48,-.09,-.17,"turn","sail"],
    ["bamboo_uppercut","Bamboo Spring","uppercut",16,21,11,13,-.07,-.29,.23,-.16,.29,"lift","dip"],
    ["pulse_punch","Reed Switch","low_punch",9,17,5,7,.09,-.105,.16,.02,-.12,"fold","switch"],
    ["gate_high_palm","Close the Gate","high_punch",15,18,8,10,-.21,.21,-.22,-.07,.24,"snap","draw"],
    ["lantern_high_kick","Lantern Rise","high_kick",18,23,13,14,.22,-.18,.39,.055,-.19,"lift","dip"],
    ["river_reap_kick","River Reap","sweep_kick",21,24,12,14,-.32,-.12,-.34,-.18,.24,"trip","draw"],
    ["needle_front_kick","Needle Point","front_kick",12,18,8,9,-.04,.22,.13,-.06,-.09,"push","check"],
    ["crane_calf_kick","Crane Step","calf_kick",15,18,9,10,.18,.085,.24,-.05,.18,"trip","switch"]
  ],[
    ["tide_hook","Riptide","right_hook",17,21,10,12,-.32,.10,-.57,.075,.25,"turn","sail"],
    ["lua_high_palm","Lua Switch","high_punch",12,17,7,8,.26,.12,.32,-.075,-.23,"snap","switch"],
    ["canto_punch","Canto","low_punch",14,17,7,9,-.27,-.13,.18,-.11,.16,"fold","dip"],
    ["marimba_uppercut","Marimba Lift","uppercut",18,23,11,14,.18,-.32,-.34,-.17,.33,"lift","draw"],
    ["vento_high_cross","Vento","high_punch",15,22,10,11,-.14,.25,-.46,-.08,-.26,"turn","switch"],
    ["orbit_palm","Outer Orbit","low_punch",16,20,8,11,.24,.14,.47,-.14,.17,"push","sail"],
    ["giro_roundhouse","Giro","roundhouse",21,28,15,17,-.345,.29,.56,-.16,.38,"turn","sail"],
    ["onda_crescent_kick","Onda","crescent_kick",18,24,13,14,.33,-.19,-.48,-.03,.26,"snap","draw"],
    ["queda_low_kick","Queda","low_kick",16,22,10,12,.28,.14,.36,-.18,-.24,"trip","dip"],
    ["bandeira_side_kick","Bandeira","side_kick",20,25,13,15,-.16,.31,-.39,.04,.29,"push","switch"]
  ],[
    ["scoop_palm","Under Frame","low_punch",11,14,6,7,-.145,-.09,-.17,-.08,-.11,"fold","check"],
    ["hook_pass_high","Pass and Post","high_punch",14,17,8,9,.22,.19,.26,-.065,.12,"snap","draw"],
    ["hip_uppercut","Hip Turn","uppercut",15,21,10,12,-.21,-.18,.41,-.125,.18,"lift","switch"],
    ["post_hook","Frame Hook","left_hook",12,18,7,9,.25,.055,-.23,-.07,-.21,"turn","check"],
    ["seam_punch","Seam Split","low_punch",10,16,5,7,.11,.11,.15,-.095,.115,"fold","draw"],
    ["bind_high_cross","Bind and Release","high_punch",16,21,9,11,-.18,-.13,-.27,.05,.18,"push","dip"],
    ["scissor_sweep_kick","Scissor Step","sweep_kick",19,24,12,13,.26,-.15,.29,-.2,-.27,"trip","sail"],
    ["ankle_calf_kick","Ankle Switch","calf_kick",13,19,8,9,-.21,.07,-.19,-.09,.125,"trip","switch"],
    ["posting_front_kick","Frame Kick","front_kick",15,21,10,11,.08,.24,.11,-.08,.15,"push","draw"],
    ["leg_pick_side_kick","Hip Hinge","side_kick",18,22,12,12,-.22,.17,-.33,-.11,.21,"fold","check"]
  ],[
    ["lockbox_hook","Lockbox","right_hook",13,23,9,12,.31,-.15,.31,-.12,.32,"turn","draw"],
    ["freight_high_cross","Freight Line","heavy",20,25,14,16,-.17,.33,-.32,-.16,.34,"crash","sail"],
    ["sidewall_punch","Sidewall","low_punch",11,16,6,8,-.16,-.18,.25,-.1,-.17,"fold","switch"],
    ["boiler_uppercut","Boiler Room","uppercut",17,25,11,15,.125,-.32,-.31,-.175,.34,"lift","dip"],
    ["breakout_high_palm","Breakout","high_punch",12,19,8,10,.19,.09,.15,.04,.11,"snap","check"],
    ["blockade_punch","Blockade","low_punch",18,20,10,13,.21,.13,.38,-.155,.24,"push","draw"],
    ["stairwell_low_kick","Stairwell","low_kick",14,19,9,10,.15,.12,-.29,-.14,.21,"trip","switch"],
    ["shutout_axe_kick","Shutout","axe_kick",22,28,16,17,-.27,.32,.44,-.12,.32,"crash","sail"],
    ["shove_front_kick","Running Board","front_kick",17,23,12,13,.145,.19,.23,-.11,-.15,"push","check"],
    ["concrete_roundhouse","Concrete Curve","roundhouse",20,26,14,16,.32,-.12,-.43,-.15,.36,"turn","draw"]
  ]
];

export const lifts=[
  [
    ["lotus_side_toss","Lotus Wheel","side_toss",49,15,.38,.18,-.4,.11,1,.49,1.19,"sleeve"],
    ["willow_cutter","Willow Bend","cutter",44,16,.47,.21,.38,.09,-1,-.34,1.26,"collar"],
    ["gale_suplex","Gale Bridge","suplex",62,21,.6,.27,-.34,.24,1,.19,1.54,"waist"],
    ["sunrise_press","Sunrise","gorilla_press_slam",68,22,.56,.16,.22,.26,-1,.41,1.38,"rack"]
  ],[
    ["roda_whirl","Roda Turn","f5_whirlwind",66,20,.54,.23,.64,.24,-1,-.59,1.39,"rack"],
    ["tide_destroyer","Turning Tide","canadian_destroyer",60,19,.48,.21,.58,.17,1,.54,1.48,"waist"],
    ["giro_side_toss","Giro Sweep","side_toss",52,17,.42,.28,-.52,.14,1,.83,1.51,"sleeve"],
    ["sol_spinebuster","Sol Drop","spinebuster",49,19,.46,.22,.51,.19,-1,-.5,1.41,"seat"]
  ],[
    ["thread_gutwrench","Thread the Needle","gutwrench",54,18,.48,.26,-.34,.16,1,-.41,1.22,"bridge"],
    ["underhook_ddt","Shoulder Roll","hammerlock_ddt",47,15,.4,.16,.31,.06,-1,-.25,1.1,"sleeve"],
    ["hip_side_toss","Hip Wheel","side_toss",46,16,.36,.29,.36,.085,1,.65,1.17,"waist"],
    ["anchor_suplex","Anchor Bridge","suplex",59,19,.51,.24,.21,.21,-1,.37,1.26,"bridge"]
  ],[
    ["sidetrack_lariat","Sidetrack","lariat_driver",41,16,.38,.21,.46,.095,1,.72,1.28,"collar"],
    ["freight_powerslam","Freight Drop","running_powerslam",49,19,.5,.29,-.36,.19,-1,-.38,1.5,"rack"],
    ["lockbox_powerbomb","Last Call","powerbomb",61,21,.55,.24,.39,.26,1,.43,1.47,"seat"],
    ["yard_gutwrench","Yard Shift","gutwrench",55,19,.46,.3,-.47,.14,-1,-.53,1.36,"waist"]
  ]
];

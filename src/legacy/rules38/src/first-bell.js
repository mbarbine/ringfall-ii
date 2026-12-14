// src/first-bell.js
// Compact openers have separate attack lines, returns and reactions. Longer
// motions remain available on a directional call or a confirmed finish.
// Name, base, startup, recovery, cost, damage, bow, arc, coil, dip, follow,
// reaction and entry use the same units as the rest of the move book.
export const quickStrikes = [
  [
    ["flicker_high_palm","Firefly","high_punch",6,10,5,5,.058,.095,-.09,.018,.12,"snap","flick"],
    ["skip_punch","Skipping Stone","low_punch",7,11,5,6,-.12,-.12,.13,-.065,-.13,"fold","skim"],
    ["sparrow_low_kick","Sparrow Cut","low_kick",8,14,6,7,.102,.115,.12,-.046,.115,"trip","skip"],
    ["bell_front_kick","Bell Ringer","front_kick",10,15,9,10,-.12,.18,-.14,.055,-.16,"push","stutter"],
  ],[
    ["meia_hook","Half Moon","left_hook",8,13,6,7,.205,-.145,.23,-.075,.21,"turn","skim"],
    ["shuffle_punch","Wrong Foot","low_punch",7,11,6,6,-.155,.067,-.18,-.08,-.13,"fold","stutter"],
    ["rattle_calf_kick","Rattlesnake","calf_kick",9,14,6,8,-.21,.083,.28,-.108,.19,"trip","skim"],
    ["pearl_side_kick","Black Pearl","side_kick",10,15,8,9,.147,-.14,-.22,.055,.21,"turn","skip"],
  ],[
    ["catch_high_palm","Hand Trap","high_punch",7,10,5,5,-.085,.04,-.12,-.018,.12,"snap","stutter"],
    ["wedge_punch","Short Wedge","low_punch",6,11,5,5,.09,-.13,.12,-.085,-.09,"push","flick"],
    ["heel_calf_kick","Heel Clip","calf_kick",8,13,6,7,.108,-.077,-.17,-.09,.15,"trip","flick"],
    ["post_front_kick","Push Off","front_kick",10,15,8,9,-.11,.135,.17,.038,-.19,"push","skip"],
  ],[
    ["rail_hook","Rail Splitter","right_hook",8,13,7,8,.22,.106,-.23,-.072,.245,"turn","skip"],
    ["gut_punch","Gut Check","low_punch",7,12,6,7,-.12,-.16,.19,-.092,.16,"fold","skim"],
    ["curb_low_kick","Curb Check","low_kick",9,14,6,8,.14,.09,-.21,-.046,-.16,"trip","stutter"],
    ["freight_front_kick","Freight Train","front_kick",10,16,9,10,-.108,.15,.16,.024,.2,"crash","flick"],
  ]
];

// The catch inherits the ordinary paired lift path and reversal window.
// The stick is sampled once on takeoff. The landing never tracks the target.
export const aerialThrows = [
  [["bell_cutter","Blue Ridge Cutter","cutter",55,18,.45,.12,.49,.11,-1,.62,1.1,"collar"]],
  [["mill_whirl","Mill Wheel","f5_whirlwind",64,21,.51,.18,-.53,.23,1,.93,1.5,"rack"]],
  [["switch_side_toss","Switchblade Toss","side_toss",56,17,.44,.15,-.48,.12,-1,-.77,1.37,"sleeve"]],
  [["quarry_spinebuster","Quarry Drop","spinebuster",60,20,.54,.25,.37,.28,1,-.36,1.42,"seat"]]
];
export function landingThrow(across,drive) {
  if(Math.abs(across)>.42)return across>0?"mill_whirl":"switch_side_toss";
  return drive>.42?"quarry_spinebuster":"bell_cutter";
}

// A deliberate standing press should never roll a long acrobatic wind-up.
// Route modest drift and neutral strings to an affordable, reachable attack.
// A confirmed third beat can still spend time and stamina on a named finish.
export function quickChoice(choices, hand, count, guarded) {
  // Open up the full arc after establishing the first two beats. The
  // caller resets this allowance when the opponent contests the opening.
  const cap=(hand?(guarded?10:8):10)+(count>=3?11:count>=2?3:0);
  const brisk=choices.filter(c=>c.ticks<=cap && (!guarded || c.ticks>=8 || c.zone==="leg") && c.margin>=0);
  return brisk.length?brisk:choices;
}

import { arcs } from "./infighting.js";
import { expand } from "./spotbook.js";
import { flightMoves } from "./breakaway.js";
import { environmentMoves } from "./environment-moves.js";
export const currentRules = 39;
// Original stable fighter and move IDs are the contract for simulation and replay.
import data from "./data/catalog.json" with { type: "json" };
export const roster = data.roster;
export const fighters = Object.fromEntries(roster.map((f) => [f.id, f]));
// Short confirmed links are separate moves so recordings retain their original data.
const link = (base,id,displayName,damage,anticipationDuration,staminaCost) => ({
  ...data.moves[base],id,displayName,damage,anticipationDuration,staminaCost,
  activeDuration:.20,recoveryDuration:.31,
});
export const moves = {
  ...data.moves,
  ...expand(data.moves),
  ...flightMoves(data.moves),
  ...environmentMoves(data.moves),
  ...Object.fromEntries(Object.entries(arcs).filter(([,a])=>a.name).map(([id,a])=>[id,{
    ...link(a.knee?"jumping_knee":"high_punch",id,a.name,a.damage,a.contact/60,a.cost),
    category:"clinch",activeDuration:2/60,recoveryDuration:(a.release-a.contact-2)/60,
  }])),
  return_high_cross:link("high_punch","return_high_cross","Slip Cross",10,.15,5),
  return_sweep_kick:{...link("sweep_kick","return_sweep_kick","Hook Sweep",11,.24,10),knockdownStrength:.62,recoveryDuration:.4},
  check_hook:link("left_hook","check_hook","Check Hook",10,.20,8),
  switch_low_kick:link("low_kick","switch_low_kick","Switch Cut",10,.215,9),
  corkscrew_uppercut:link("uppercut","corkscrew_uppercut","Corkscrew Uppercut",13,.25,11),
  running_uppercut:{...link("uppercut","running_uppercut","Flying Uppercut",17,14/60,17),
    maximumRange:2.05,recoveryDuration:.46,knockback:1.65,knockdownStrength:.62},
  diving_forearm:{...link("high_punch","diving_forearm","Diving Forearm",18,16/60,18),
    category:"heavy",maximumRange:2.25,recoveryDuration:.48,knockback:1.95,knockdownStrength:.7},
  pendulum_high_kick:link("high_kick","pendulum_high_kick","Pendulum Kick",14,.30,13),
  inside_reap_kick:{...link("sweep_kick","inside_reap_kick","Inside Reap",12,.33,15),knockdownStrength:.67,recoveryDuration:.47},
  inside_shin_kick:link("low_shin_kick","inside_shin_kick","Inside Shin Tap",8,.20,8),
  wheel_kick:link("crescent_kick","wheel_kick","Reverse Crescent",13,.31,14),
  heel_drop_kick:{...link("axe_kick","heel_drop_kick","Falling Heel",15,.37,17),recoveryDuration:.44},
  short_hook:{...link("low_punch","short_hook","Inside Hook",6,.20,6),category:"clinch"},
  tie_knee:{...link("jumping_knee","tie_knee","Clinch Knee",8,16/60,9),category:"clinch"},
  rail_cross:link("high_punch","rail_cross","Railroad Cross",8,.18,7),
  shovel_hook:link("low_punch","shovel_hook","Riverside Shovel Hook",9,.21,8),
  step_kick:link("front_kick","step_kick","Step-in Boot",10,.23,9),
  arc_kick:link("roundhouse","arc_kick","Ridgeline Round Kick",12,.29,12),
  frog_splash:{...data.moves.aerial,id:"frog_splash",displayName:"Skyline Frog Splash",
    anticipationDuration:.6,activeDuration:.2,recoveryDuration:.89,staminaCost:24,damage:24},
};
// Leave room for the last stride and shoulder turn. Older tapes still
// resolve against the wind-up recorded under their own rules.
const clothesline = { ...moves.rebound, anticipationDuration: 11/60 };
const spear = { ...moves.spear, anticipationDuration: 16/60 };
// Do not retroactively shorten an archived attack. All consumers of a
// live motion use the same compressed startup, contact and release data.
const responsive={};
for(const [id,m] of Object.entries(moves)) {
  if(!["quick","heavy"].includes(m.category) ||
     /spear|rebound|running|jump|wizard|flying|diving|prop|aerial|tornado|overhead|scissor|spinning/.test(id))continue;
  const kick=m.animationKey==="kick";
  const cap=id==="headbutt"?8:id==="slap"?6:m.damage>=14?kick?15:12:kick?11:8;
  responsive[id]={...m,anticipationDuration:Math.min(m.anticipationDuration,cap/60),
    activeDuration:Math.min(m.activeDuration,(kick?7:6)/60),
    recoveryDuration:Math.min(m.recoveryDuration,(kick?14:11)/60)};
}
export function moveAt(action, version) {
  // Environmental moves enter the repertoire at rules 39. Older tapes
  // never recorded one, and must never resolve one.
  if(typeof action==="string" && action.startsWith("env_") && version<39)return undefined;
  if(version>=32 && responsive[action])return responsive[action];
  if (version>=20 && action==="rebound") return clothesline;
  if (version>=20 && action==="spear") return spear;
  return moves[action];
}
export const balance = data.balance;
export const venues = {
  dome: {
    name: "FRWF Arena",
    ring: true,
    floor: "canvas",
    color: 0xe33646,
    accent: 0x416fc6,
    x: 5.75,
    z: 4.25,
  },
  turkey_dome: {
    name: "Turkey Dome",
    ring: true,
    floor: "canvas",
    color: 0xc56234,
    accent: 0xedd59c,
    x: 5.75,
    z: 4.25,
  },
  yard: {
    name: "Backyard Fight Pit",
    ring: false,
    floor: "yardTurf",
    color: 0x798257,
    accent: 0xefba83,
    x: 9,
    z: 7,
  },
  backstage: {
    name: "Backstage Fight Club",
    ring: false,
    floor: "concrete",
    color: 0x426d7e,
    accent: 0xe3a027,
    x: 7,
    z: 6,
  },
  underground: {
    name: "FRWF Underground",
    ring: false,
    floor: "rubber",
    color: 0x615283,
    accent: 0xbd4c79,
    x: 9,
    z: 7,
  },
};
export const drills = {
  skycatch:{title:"Flying catch",instruction:"Jump, then tap Grab before you land. Stay neutral for a cutter or steer across for a turning throw.",goal:1},
  ten:{title:"Ten kicks",instruction:"Tap Kick ten times against the guard. Each blocked kick counts once. Guard cancels the rest.",goal:10},
  hardline:{title:"Hardline headbutt",instruction:"Use Headbutt up close. Stay in reach until the hit lands.",goal:1},
  thunder:{title:"Mount rush",instruction:"Hold Guard and tap Punch to mount. Release Guard and tap Punch, Kick, Punch or Kick, Punch, Kick.",goal:1},
  pursuit:{title:"Follow through",instruction:"Tap Action to start a signature. Tap Action again as the partner retreats. Land the lift.",goal:1},
  mat:{title:"On the mat",instruction:"Punch for elbow, Kick for leg drop, Guard + Kick for head plunge. Guard + Punch to mount. On each beat use Punch for the head or Kick for a body hook. Grab to drag by the hair. Land a drop or mount.",goal:1},
  airborne:{title:"Air time",instruction:"Jump, then Punch. Jump again and Kick. Steer across the opponent for a turning attack.",goal:2},
  clutch:{title:"Break the clutch",instruction:"Escape the clutch. Tap a primary on the bright beats. Each beat can add one bonus.",goal:1},
  breakout:{title:"Beat the count",instruction:"Once the cover lands, tap Punch, Kick, Grab or Action repeatedly. Green gives bonus progress.",goal:1},
  inside:{title:"Inside three",instruction:"Grab. Tap Punch or Kick for inside strikes. Land three, then Throw (U) or Action for the chain finish. Guard + Throw takes them down.",goal:1},
  apron:{title:"Under the ropes",instruction:"At ringside, tap Grab beside a downed opponent’s boots to pull them out.",goal:1},
  weave:{title:"Step outside",instruction:"Hold Up or Down and tap Dodge on green. Answer with Punch, Kick or Grab. Land two counters.",goal:2},
  parry:{title:"Parry and return",instruction:"Tap Guard just before contact, then Punch, Kick or Grab. Try Up + Kick for a high return.",goal:1},
  switch:{title:"Switch behind",instruction:"Grab, then Dodge to circle behind. Release the stick and press Throw (U) or Action for a bridging suplex.",goal:1},
  pressure:{title:"Win the hold",instruction:"Grab, Dodge to switch, then hold Guard and press Action. Tap Action on each cue to build pressure.",goal:1},
  iron:{title:"Beat the hold",instruction:"Tap Grab on the bright beats. Drain all pressure or survive six beats.",goal:1},
  escape: {
    title:"Escape the carry",
    instruction:"Let the partner lift you. On green press Grab to slip free, or hold Guard and press Grab to take the back.",
    goal:1,
  },
  wreckage: {
    title: "Through the table",
    instruction:
      "Tie up with Grab, then Lift (F / R3). Walk toward the table. When the landing call reads Table, press Punch to slam.",
    goal: 1,
  },
  slip: {
    title: "Slip the splash",
    instruction:
      "Let the partner send you into the corner. Watch the rush. On the cue, tap Dodge (Q or LB) to slip clear.",
    goal: 1,
  },
  corner: {
    title: "Corner to cover",
    instruction:
      "Tie up with Grab, then press Corner (R or LT). When the opponent hits the pads, press Punch or Kick to rush. Cover with Action.",
    goal: 1,
  },
  combo: {
    title: "One-Two Boot",
    instruction:
      "Close in. Land Punch, Punch, Kick on the same opponent before the chain expires.",
    goal: 1,
  },
  whip: {
    title: "Work the ropes",
    instruction:
      "Secure a tie-up near center ring, then hold Run and press Grab. Watch the opponent rebound.",
    goal: 1,
  },
  rise: {
    title: "Beat the ten-count",
    instruction:
      "Press Action on three distinct highlighted beats to get back up.",
    goal: 1,
  },
  runway: {
    title: "Running attacks",
    instruction: "Sprint in. Land a clothesline, a jumping knee and a spear in any order.",
    goal: 3,
  },
  alternate: {
    title: "Hands and feet",
    instruction: "Land four strikes. Alternate Punch and Kick. Tap 1× to slow down.",
    goal: 4,
  },
  timing: {
    title: "Strike timing",
    instruction:
      "Land three punches. Hold left or right as you press Punch for a hook.",
    goal: 3,
  },
  guard: {
    title: "Read the guard",
    instruction:
      "Hold Guard as the sparring partner strikes. Block three contacts.",
    goal: 3,
  },
  throw: {
    title: "Clinch to cover",
    instruction:
      "Close in, Grab, then Throw (U) or Action to throw. Use Action beside the downed partner to cover.",
    goal: 1,
  },
};
export function unlocked(f, flags = {}) {
  return f.id.endsWith("_young")
    ? !!flags.young
    : f.id !== "brick" || !!flags.mike;
}
export function unlockCode(keys) {
  const sequence = keys.toLowerCase();
  if (sequence.endsWith("abacabb")) return "young";
  if (sequence.endsWith("uuddlrlrba")) return "mike";
}

import {recordJumpHandoff} from "./air-handoff.js";
// src/breakaway.js
// Clip timings in simulation ticks. Each profile is a committed launch with
// its own contact distance, maximum travel, landing and reaction.
// The six directional launches share timing data between the controls,
// simulation, sound and the two halves of the airborne pose.
import {rushBook} from "./breakneck.js";
import {jumpFlightStart} from "./motion-continuity.js";
export const launches={
  skywheel_high_kick:["Skywheel","high_kick",19,39,18,16,.84,1.42,.59,.68,"turn"],
  orbit_sweep:["Low Orbit","sweep_kick",13,31,12,11,.91,1.19,.14,.66,"trip"],
  comet_high_elbow:["Overcast Elbow","high_punch",14,31,14,12,.69,1.22,.34,.61,"crash"],
  split_boot_kick:["Split Decision","front_kick",16,38,16,14,.94,1.58,.51,.73,"push"],
  roll_high_kick:["Cathedral Heel","high_kick",24,46,20,20,.81,1.24,.68,.81,"crash"],
  butterfly_side_kick:["Butterfly","side_kick",18,38,17,16,.9,1.48,.44,.67,"turn"],
};
export const leaps={
  ...launches,...rushBook,
  vault_high_cross: ["Vaulting Cross","high_punch",10,24,10,7,.84,.69,.43,.50,"lift"],
  comet_hook: ["Comet Hook","left_hook",13,27,12,9,.77,.74,.48,.56,"turn"],
  switch_air_kick: ["Air Switch","front_kick",12,28,13,9,.95,.86,.55,.60,"push"],
  orbit_high_kick: ["Orbit Kick","high_kick",15,31,15,11,.84,.89,.62,.66,"turn"],
  meteor_high_punch: ["Meteor Punch","high_punch",10,26,17,12,.85,1.32,.51,.71,"lift"],
  jetstream_kick: ["Jetstream Boot","side_kick",12,29,19,13,.94,1.42,.63,.76,"push"],
  canyon_press: ["Canyon Press","high_punch",12,32,17,12,.72,1.38,.39,.70,"crash"],
  runway_kick: ["Runway Dropkick","front_kick",19,37,18,17,.96,1.57,.65,.73,"push"],
  pendulum_sweep: ["Slipstream Sweep","low_kick",15,31,13,13,.89,1.07,.16,.58,"trip"],
  spring_uppercut: ["Springboard Uppercut","uppercut",22,39,12,12,.75,.52,.17,.53,"lift"],
  backspin_sweep: ["Get-up Scissor","sweep_kick",18,40,11,11,.87,.54,.06,.48,"trip"],
};
export const profiles=Object.fromEntries(Object.entries(leaps).map(([id,
  [name,base,wind,end,damage,cost,close,travel,lift,force,sell]])=>
  [id,{name,base,wind,end,damage,cost,close,travel,lift,force,sell,kick:base.endsWith("kick")}]));
// A catch goes straight into a paired performance. It spends stamina at
// takeoff and has no strike damage of its own, even on a guarded contact.
const catchProfile={name:"Flying clinch",base:"high_punch",wind:13,end:43,
  damage:0,cost:16,close:.68,travel:1.24,lift:.44,force:0,sell:"catch",kick:false};
export const flightProfile=id=>id==="flying_clinch"?catchProfile:profiles[id];
export function canFlyGrab(m,f,p) {
  return m.version>=31 && (m.options.mode!=="training" || m.options.drill==="skycatch") && f.mode==="jump" &&
    f.age<29 && f.stamina>=catchProfile.cost && p && !p.eliminated && f.outside===p.outside &&
    ["ready","stun","taunt","attack","dodge"].includes(p.mode);
}
export function flightMoves(data) {
  return Object.fromEntries(Object.entries({...profiles,flying_clinch:catchProfile}).map(([id,s])=>[id,{
    ...data[s.base],id,displayName:s.name,category:"flight",
    damage:s.damage,staminaCost:s.cost,anticipationDuration:s.wind/60,
    activeDuration:4/60,recoveryDuration:(s.end-s.wind-4)/60,
    maximumRange:s.close+.17,knockdownStrength:s.force,knockback:2.2*s.force
  }]));
}
export function relative(f,p,input) {
  const x=p.x-f.x,z=p.z-f.z,d=Math.hypot(x,z)||1;
  return {across:((input.x||0)*z-(input.z||0)*x)/d,drive:((input.x||0)*x+(input.z||0)*z)/d};
}
export function airChoice(f,p,input) {
  const kick=input.act==="kick";
  if(f.jumpRun)return kick?"jetstream_kick":"meteor_high_punch";
  const {across,drive}=relative(f,p,input);
  const turn=Math.abs(across)>.42 || input.guard || drive<-.42 ||
    (Math.abs(drive)<.15 && f.recentStrikes?.at(-1)===(kick?"switch_air_kick":"vault_high_cross"));
  return kick?(turn?"orbit_high_kick":"switch_air_kick"):(turn?"comet_hook":"vault_high_cross");
}
export function sprintKick(m,f,p,input) {
  if(m.version<24 || m.options.mode==="training")return "jumping_knee";
  const {across,drive}=relative(f,p,input);
  const gap=Math.hypot(f.x-p.x,f.z-p.z);
  if(drive<-.42 || Math.abs(across)>.52 || (p.guard && gap<1.61))return "pendulum_sweep";
  if(gap>1.6 || f.recentStrikes?.at(-1)==="jumping_knee")return "runway_kick";
  return "jumping_knee";
}
export function flightPlan(f,p,input,id) {
  const s=flightProfile(id),gap=Math.hypot(p.x-f.x,p.z-f.z);
  const {across}=relative(f,p,input);
  const side=Math.abs(across)>.36?Math.sign(across):((s.kick?f.kicks:f.chain)%2?-1:1);
  const rise=f.mode==="jump"?f.age:0;
  const start=jumpFlightStart(f);
  const travel=Math.min(s.travel,Math.max(0,gap-s.close));
  const jumpHandoff=recordJumpHandoff(f);
  return {start,side,travel,angle:Math.atan2(p.x-f.x,p.z-f.z),rise,...(jumpHandoff?{jumpHandoff}:{})};
}
export function fly(f,clear) {
  const {wind}=flightProfile(f.action);
  if(f.age>wind)return;
  const t=(f.age-.5)/wind;
  // Integrate instead of resetting position. A wall, a sidestep or a
  // collision changes the outcome, never the target of a launched attack.
  const step=f.flight.travel*(1.36-.72*t)/wind;
  f.x+=step*Math.sin(f.flight.angle);
  f.z+=step*Math.cos(f.flight.angle);
  f.distance+=step;
  clear();
}

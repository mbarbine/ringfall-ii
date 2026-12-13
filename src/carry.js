// src/carry.js
import { sample } from "./initiative.js";

// Lane angles are relative to the carrier. Only the two straight drives
// and the press may clear the ropes. The preview and flight share this map.
export const landings = [
  { act:"punch",   id:"powerbomb",          pad:"Bomb",   reach:1.36, arc:0,    spill:true },
  { act:"kick",    id:"running_powerslam",  pad:"Drive",  reach:1.63, arc:0,    spill:true },
  { act:"grapple", id:"side_toss",          pad:"Toss",   reach:1.72, arc:1.57 },
  { act:"action",  id:"death_valley_driver",pad:"Roll",   reach:1.04, arc:.68 },
  { act:"punch",   id:"gorilla_press_slam", pad:"Press",  reach:1.87, arc:0,    spill:true },
  { act:"kick",    id:"jackhammer",         pad:"Stall",  reach:1.12, arc:0 },
  { act:"grapple", id:"olympic_slam",       pad:"Spin",   reach:1.25, arc:2.18 },
  { act:"action",  id:"suplex",             pad:"Bridge", reach:1.32, arc:Math.PI },
];
export const releaseTick = 38;
export const canWriggle = age => age >= 20 && (age - 20) % 75 < 18;

export function selectLanding(f,input) {
  const i=landings.findIndex(l=>l.act===input.act);
  if(i<0)return;
  const lane=landings[i+(input.guard?4:0)];
  const lateral=input.x*Math.cos(f.angle)-input.z*Math.sin(f.angle);
  // A neutral lateral throw opens towards the centre of the venue.
  const centre=f.z*Math.sin(f.angle)-f.x*Math.cos(f.angle);
  const side=Math.sign(Math.abs(lateral)>.32?lateral:centre)||1;
  return {id:lane.id,side};
}

export function landingPath(f,curve=1) {
  const lane=landings.find(l=>l.id===f.rack?.id)??landings[0];
  const angle=f.angle+lane.arc*(f.rack?.side??1)*curve;
  const reach=.36+(lane.reach-.36)*curve;
  return {x:f.x+Math.sin(angle)*reach,z:f.z+Math.cos(angle)*reach,angle:angle+Math.PI,spill:lane.spill};
}

// Decide once per lift. Vary the release with available space and fatigue,
// and avoid repeating the previous route even after an intervening clinch.
export function carryPlan(m,f,target) {
  if(f.rack?.id)return {};
  const epoch=m.tick-f.age;
  const distance=target?Math.hypot(target.x-f.x,target.z-f.z):Infinity;
  const pursue=distance<4.5 && f.age<120 && f.stamina>13 && sample(m,f,epoch,84)<.66;
  if(pursue && (distance>1.65 || (distance>.2 &&
      ((target.x-f.x)*Math.sin(f.angle)+(target.z-f.z)*Math.cos(f.angle))<distance*.92))) {
    return {x:(target.x-f.x)/distance,z:(target.z-f.z)/distance};
  }
  const choices=landings.filter(l=>l.id!==f.lastCarry &&
    (pursue?l.spill:f.stamina>=16 || l===landings[2] || l===landings[3] || l===landings[0]));
  const lane=choices[Math.floor(sample(m,f,epoch,91)*choices.length)];
  return {act:lane.act,guard:landings.indexOf(lane)>=4};
}

export function fightCarry(m,f) {
  if(f.age%75!==27)return {};
  const chance=({rookie:.10,normal:.23,hard:.34}[m.options.difficulty]??.23);
  if(sample(m,f,m.tick,337)>=chance)return {};
  return {act:"grapple",guard:f.stamina>=16 && sample(m,f,m.tick,339)<.55};
}

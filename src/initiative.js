// src/initiative.js
import {pressure} from "./pressure.js";
import { longForm, regulation } from "./endurance.js";
// Sample tactical choices separately from the outcome RNG. A replay with the
// same inputs sees the same choices. No opponent input or future event is read.
export function sample(m, f, epoch, salt) {
  let n = m.options.seed ^ Math.imul(f.slot + 1, 0x85ebca6b) ^ Math.imul(epoch, 0x9e3779b1) ^ salt;
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

export function approach(m, f, rival) {
  const epoch = Math.floor(m.tick / 540);
  const reply=epoch===0 && f.slot===1 && m.options.reply;
  const lane = reply==="circle"?.9:reply==="angle"?.09:sample(m, f, epoch, 41);
  const pressure = reply==="press"?.89:reply==="circle"?.16:sample(m, f, epoch, 97);
  const commit = pressure + (rival.hp < 36 ? .15 : 0) - (f.stamina < 22 ? .28 : 0);
  return {
    lane: lane < .33 ? -.42 : lane > .66 ? .42 : 0,
    run: commit > .77 ? 1.8 : commit < .25 ? 5.3 : 3.1,
    tieUp: (pressure - .5) * .32 + (f.scout.guard - f.scout.grip) * .16,
  };
}

export function gripResponse(m, f, p, ring) {
  if (f.rear || f.hype >= 75 || f.stamina < 12) return;
  const roll = sample(m, f, f.throws + m.tick, 133);
  const side = sample(m, f, m.tick, 199) < .5 ? -1 : 1;
  if (m.version >= 10 && !f.gripSpent && !f.gripLink && p.hp>16 && roll>.49 && roll<.79)
    return {act:side<0 ? "punch" : "kick",guard:true};
  const low = .16 + Math.max(0, f.stats.technique - 72) * .011 + .11 * f.scout.strike;
  if (roll < low)
    return { act: "action", guard: true, x: roll < low * .5 ? side : 0 };
  if (ring && !f.outside && m.options.mode !== "royale" && roll > .84 && p.hp > 28)
    return { act: "grapple", run: true, x: side };
}

export function varyStrike(m, f, act) {
  // Mix in called shots, leaving neutral combos intact most of the time.
  if (!["kick","punch"].includes(act) || f.runTicks > 18 || f.rebound > 0) return;
  const roll = sample(m, f, m.tick, 237);
  if (m.version>=10 && roll>.74) {
    const lane = sample(m,f,m.tick,353);
    const shot = {act,x:lane<.5?-1:1,z:(lane % .5) < .25 ? -1 : 1};
    if (m.version>=11 && act==="kick" && roll>.87) shot.guard=true;
    return shot;
  }
  if (roll > .28 + .27 * f.scout.guard) return;
  const angle = Math.floor(sample(m, f, m.tick, 287) * 4);
  return { act, x: [1,0,-1,0][angle], z: [0,1,0,-1][angle], guard: roll < .13 };
}

export function followDown(m, f, p, venue, range) {
  const remaining = p.duration - p.age;
  const pin = !f.outside && m.options.format !== "brawl" && !m.pin &&
    (!longForm(m) || p.hp<29 || (p.hp<44 && p.falls>=4 && m.tick>=1740));
  if (pin && p.hp < 38 && range < 1.65) return { act: "action" };
  // One choice per knockdown. Re-rolling every few frames guarantees that
  // even a rare early cover will eventually happen.
  const choice = sample(m, f, m.tick - p.age, 321);
  const dx = (Math.sign(p.x) || 1) * (venue.x - .3) - f.x;
  const dz = (Math.sign(p.z) || 1) * (venue.z - .3) - f.z;
  const corner = Math.hypot(dx, dz);
  if (!regulation(m) && venue.ring && !f.outside && choice < .41 && f.hype < 75 && remaining > 42 + 16*corner &&
      Math.hypot(p.x - f.x - dx, p.z - f.z - dz) < 4.1) {
    if (corner < .29) return { act: "action", x: -Math.sign(f.x), z: -Math.sign(f.z) };
    return { x: dx / corner, z: dz / corner, run: true };
  }
  if (range > 1.53) return;
  if (pin && choice > .46 - (100-p.hp) * .004) return { act: "action" };
  if (remaining > 90 && f.hype < 70 && p.age < 28) return { act: "taunt" };
  // Let the landing settle. When the defender has committed to a roll,
  // follow the movement instead of erasing their get-up with an AI lift.
  if ((m.version<18 || (p.age>=24 && !p.wake)) &&
      remaining > 23 && f.stamina >= 18 && choice < .24 && !venue.ring && !f.outside &&
      (!longForm(m) || !m.events.some(e=>e.type==="hoist" && e.slot===f.slot && m.tick-e.t<650)))
    return { act: "prop" };
  // Move to the flank while the opponent recovers. Give them a chance to
  // roll out of range before the next exchange.
  const side = choice < .35 ? 1 : -1;
  return { x: Math.cos(p.angle)*side*.57, z: -Math.sin(p.angle)*side*.57 };
}

// Assess the same corner for the entire fall. Plan from the actual shoulder
// position, including the time needed to reach the post and climb it.
export function aerialRoute(m,f,p,v) {
  if (!v.ring || f.outside || p.outside || p.mode!=="down" || p.wake ||
      f.stamina<20 || p.hp<24 || f.launch) return;
  const start = m.tick-p.age;
  const risk = .23 + Math.max(0,f.stats.speed-70)*.014;
  if (sample(m,f,start,553)>risk) return;
  const tx = p.x-1.2*Math.sin(p.angle), tz = p.z-1.2*Math.cos(p.angle);
  const sx = Math.sign(tx+f.x)||1, sz = Math.sign(tz+f.z)||1;
  const x = sx*(v.x-.4), z = sz*(v.z-.4);
  const distance = Math.hypot(x-f.x,z-f.z);
  const flight = Math.hypot(x-tx,z-tz);
  if (flight<1.26 || flight>5.35 || p.duration-p.age < 59 + 13*distance ||
      f.stamina < 20+.78*distance) return;
  if (distance<.22) return {act:"action",x:-sx,z:-sz};
  return {x:(x-f.x)/distance,z:(z-f.z)/distance,run:distance>.6};
}

export function chooseDive(m,f,p) {
  if (f.age < 23) return {};
  const lying = p.mode==="down" && !p.wake && p.duration-p.age>37;
  const x = p.x-(lying?1.2*Math.sin(p.angle):0);
  const z = p.z-(lying?1.2*Math.cos(p.angle):0);
  if (Math.hypot(f.x-x,f.z-z)>5.65 || f.stamina<19 || f.age>=51) return {act:"action"};
  const choice = sample(m,f,m.tick-f.age,214);
  if (lying) return {act:f.stamina>=24 && choice>.45?"grapple":"punch"};
  return {act:f.stamina<22?"punch":f.stamina>=24 && choice<.4?"jump":"kick"};
}

// A CPU may commit one follow-up after a confirmed strike. It must use
// the same one-place buffer as a player and can still be interrupted.
export function linkAttack(m,f,p) {
  if (!f.confirmed || !f.combo || f.buffer || f.stamina<12 ||
      f.combo.until-m.tick!==92 || f.target!==p.slot || p.mode==="down") return;
  if(m.version>=28) {
    const run=pressure(m,f,p);
    if(!run || f.flight || !["stun","ready","taunt"].includes(p.mode))return;
    const brawl=m.options.format==="brawl";
    const distance=Math.hypot(p.x-f.x,p.z-f.z);
    if(distance>1.56)return;
    const skill={rookie:.31,normal:.54,hard:.69}[m.options.difficulty];
    const chance=skill+(brawl?.12:0)+(run.pressure===2?.1:0)-(f.stamina<20?.24:0);
    if(sample(m,f,run.n,832)>chance)return;
    const roll=sample(m,f,run.n,837);
    if(run.pressure===2 && distance<1.21 && roll<(brawl?.14:.24))return {act:"grapple"};
    // The next legal button is a choice, never a scheduled hit. Leave
    // room for guard, footwork, a parry, or an interrupt during recovery.
    const leg=run.zone==="leg";
    const kick=distance>1.23 || roll<(leg?.18:run.zone==="head"?.72:.48);
    return {act:kick?"kick":"punch"};
  }
  const chance = {rookie:.26,normal:.48,hard:.64}[m.options.difficulty];
  const roll = sample(m,f,m.tick,832);
  if (roll>chance) return;
  const pick = sample(m,f,m.tick,837);
  if(m.version>=13 && f.combo.code.length===1 && pick<.38)
    return {act:pick<.19?"punch":"kick",guard:true};
  if (f.combo.code.length>=2 && pick<(m.version>=13?.48:.23)) return {act:"grapple"};
  if (m.version>=10 && pick>.68) {
    const side = sample(m,f,m.tick,853)<.5 ? -1 : 1;
    return pick>.87 ? {act:"punch", z:-1} : {act:"kick",x:side,z:p.guard ? 1 : -1};
  }
  return {act:pick < .55?"punch":"kick"};
}

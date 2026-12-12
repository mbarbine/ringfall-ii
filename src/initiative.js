import { longForm } from "./endurance.js";
// src/initiative.js
// Sample tactical choices separately from the outcome RNG. A replay with the
// same inputs sees the same choices. No opponent input or future event is read.
function sample(m, f, epoch, salt) {
  let n = m.options.seed ^ Math.imul(f.slot + 1, 0x85ebca6b) ^ Math.imul(epoch, 0x9e3779b1) ^ salt;
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

export function approach(m, f, rival) {
  const epoch = Math.floor(m.tick / 540);
  const lane = sample(m, f, epoch, 41);
  const pressure = sample(m, f, epoch, 97);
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
  if (venue.ring && !f.outside && choice < .41 && f.hype < 75 && remaining > 42 + 16*corner &&
      Math.hypot(p.x - f.x - dx, p.z - f.z - dz) < 4.1) {
    if (corner < .29) return { act: "action", x: -Math.sign(f.x), z: -Math.sign(f.z) };
    return { x: dx / corner, z: dz / corner, run: true };
  }
  if (range > 1.53) return;
  if (pin && choice > .46 - (100-p.hp) * .004) return { act: "action" };
  if (remaining > 90 && f.hype < 70 && p.age < 28) return { act: "taunt" };
  if (remaining > 23 && f.stamina >= 18 && choice < .24 && !venue.ring && !f.outside &&
      (!longForm(m) || !m.events.some(e=>e.type==="hoist" && e.slot===f.slot && m.tick-e.t<650)))
    return { act: "prop" };
  // Move to the flank while the opponent recovers. Give them a chance to
  // roll out of range before the next exchange.
  const side = choice < .35 ? 1 : -1;
  return { x: Math.cos(p.angle)*side*.57, z: -Math.sin(p.angle)*side*.57 };
}

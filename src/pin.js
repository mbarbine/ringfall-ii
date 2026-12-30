// src/pin.js
import { fighters, venues } from "./league.js";

import { easeInOut } from "./rhythm.js";

// The downed player's coordinates mark the heels. Pick a shoulder line,
// allowing enough space for the attacker's trailing boot beside the ropes.
export function planPress(a, d, venue, rules = 7, admit = null) {
  const v = venues[venue];
  const h = fighters[d.id].physics.standingHeightM;
  const length = fighters[a.id].physics.standingHeightM * 0.72;
  const dx = Math.sin(d.angle), dz = Math.cos(d.angle);
  const chestX = d.x - dx * h * 0.68, chestZ = d.z - dz * h * 0.68;
  let best;
  for (const side of [-1, 1]) {
    const ux = side * dz, uz = -side * dx;
    const heelX = chestX - length * ux, heelZ = chestZ - length * uz;
    const shift = (start, head, heel, edge) => {
      const hi = Math.max(start, head, heel), lo = Math.min(start, head, heel);
      return Math.min(0, edge - hi) + Math.max(0, -edge - lo);
    };
    const sx = shift(d.x, d.x - h * dx, heelX, v.x - 0.24);
    const sz = shift(d.z, d.z - h * dz, heelZ, v.z - 0.24);
    const x = chestX + sx - ux * 0.66, z = chestZ + sz - uz * 0.66;
    const distance = Math.hypot(x - a.x, z - a.z);
    const turn = d.angle + side * Math.PI / 2 - a.angle;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
    const score = distance + Math.hypot(sx, sz) * 2 + 0.09 * Math.abs(angle);
    // Symmetric approaches differ by a few ulps across JS engines. On
    // a tie, keep the trailing foot farther from the side ropes.
    const tied = best && rules >= 7 && Math.abs(score - best.score) < 1e-8;
    if (!best || (tied ? a.x * ux > 1e-8 : score < best.score)) {
      const proposal = {
        score, side, x, z, angle, sx, sz,
        ax: a.x, az: a.z, facing: a.angle, dx: d.x, dz: d.z,
        duration: Math.round(29 + 9 * distance + 4 * Math.hypot(sx, sz)),
      };
      if(!admit||admit(proposal))best=proposal;
    }
  }
  return best;
}

export function enterPress(pin, a, d) {
  const path = pin.path;
  const t = ++pin.entry / path.duration;
  const approach = easeInOut(t / 0.84);
  const shift = easeInOut(t / 0.94);
  // Round the boots instead of striding across the grounded wrestler.
  const arc = 0.31 * Math.sin(Math.PI * approach);
  const across = path.facing + path.angle;
  const x = path.ax + (path.x - path.ax) * approach - Math.sin(across) * arc;
  const z = path.az + (path.z - path.az) * approach - Math.cos(across) * arc;
  const ds = Math.hypot(x - a.x, z - a.z);
  a.speed = ds * 60;
  a.distance += ds;
  a.x = x;
  a.z = z;
  a.angle = path.facing + path.angle * easeInOut(t / 0.86);
  d.x = path.dx + path.sx * shift;
  d.z = path.dz + path.sz * shift;
  return pin.entry >= path.duration;
}

// The game samples a button on the next tick. The match and its HUD
// use these thresholds, including the one-success-per-count rule.
export const kickWindow = { start:39, end:54, period:60 };
export const kicksRequired = defender => defender.hp > 35 ? 1 : 2;
export const enteringCover=pin=>!!pin?.path && pin.entry<pin.path.duration;
export function canKickOut(pin, version, age) {
  const {start,end,period} = kickWindow;
  const phase = age % period;
  return phase>=start && phase<end &&
    (version<3 || pin.lastBeat!==Math.floor(age/period));
}

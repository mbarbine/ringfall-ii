// src/scramble.js
import { venues } from "./league.js";
import { heldPiece } from "./environment.js";
import { easeInOut } from "./rhythm.js";

// Only a shared apron edge is reachable. A diagonal across a post is not.
export function canSnare(m, f, p) {
  const v = venues[m.options.venue];
  if (m.version < 8 || !v.ring || !f.outside || !p || p.outside ||
      f.mode !== "ready" || p.mode !== "ready" || m.pin || m.lock ||
      f.stamina < 10 || heldPiece(m, f.slot) || Math.hypot(f.x-p.x,f.z-p.z) > 1.23)
    return false;
  return ["x","z"].some(axis => {
    const tangent = axis === "x" ? "z" : "x";
    return Math.abs(f[axis]) >= v[axis] && Math.abs(f[tangent]) < v[tangent] - .2 &&
      Math.abs(f[tangent]-p[tangent]) < .72;
  });
}

// A press during the fall is remembered. The first impact always plays through.
// Shorten only the rest, never skip a frame of a recovery already in motion.
export function scramble(f, input) {
  if (!f.wake && input.act === "action") {
    const length = Math.max(1, Math.hypot(input.x,input.z));
    f.wake = { x:input.x/length, z:input.z/length, start:Math.max(f.age,24) };
    // The crawl stops immediately. Retain only the last supporting pose
    // so a manual rise can lift the palm smoothly on every camera.
    if(f.rules>=39 && f.crawl) {
      f.wake.plant={weight:f.crawl.weight,phase:f.crawl.phase};
    }
  }
  if (!f.wake || f.age < f.wake.start) return;
  const t = f.age - f.wake.start;
  if (!t) f.duration = Math.min(f.duration, f.age + 60);
  const delta = .64 * (easeInOut(t/34) - easeInOut((t-1)/34));
  f.x += f.wake.x * delta;
  f.z += f.wake.z * delta;
}

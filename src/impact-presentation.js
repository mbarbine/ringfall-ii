// Presentation-only response to authoritative match events. No audio clock,
// random state, replay schema or simulation mutation is involved.
import {cueOutcome} from "./phase-maturity.js";
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const slamTypes = new Set(["throw", "signature", "dive-hit", "corner-hit", "pad-crash"]);
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
const coord = (x, z) => Number.isFinite(x) && Number.isFinite(z);
const authorityTick = t => Number.isSafeInteger(t) && t >= 0;

export function selectImpactWash(events, tick, players) {
  // Only a finite recorded presentation clock can authorize a visual contact.
  if (!Number.isFinite(tick)) return null;
  let wash = null;
  // Valid native receipt clocks are nondecreasing; malformed slots retain
  // their physical positions. Seek to the displayed prefix before
  // applying the existing 64-event budget; live frames keep the fast path.
  let end = events.length;
  if (end === 0) return null;
  let clock = events[end - 1]?.t;
  // Exclude malformed suffix slots once, preserving physical interior holes.
  while (!authorityTick(clock)) {
    if (--end === 0) return null;
    clock = events[end - 1]?.t;
  }
  if (clock > tick) {
    let low = 0, high = end, eligibleEnd = 0;
    while (low < high) {
      const mid = low + Math.floor((high - low) / 2);
      let left = mid, right = mid, probe = mid;
      clock = events[mid]?.t;
      // Find the nearest valid witness on either side. The examined invalid
      // span is contiguous and can be excluded without shifting the physical
      // end of the eligible prefix used by the contact budget.
      while (!authorityTick(clock) && (left > low || right + 1 < high)) {
        if (left > low) {
          probe = --left;
          clock = events[probe]?.t;
          if (authorityTick(clock)) break;
        }
        if (right + 1 < high) {
          probe = ++right;
          clock = events[probe]?.t;
        }
      }
      if (!authorityTick(clock)) break;
      if (clock > tick) high = left;
      else {
        eligibleEnd = probe + 1;
        low = right + 1;
      }
    }
    end = eligibleEnd;
  }
  // Overlapping recent contacts must not add flashes or reset the decay.
  for (let i = end - 1; i >= Math.max(0, end - 64); i--) {
    const event = events[i];
    if (!authorityTick(event?.t)) continue;
    const age = tick - event.t;
    // Valid receipt clocks are nondecreasing, so every earlier valid
    // receipt is also expired once this boundary is reached.
    if (age >= 32) break;
    // Strength is capped at one; an equal upper bound cannot replace the newest winner.
    if (!Number.isFinite(age) || age < 0 ||
      (wash && Math.min(1, (age + 1) / 5) * (1 - age / 32) ** 2 <= wash.amount) ||
      event.pairRecovery || event.breakfall || (event.outcome != null && event.outcome !== "hit")) continue;
    // Chain finishes announce the lift, not contact. The resolved throw supplies the wash.
    if (event.type === "chain-slam") continue;
    const slam = slamTypes.has(event.type);
    const prop = event.type === "break" || event.type === "scenery-hit";
    // A non-landing envelope without a hit cannot reach the strike classifier.
    if (!slam && !prop && event.outcome !== "hit") continue;
    // Nested contact receipts can reject an otherwise heavy landing envelope.
    if (event.contact && (cueOutcome(event.contact) ||
      event.contact.outcome === "evaded" || event.contact.outcome === "dodge")) continue;
    const impulse = clamp(finite(event.slamPower, finite(event.impulse, finite(event.deck?.[2], .75))), 0, 1.75);
    const strike = event.outcome === "hit" && (impulse >= .85 || event.flight || event.flurry ||
      event.wire || event.mountFinish || event.riposte || event.pressure === 3);
    if (!slam && !prop && !strike) continue;
    const u = age / 32, rise = Math.min(1, (age + 1) / 5);
    const strength = clamp((slam || prop ? .2 : .1) + impulse * .46, .26, 1);
    const amount = strength * rise * (1 - u) ** 2;
    if (wash && amount <= wash.amount) continue;
    const receiver = players[event.defender ?? event.target];
    let x = event.surfaceImpact?.x ?? event.x, z = event.surfaceImpact?.z ?? event.z;
    if (!coord(x, z)) {
      if (coord(event.deck?.[0], event.deck?.[1])) [x, z] = event.deck;
      else { x = receiver?.x; z = receiver?.z; }
    }
    if (!coord(x, z)) continue;
    const height = slam || prop ? 1.15 : event.zone === "leg" ? 1.32 : receiver?.outside ? 1.68 : 2.12;
    wash = {x, z, height, amount, surface: slam || prop};
  }
  return wash;
}

// Camera recoil weight for a recorded landing, derived from the same event
// fields the slam-shock response already trusts (slamPower first, then the
// raw impulse). Presentation only: it scales how hard the ringside camera
// dips and recoils — never the match, the tape or any outcome.
export function landingWeight(event) {
  if (Number.isFinite(event?.surfaceImpact?.force)) return clamp(.35 + .65 * event.surfaceImpact.force, .45, 1.6);
  if (Number.isFinite(event?.slamPower)) return clamp(event.slamPower, .45, 1.6);
  if (Number.isFinite(event?.impulse)) return clamp(.35 + .65 * event.impulse, .45, 1.6);
  return 1;
}

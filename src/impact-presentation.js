// Presentation-only response to authoritative match events. No audio clock,
// random state, replay schema or simulation mutation is involved.
import {cueOutcome} from "./phase-maturity.js";
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const slamTypes = new Set(["throw", "signature", "dive-hit", "corner-hit", "pad-crash"]);
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
const coord = (x, z) => Number.isFinite(x) && Number.isFinite(z);
const authorityTick = t => Number.isSafeInteger(t) && t >= 0;
const seekProbeLimit = 16;

export function selectImpactWash(events, tick, players) {
  // Only a finite recorded presentation clock can authorize a visual contact.
  if (!Number.isFinite(tick)) return null;
  let wash = null;
  // Valid native receipt clocks are nondecreasing; malformed slots retain
  // their physical positions. Seek to the displayed prefix before
  // applying the existing 64-event budget; live frames keep the fast path.
  let end = events.length;
  if (end === 0) return null;
  let boundary = end, clock = events[boundary - 1]?.t;
  const tailLimit = Math.max(0, end - seekProbeLimit);
  // Sparse malformed tail receipts do not justify scanning the whole tape.
  while (boundary > tailLimit && !authorityTick(clock)) {
    boundary--;
    if (boundary > tailLimit) clock = events[boundary - 1]?.t;
  }
  // A completely invalid probe still leaves a searchable ordered prefix.
  // Recover its last valid clock once, without rescanning the excluded suffix.
  if (boundary === tailLimit) {
    while (boundary > 0) {
      clock = events[boundary - 1]?.t;
      if (authorityTick(clock)) break;
      boundary--;
    }
  }
  let seekFallback = false;
  end = boundary;
  if (boundary > 0 && clock > tick) {
    let low = 0, high = boundary;
    while (low < high) {
      const mid = low + Math.floor((high - low) / 2);
      const limit = Math.min(high, mid + seekProbeLimit);
      let probe = mid;
      clock = events[probe]?.t;
      while (!authorityTick(clock) && ++probe < limit) clock = events[probe]?.t;
      if (probe === limit) {
        // No valid receipt in the bounded window: retain the exact fallback.
        if (limit < high) { seekFallback = true; break; }
        high = mid;
      } else if (clock <= tick) low = probe + 1;
      else high = mid;
    }
    if (!seekFallback) end = low;
  }
  // An invalid boundary cannot establish an observed prefix. Find the last
  // eligible integer receipt before applying the unchanged presentation budget.
  if (seekFallback) {
    while (end > 0) {
      const clock = events[end - 1]?.t;
      if (authorityTick(clock) && clock <= tick) break;
      end--;
    }
  }
  // Overlapping recent contacts must not add flashes or reset the decay.
  for (let i = end - 1; i >= Math.max(0, end - 64); i--) {
    const event = events[i];
    if (!authorityTick(event?.t)) continue;
    const age = tick - event.t;
    if (age >= 32) continue;
    if (!Number.isFinite(age) || age < 0 || event.pairRecovery || event.breakfall || (event.outcome != null && event.outcome !== "hit")) continue;
    // Nested contact receipts can reject an otherwise heavy landing envelope.
    if (event.contact && (cueOutcome(event.contact) ||
      event.contact.outcome === "evaded" || event.contact.outcome === "dodge")) continue;
    // Chain finishes announce the lift, not contact. The resolved throw supplies the wash.
    if (event.type === "chain-slam") continue;
    const slam = slamTypes.has(event.type);
    const prop = event.type === "break" || event.type === "scenery-hit";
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

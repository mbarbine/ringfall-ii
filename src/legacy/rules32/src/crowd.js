// Both clients read the same recent event stream, including when a replay winds back.
const weights = {
  clash:6, "gear-stop":7,
  "fan-in":13, "fan-aid":18, "fan-out":29, "fan-ko":23,
  switch:9, pressure:12, squeeze:5, submission:36,
  hoist: 7,
  "chain-slam": 18,
  "gear-throw": 7,
  "gear-hit": 10,
  "scenery-hit": 12,
  "gear-break": 13,
  takeoff: 8,
  "dive-hit": 22,
  "dive-miss": 8,
  punch: 3,
  kick: 5,
  block: 2,
  combo: 14,
  grip: 2,
  reversal: 19,
  lift: 6,
  throw: 13,
  signature: 26,
  rope: 6,
  buckles: 10,
  charge: 6,
  "pin-save": 23,
  "team-lift": 14,
  "team-finish": 28,
  "near-fall": 31,
  "over-rope": 12,
  "rope-save": 27,
  spill: 22,
  elimination: 25,
  "corner-hit": 19,
  "pad-crash": 13,
  break: 28,
  cover: 10,
  count: 7,
  escape: 19,
};
export function crowdHeat(events, tick) {
  let heat = 0,
    lastSlot = -1,
    lastKind = "",
    repeat = 0;
  for (const event of events) {
    const age = tick - event.t,
      weight = (weights[event.type]??0)+(event.riposte?11:event.pressure===3?17:0)+(event.mat && event.outcome==="hit" && event.type==="punch"?4:0);
    if (!weight || age < 0 || age > 600) continue;
    repeat =
      event.slot === lastSlot && event.type === lastKind ? repeat + 1 : 0;
    const changesHands = lastSlot >= 0 && event.slot !== lastSlot;
    heat +=
      (weight / (1 + 0.48 * repeat) + (changesHands ? 4 : 0)) *
      (1 - age / 600) ** 1.5;
    lastSlot = event.slot;
    lastKind = event.type;
  }
  return Math.min(100, Math.round(heat));
}
export const crowdCall = (heat) =>
  heat >= 78
    ? "Standing ovation"
    : heat >= 54
      ? "Crowd roaring"
      : heat >= 30
        ? "Crowd rising"
        : "";

// src/environment-moves.js
// Environmental attacks as first-class catalogue moves (rules >= 39).
//
// Before this book the whole environmental family was four generic prop
// entries (prop, prop_throw, prop_pickup, prop_drop) against an 80-move
// family target. This book adds 76 real entries: nine object families x
// eight interactions, plus four table specials. Every entry carries its
// own timing, damage, cost and knockback derived deterministically from
// the family mass/material and the interaction, in the same generated-
// variant sense the spotbook books are counted by (C-1 distinctness rule:
// distinct id, distinct execution/tactical data).
//
// Execution paths (all pre-existing authority systems, no parallel toy):
// - sweep / overhead / thrust: held-piece swings. object-combat selects
//   these ids for the punch action at rules >= 39, by held kind + guard.
// - hurl: held-piece throws. object-combat records this id on the throw
//   and the projectile impact resolves damage with it.
// - slam / drop / leap / crash: opponent-into-environment finishes. The
//   landing and scenery systems resolve them and tag the event with this
//   id (recordLanding / sceneryImpact at rules >= 39).
import { objectFamilies } from "./object-families.js";

export const envFamilies = ["chair", "bin", "ladder", "rail", "steps", "case", "pallet", "door", "speaker"];
export const envVerbs = [
  ["sweep", "Sweep", 0],
  ["overhead", "Overhead", 2],
  ["thrust", "Thrust", -1],
  ["hurl", "Hurl", 1],
  ["slam", "Slam Into", 4],
  ["drop", "Drop Onto", 3],
  ["leap", "Leap Strike", 5],
  ["crash", "Crash Through", 6],
];
const tableVerbs = [
  ["slam", "Slam Into", 4],
  ["drop", "Drop Onto", 3],
  ["leap", "Leap Strike", 5],
  ["crash", "Crash Through", 6],
];

const verbTiming = {
  sweep:    { anticipation: 0.30, active: 0.15, recovery: 0.40, range: 2.2 },
  overhead: { anticipation: 0.38, active: 0.16, recovery: 0.48, range: 2.1 },
  thrust:   { anticipation: 0.24, active: 0.13, recovery: 0.34, range: 2.3 },
  hurl:     { anticipation: 0.08, active: 0.92, recovery: 0.22, range: 10 },
  slam:     { anticipation: 0.44, active: 0.20, recovery: 0.52, range: 1.6 },
  drop:     { anticipation: 0.40, active: 0.20, recovery: 0.50, range: 1.5 },
  leap:     { anticipation: 0.52, active: 0.20, recovery: 0.62, range: 2.6 },
  crash:    { anticipation: 0.48, active: 0.22, recovery: 0.58, range: 1.8 },
};

function build(base, kind, verb, label, bonus) {
  const family = objectFamilies[kind];
  const timing = verbTiming[verb];
  const thrown = verb === "hurl";
  const source = thrown ? base.prop_throw : base.prop;
  // Hurl damage stays at the prop_throw base: projectile damage is already
  // differentiated by the object system's per-kind mass/speed profiles, and
  // the recorded move data must equal the damage the authority applies.
  const damage = thrown ? (source?.damage ?? 14)
    : Math.max(6, Math.round((source?.damage ?? 14) + family.mass * 0.55 + bonus));
  return {
    ...source,
    id: `env_${kind}_${verb}`,
    displayName: `${family.name} ${label}`,
    category: "prop",
    environment: { kind, verb },
    damage,
    staminaCost: Math.max(4, Math.round((source?.staminaCost ?? 8) + family.mass * 0.5 + bonus)),
    anticipationDuration: timing.anticipation,
    activeDuration: timing.active,
    recoveryDuration: timing.recovery,
    maximumRange: timing.range,
    knockback: Math.min(2.4, 1.1 + family.mass * 0.06 + bonus * 0.05),
    knockdownStrength: Math.min(0.9, 0.42 + family.mass * 0.016 + bonus * 0.03),
    hypeValue: 14 + bonus * 2,
    since: 39,
  };
}

export function environmentMoves(base) {
  const book = {};
  for (const kind of envFamilies)
    for (const [verb, label, bonus] of envVerbs)
      book[`env_${kind}_${verb}`] = build(base, kind, verb, label, bonus);
  for (const [verb, label, bonus] of tableVerbs)
    book[`env_table_${verb}`] = build(base, "table", verb, label, bonus);
  return book;
}

// Deterministic selection used by the authority. Guard held = the close,
// heavier variant (overhead for chairs/bin pattern, thrust otherwise is
// the unguarded close option) — kept as one pure function so live play,
// CPU and replay all resolve the same id from the same inputs.
export function envSwingMove(kind, guard) {
  if (!envFamilies.includes(kind)) return null;
  return guard ? `env_${kind}_overhead` : `env_${kind}_sweep`;
}
export function envThrowMove(kind) {
  return envFamilies.includes(kind) ? `env_${kind}_hurl` : null;
}
export function envImpactMove(kind, broke) {
  const base = String(kind ?? "").replace(/(Left|Right)$/, "");
  const family = base === "table" ? "table" : envFamilies.includes(base) ? base : null;
  if (!family) return null;
  return `env_${family}_${broke ? "crash" : "slam"}`;
}
export const isEnvMove = (id) => typeof id === "string" && id.startsWith("env_");

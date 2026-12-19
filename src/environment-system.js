// src/environment-system.js
// Unified environmental interaction state for FRWF2 arenas (rules >= 39).
//
// The authority owns this state. Every piece of scenery and every portable
// object in a venue is a piece with a condition value and a lifecycle stage
// (intact -> damaged -> broken). Impacts move condition deterministically:
// the same tape of impacts always produces the same stages, the same debris
// and the same movement obstruction, on every device, in live play and in
// replay. Presentation reads this state; it never writes outcomes.
//
// Pieces are seeded from the existing set-piece layout (environment.js)
// plus the table and the venue fixtures (posts, apron edge, walls), so the
// system extends the real arena instead of inventing a parallel one.
import { equipment, setPieces } from "./environment.js";
import { venues } from "./league.js";

import { objectFamilies } from "./object-families.js";
export { objectFamilies };

// Set-piece kinds carry side suffixes (speakerLeft, lampRight); families don't.
export const familyKey = (kind) => String(kind ?? "").replace(/(Left|Right)$/, "");
export const familyFor = (kind) => objectFamilies[familyKey(kind)] ?? objectFamilies.chair;

// Venue hazard fixtures: the fixed pieces a fighter can be sent into.
// Ring venues get posts and an apron edge; open venues get walls. Every
// venue also gets a door where the layout has one (backstage always).
const venueFixtures = (venue) => {
  const v = venues[venue];
  if (!v) return [];
  const fixtures = [];
  if (v.ring) {
    for (const [i, sx] of [-1, 1].entries())
      for (const sz of [-1, 1])
        fixtures.push({ id: `post_${i}_${sz > 0 ? 1 : 0}`, kind: "post", x: sx * v.x, z: sz * v.z, fixture: true });
    fixtures.push({ id: "apron_north", kind: "apron", x: 0, z: v.z + 0.4, fixture: true });
    fixtures.push({ id: "apron_south", kind: "apron", x: 0, z: -v.z - 0.4, fixture: true });
  } else {
    fixtures.push({ id: "wall_north", kind: "wall", x: 0, z: -v.z - 0.6, fixture: true });
    fixtures.push({ id: "wall_south", kind: "wall", x: 0, z: v.z + 0.6, fixture: true });
    fixtures.push({ id: "door_east", kind: "door", x: v.x + 0.6, z: 0, fixture: true });
  }
  if (venue === "backstage") fixtures.push({ id: "door_west", kind: "door", x: -v.x - 0.6, z: 1.5, fixture: true });
  return fixtures;
};

export const stageFor = (condition) => condition > 60 ? "intact" : condition > 0 ? "damaged" : "broken";

// Wear from the connected world: a venue that ended its last show damaged
// starts the next one worn. Deterministic: the first `wear` pieces in
// layout order lose condition in a fixed pattern, never a random draw.
function applyWear(pieces, wear) {
  if (!Number.isFinite(wear) || wear <= 0) return pieces;
  let budget = Math.round(wear);
  return pieces.map((piece) => {
    if (budget <= 0 || piece.kind === "post" || piece.kind === "apron" || piece.kind === "wall") return piece;
    const loss = Math.min(budget, 45);
    budget -= loss;
    const condition = Math.max(1, piece.condition - loss);
    return { ...piece, condition, stage: stageFor(condition), wear: loss };
  });
}

// createEnvironmentState(venue, { wear }) -> the authoritative piece list
// for one match at one venue. `wear` is a connected-world condition debt
// (0..100) carried in from previous shows at this venue.
export function createEnvironmentState(venue, { wear = 0 } = {}) {
  const placed = setPieces(venue).map((piece) => {
    const family = familyFor(piece.kind);
    return {
      id: piece.kind, kind: piece.kind, x: piece.x, z: piece.z,
      outside: piece.outside, fixture: !!equipment[piece.kind]?.fixture,
      portable: !!family.portable, condition: 100, stage: "intact",
      debris: 0, hits: 0, brokenAtTick: null,
    };
  });
  const table = { id: "table", kind: "table", x: 0, z: 0, outside: !!venues[venue]?.ring,
    fixture: false, portable: false, condition: 100, stage: "intact", debris: 0, hits: 0, brokenAtTick: null };
  const fixtures = venueFixtures(venue).map((piece) => ({ ...piece, outside: true,
    portable: false, condition: 100, stage: "intact", debris: 0, hits: 0, brokenAtTick: null }));
  const pieces = applyWear([...placed, table, ...fixtures], wear);
  return { venue, pieces, events: [] };
}

export const pieceById = (state, id) => state.pieces.find((p) => p.id === id) ?? null;

// applyEnvironmentImpact(state, id, force, tick)
// force is the authoritative impulse (same scale as scenery impacts,
// ~0.4 glancing .. ~1.2 full). Returns an event record, or null when the
// piece is already broken (a broken piece cannot break twice; further
// impacts are debris shifts, not new breaks).
export function applyEnvironmentImpact(state, id, force, tick) {
  const piece = pieceById(state, id);
  if (!piece || piece.stage === "broken" || !Number.isFinite(force) || force <= 0) return null;
  const family = familyFor(piece.kind);
  // Condition loss scales with force and inversely with durability: a
  // full-force impact costs a chair ~20, a work light ~38, a ring post ~8.
  const loss = Math.max(1, Math.round((force * 680) / family.durability));
  const next = Math.max(0, piece.condition - loss);
  const stage = stageFor(next);
  const broke = stage === "broken" && piece.stage !== "broken";
  const updated = { ...piece, condition: next, stage, hits: piece.hits + 1,
    debris: broke ? family.debris : piece.debris, brokenAtTick: broke ? tick : piece.brokenAtTick };
  state.pieces = state.pieces.map((p) => p.id === id ? updated : p);
  const event = { type: broke ? "env-break" : "env-damage", piece: id, kind: piece.kind,
    tick, force, condition: next, stage, debris: updated.debris };
  state.events = [...state.events.slice(-63), event];
  return event;
}

// A damaged or broken piece obstructs its footprint: fighters and loose
// props must route around standing debris. Intact portable pieces do not
// obstruct (they can be picked up or stepped past); fixtures always do.
export function pieceObstructs(piece) {
  if (!piece) return false;
  if (piece.fixture) return true;
  return piece.stage !== "intact";
}

export function obstructedAt(state, x, z, radius = 0.3) {
  for (const piece of state.pieces) {
    if (!pieceObstructs(piece)) continue;
    const spec = equipment[piece.kind];
    const rx = (spec?.rx ?? 0.5) + radius, rz = (spec?.rz ?? 0.5) + radius;
    if (Math.abs(x - piece.x) <= rx && Math.abs(z - piece.z) <= rz) return piece;
  }
  return null;
}

// Damage summary for the connected world: how much of this venue the
// match destroyed, as one deterministic number (0..100 condition debt).
export function environmentDamageDebt(state) {
  if (!state.pieces.length) return 0;
  const total = state.pieces.reduce((sum, p) => sum + (100 - p.condition), 0);
  return Math.round(total / state.pieces.length);
}

export function brokenPieces(state) {
  return state.pieces.filter((p) => p.stage === "broken").map((p) => p.id);
}

export function serializeEnvironment(state) {
  return { v: 1, venue: state.venue, pieces: state.pieces.map((p) => ({
    id: p.id, kind: p.kind, x: p.x, z: p.z, condition: p.condition, hits: p.hits,
    brokenAtTick: p.brokenAtTick })) };
}

export function readEnvironment(record) {
  if (!record || typeof record !== "object" || !Object.hasOwn(venues, record.venue ?? "")) return null;
  const fresh = createEnvironmentState(record.venue);
  const byId = new Map(fresh.pieces.map((p) => [p.id, p]));
  for (const row of Array.isArray(record.pieces) ? record.pieces : []) {
    const base = byId.get(row?.id);
    if (!base || base.kind !== row.kind) continue;
    const condition = Number.isFinite(row.condition) ? Math.max(0, Math.min(100, Math.trunc(row.condition))) : 100;
    byId.set(row.id, { ...base, condition, stage: stageFor(condition),
      hits: Number.isFinite(row.hits) ? Math.max(0, Math.trunc(row.hits)) : 0,
      debris: condition <= 0 ? familyFor(base.kind).debris : base.debris,
      brokenAtTick: Number.isFinite(row.brokenAtTick) ? row.brokenAtTick : null });
  }
  return { venue: record.venue, pieces: [...byId.values()], events: [] };
}

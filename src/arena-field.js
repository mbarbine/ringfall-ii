// src/arena-field.js — the out-of-ring read: a hidden field laid over the
// walkable arena, a Bayesian hunch about every unprobed patch of ground, and
// the street knowledge a wrestler carries from visit to visit. There is no
// second mode here: outside the ring the fight runs on position and
// information, and a confrontation is the game's existing match machinery
// entered at the moment the uncertainty collapses. Presentation only — the
// field is never stepped by the simulation, and its private randomness never
// touches a match seed, a recording or a replay.
import { roster, fighters } from "./league.js";

// The walk's venue, and the spatial queries this layer reasons with, come
// from the walk state itself: callers pass arena-walk.js's own exports in
// as `space`, so the field is laid over exactly the regions the walker can
// reach — one spatial model, never a re-derived copy. Keeping the import
// dynamic-side also preserves the walk module's lazy chunk boundary.
export const ARENA_FIELD_VENUE = "dome";

// The hidden state's whole vocabulary. A handful of kinds is the design:
// the read stays legible because the ground can only be so many things.
export const FIELD_KINDS = {
  rival: "rival", // a wrestler lying in wait; a confrontation if met
  hazard: "hazard", // bad ground: loose gear, a slick patch, a stumble
  tip: "tip", // a local's mark; sharpens the read of the whole corner
  clear: "clear",
};
const FIELD_COUNTS = { rival: 3, hazard: 3, tip: 2 };
const DANGER_KINDS = new Set([FIELD_KINDS.rival, FIELD_KINDS.hazard]);

const CELL = 1.4; // metres per probe cell, near a body's footprint
const PROBE_EVERY = 24; // ticks between glances; the ground is read in beats
const PROBE_RADIUS_WALK = 1.75;
const PROBE_RADIUS_RUN = 1.15; // speed outruns perception: running reads less
const TRIGGER_RADIUS = 0.62; // closer than this to a hidden centre is contact
const ENGAGE_RADIUS = 1.2; // a revealed rival this close can be settled
const FLAG_RADIUS = 2.3;
const TIP_RADIUS = 3.4;
const READ_RADIUS = 4.2;
const MAX_CASCADE = 48; // one probe never opens more ground than this
const STUMBLE_TICKS = 26; // a blundered hazard costs about half a breath
const BEAT_TICKS = 210; // how long a moment owns the coach line

// The field's own randomness, kept apart from every match seed on purpose.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// The probe grid over the walkable floor: the same bounds and ring
// obstruction the walk state already reasons with, so later out-of-ring
// work inherits one spatial model instead of re-deriving its own.
export function createArenaGrid(space, venueId = ARENA_FIELD_VENUE) {
  const b = space.bounds(venueId);
  const cols = Math.max(1, Math.round((b.maxX - b.minX) / CELL));
  const rows = Math.max(1, Math.round((b.maxZ - b.minZ) / CELL));
  const cw = (b.maxX - b.minX) / cols,
    ch = (b.maxZ - b.minZ) / rows;
  const cells = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = b.minX + (c + 0.5) * cw,
        z = b.minZ + (r + 0.5) * ch;
      cells.push({
        index: cells.length,
        col: c,
        row: r,
        x,
        z,
        sector: `${Math.min(2, Math.floor((c / cols) * 3))},${Math.min(2, Math.floor((r / rows) * 3))}`,
        walkable: !space.obstructs(x, z, venueId),
      });
    }
  return { venue: venueId, bounds: b, cols, rows, cw, ch, cells };
}

export function gridNeighbours(grid, index, chebyshev = 1) {
  const cell = grid.cells[index];
  const out = [];
  for (const other of grid.cells) {
    if (other.index === index) continue;
    const d = Math.max(Math.abs(other.col - cell.col), Math.abs(other.row - cell.row));
    if (d <= chebyshev) out.push({ index: other.index, ring: d });
  }
  return out;
}

// Street knowledge: what a wrestler has learned about a venue's ground,
// kept per wrestler and per venue in the caller's store. Sectors remember
// rates, not positions — knowledge is a prior, and a prior can be stale.
export function emptyVenueKnowledge() {
  return {
    visits: 0,
    probes: 0,
    dangers: 0,
    fights: 0,
    wins: 0,
    losses: 0,
    sectors: {},
    pending: null,
  };
}

export function venueKnowledge(store, wrestler, venueId = ARENA_FIELD_VENUE) {
  const byVenue = (store[wrestler] ??= {});
  return (byVenue[venueId] ??= emptyVenueKnowledge());
}

// The prior odds that a patch of ground in this sector is dangerous, before
// this visit's evidence. A newcomer gets the flat base rate everywhere; a
// regular's sectors pull toward what those sectors have actually held,
// weighted by how much of them he has seen. Nothing here knows today's
// field — that is what makes the knowledge fallible.
export function priorLogOdds(grid, knowledge, cell) {
  const walkable = grid.cells.reduce((n, c) => n + (c.walkable ? 1 : 0), 0);
  const danger = FIELD_COUNTS.rival + FIELD_COUNTS.hazard;
  const base = danger / Math.max(1, walkable);
  const s = knowledge?.sectors?.[cell.sector];
  if (!s || !s.seen) return logit(base);
  const smoothed = (s.danger + 4 * base) / (s.seen + 4);
  const confidence = s.seen / (s.seen + 6);
  return logit(base) + confidence * (logit(smoothed) - logit(base));
}

// Lay a fresh hidden field over the grid. Trouble favours ringside and
// clusters a little, so that adjacency evidence genuinely informs the read;
// the entrance aisle is always safe, because a visit should begin with a
// choice, not an ambush.
export function generateArenaField({
  grid,
  space,
  knowledge = null,
  wrestler = null,
  rng = mulberry32(1),
  rivalPool = null,
} = {}) {
  const cells = grid.cells.map((c) => ({
    ...c,
    kind: FIELD_KINDS.clear,
    revealed: false,
    flagged: false,
    rival: null,
  }));
  const field = {
    grid,
    cells,
    logOdds: new Float64Array(cells.length),
    revealedCount: 0,
  };
  for (const cell of cells)
    field.logOdds[cell.index] = priorLogOdds(grid, knowledge, cell);
  const spawnSafe = (cell) => Math.hypot(cell.x + 7.6, cell.z) < 1.9;
  const candidates = cells.filter((c) => c.walkable && !spawnSafe(c));
  const weight = new Map(
    candidates.map((c) => [
      c.index,
      1.7 - Math.min(space.ringDistance(c.x, c.z, grid.venue), 3) / 3,
    ]),
  );
  const pick = () => {
    let total = 0;
    for (const c of candidates) if (c.kind === FIELD_KINDS.clear) total += weight.get(c.index);
    let roll = rng() * total;
    for (const c of candidates) {
      if (c.kind !== FIELD_KINDS.clear) continue;
      roll -= weight.get(c.index);
      if (roll <= 0) return c;
    }
    return candidates.find((c) => c.kind === FIELD_KINDS.clear) ?? null;
  };
  const cluster = (cell) => {
    for (const n of gridNeighbours(grid, cell.index, 2))
      if (weight.has(n.index)) weight.set(n.index, weight.get(n.index) * 1.8);
  };
  const pool = (rivalPool ?? roster.map((f) => f.id)).filter((id) => id !== wrestler);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  let rivalAt = 0;
  const place = (kind) => {
    const cell = pick();
    if (!cell) return;
    cell.kind = kind;
    if (kind === FIELD_KINDS.rival) {
      cell.rival = pool[rivalAt++] ?? null;
      if (!cell.rival) cell.kind = FIELD_KINDS.hazard;
      else cluster(cell);
    } else if (kind === FIELD_KINDS.hazard) cluster(cell);
  };
  for (let i = 0; i < FIELD_COUNTS.rival; i++) place(FIELD_KINDS.rival);
  for (let i = 0; i < FIELD_COUNTS.hazard; i++) place(FIELD_KINDS.hazard);
  for (let i = 0; i < FIELD_COUNTS.tip; i++) place(FIELD_KINDS.tip);
  return field;
}

// The current belief that an unrevealed cell is dangerous, as a probability.
// Revealed cells are no longer beliefs; they report their truth.
export function dangerBelief(field, index) {
  const cell = field.cells[index];
  if (cell.revealed) return DANGER_KINDS.has(cell.kind) ? 1 : 0;
  return sigmoid(field.logOdds[index]);
}

// One reveal's evidence, written into the beliefs around it. Danger found
// nearby makes the neighbourhood more suspect; clean ground argues the
// opposite. The weights assume the mild clustering generation uses, which
// is what makes the read information rather than decoration.
function applyEvidence(field, cell) {
  const deltas =
    cell.kind === FIELD_KINDS.rival
      ? [0.95, 0.45]
      : cell.kind === FIELD_KINDS.hazard
        ? [0.55, 0.25]
        : cell.kind === FIELD_KINDS.clear
          ? [-0.55, -0.22]
          : [0, 0];
  if (!deltas[0] && !deltas[1]) return;
  for (const n of gridNeighbours(field.grid, cell.index, 2)) {
    const target = field.cells[n.index];
    if (target.revealed) continue;
    field.logOdds[n.index] += deltas[n.ring - 1];
  }
}

function learnSector(knowledge, cell) {
  if (!knowledge) return;
  const s = (knowledge.sectors[cell.sector] ??= { seen: 0, danger: 0 });
  s.seen++;
  if (DANGER_KINDS.has(cell.kind)) s.danger++;
  knowledge.probes++;
  if (DANGER_KINDS.has(cell.kind)) knowledge.dangers++;
}

// Reveal a cell and everything the reveal honestly opens. Safe ground with
// no danger anywhere around it cascades, minesweeper-fashion, through the
// connected clean region and its border; a cascade never reveals danger
// itself, because danger is never adjacent to truly empty ground.
export function revealCell(field, index, knowledge = null) {
  const first = field.cells[index];
  if (!first || first.revealed) return { kind: first?.kind ?? null, opened: [] };
  const opened = [];
  const open = (cell) => {
    cell.revealed = true;
    cell.flagged = false;
    opened.push(cell.index);
    field.revealedCount++;
    learnSector(knowledge, cell);
  };
  open(first);
  applyEvidence(field, first);
  if (first.kind === FIELD_KINDS.tip) {
    // A local's mark: the whole corner's beliefs pull toward the truth.
    for (const cell of field.cells) {
      if (cell.revealed || !cell.walkable) continue;
      if (Math.hypot(cell.x - first.x, cell.z - first.z) > TIP_RADIUS) continue;
      field.logOdds[cell.index] += DANGER_KINDS.has(cell.kind) ? 1.6 : -1.6;
    }
  }
  if (first.kind === FIELD_KINDS.clear) {
    const dangerNear = (cell) =>
      gridNeighbours(field.grid, cell.index, 1).some((n) =>
        DANGER_KINDS.has(field.cells[n.index].kind),
      );
    const queue = [first];
    while (queue.length && opened.length < MAX_CASCADE) {
      const cell = queue.shift();
      if (dangerNear(cell)) continue;
      for (const n of gridNeighbours(field.grid, cell.index, 1)) {
        const target = field.cells[n.index];
        // The flood opens clean ground only. A tip is found by probing,
        // not swept up by it, and a flagged patch is the player's mark —
        // the ground does not argue with it by opening underneath it.
        if (target.revealed || !target.walkable || target.flagged) continue;
        if (target.kind !== FIELD_KINDS.clear) continue;
        open(target);
        applyEvidence(field, target);
        if (!dangerNear(target)) queue.push(target);
        if (opened.length >= MAX_CASCADE) break;
      }
    }
  }
  return { kind: first.kind, opened };
}

// Flags belong to the player alone: nothing in generation, evidence or
// cascades ever sets one. Guard marks the patch you least trust within
// reach, or lifts your mark if it is the closest thing to hand.
export function toggleFlag(field, x, z, radius = FLAG_RADIUS) {
  const near = field.cells
    .filter((c) => c.walkable && !c.revealed && Math.hypot(c.x - x, c.z - z) <= radius)
    .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  if (!near.length) return null;
  const flagged = near.find((c) => c.flagged);
  if (flagged) {
    flagged.flagged = false;
    return { index: flagged.index, flagged: false };
  }
  const suspect = [...near].sort(
    (a, b) => dangerBelief(field, b.index) - dangerBelief(field, a.index),
  )[0];
  suspect.flagged = true;
  return { index: suspect.index, flagged: true };
}

// Plain place-words for a patch of the arena, so the read can point.
export function placeName(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax > 6.2 && az > 4.6) return `the ${z > 0 ? "south" : "north"}${x > 0 ? "east" : "west"} corner`;
  if (x < -6.2) return "the west aisle";
  if (ax >= az) return x > 0 ? "the east apron" : "the west apron";
  return z > 0 ? "the south apron" : "the north apron";
}

function shortName(id) {
  const name = fighters[id]?.name ?? id;
  return name.replace(/[“"][^”"]*[”"]/, "").replace(/\s+/g, " ").trim();
}

// The wrestler's read of the ground around a position, in his own terms:
// a hunch that firms up or sours, never a number. Returns the line and the
// threat it rests on, so callers and tests can see the belief, not just
// the prose.
export function arenaRead(field, x, z) {
  let best = null,
    nearRevealed = 0;
  for (const cell of field.cells) {
    if (!cell.walkable) continue;
    const d = Math.hypot(cell.x - x, cell.z - z);
    if (cell.revealed) {
      if (d <= 3) nearRevealed++;
      continue;
    }
    if (d > READ_RADIUS) continue;
    const p = dangerBelief(field, cell.index);
    if (!best || p > best.p) best = { index: cell.index, p, cell };
  }
  if (best && best.p >= 0.62)
    return {
      line: `You would bet on trouble by ${placeName(best.cell.x, best.cell.z)}. Your gut is rarely this loud.`,
      threat: best,
    };
  if (best && best.p >= 0.48)
    return { line: `Something feels wrong by ${placeName(best.cell.x, best.cell.z)}.`, threat: best };
  if (best && best.p >= 0.36)
    return {
      line: `A prickle by ${placeName(best.cell.x, best.cell.z)} — worth a careful look.`,
      threat: best,
    };
  if (nearRevealed >= 3) return { line: "The ground around you reads clean.", threat: null };
  return { line: "The arena floor is quiet. Walk it, and read it as you go.", threat: null };
}

// Wrap a walk visit in the field: probing as you move, a read on the coach
// line, flags on Guard, and a confrontation handed back as an intent when
// the ground's uncertainty collapses into a person.
export function createArenaFieldSession(visit, options = {}) {
  const {
    wrestler,
    venue = ARENA_FIELD_VENUE,
    space,
    store = {},
    save = () => {},
    rng = mulberry32((Math.random() * 0x7fffffff) >>> 0),
    rivalPool = null,
  } = options;
  const knowledge = venueKnowledge(store, wrestler, venue);
  // A pending confrontation from an earlier visit means its moment passed
  // unresolved; the new visit supersedes it rather than settling a stale debt.
  knowledge.pending = null;
  knowledge.visits++;
  save(store);
  const grid = createArenaGrid(space, venue);
  const field = generateArenaField({ grid, space, knowledge, wrestler, rng, rivalPool });
  const f = visit.m.players[0];
  let tick = 0,
    lastProbe = -PROBE_EVERY,
    stumble = 0,
    prevGuard = false,
    beat = null;
  const say = (text) => {
    beat = { text, until: tick + BEAT_TICKS };
  };
  if (knowledge.visits <= 1) say("New ground. Out here your read starts as a guess. Guard marks the ground you do not trust.");
  else if (knowledge.visits >= 3)
    say("You know this floor — but floors change. Check what you think you know.");
  const cellNear = (x, z, radius, pred) => {
    let best = null;
    for (const cell of field.cells) {
      if (!cell.walkable || !pred(cell)) continue;
      const d = Math.hypot(cell.x - x, cell.z - z);
      if (d <= radius && (!best || d < best.d)) best = { cell, d };
    }
    return best?.cell ?? null;
  };
  const confront = (cell, surprise) => {
    knowledge.pending = { rival: cell.rival, venue, surprise, at: Date.now() };
    knowledge.fights++;
    save(store);
    session.ambush = { rival: cell.rival, surprise, index: cell.index };
    return "arena:ambush";
  };
  const session = {
    m: visit.m,
    field,
    knowledge,
    ambush: null,
    near: null,
    get direction() {
      if (session.near) {
        const cell = field.cells[session.near.index];
        return `${shortName(cell.rival)} is right there by ${placeName(cell.x, cell.z)} · Action: settle it · or walk away and let him wait`;
      }
      if (space.ringDistance(f.x, f.z, venue) < 1.15) return visit.direction;
      if (beat && tick < beat.until) return beat.text;
      return arenaRead(field, f.x, f.z).line;
    },
    move(c) {
      tick++;
      if (c.guard && !prevGuard) {
        const mark = toggleFlag(field, f.x, f.z);
        if (mark)
          say(
            mark.flagged
              ? `Marked — you will give that patch by ${placeName(field.cells[mark.index].x, field.cells[mark.index].z)} a wide berth.`
              : "Mark lifted. Your call.",
          );
      }
      prevGuard = !!c.guard;
      if (stumble > 0) {
        stumble--;
        return null;
      }
      // A revealed rival within reach is a choice, and the choice is made
      // before the step: Action settles it instead of walking past.
      const engage = cellNear(f.x, f.z, ENGAGE_RADIUS, (cell) => cell.revealed && cell.kind === FIELD_KINDS.rival);
      session.near = engage ? { id: engage.rival, index: engage.index } : null;
      if (engage && c.act === "action") return confront(engage, false);
      const intent = visit.move(c);
      // Contact is checked before the next glance lands: blundering in is
      // what probing exists to prevent, and speed is what defeats it.
      const steppedRival = cellNear(f.x, f.z, TRIGGER_RADIUS, (cell) => !cell.revealed && cell.kind === FIELD_KINDS.rival);
      if (steppedRival) {
        revealCell(field, steppedRival.index, knowledge);
        save(store);
        say(`No warning at all — ${shortName(steppedRival.rival)} was waiting by ${placeName(steppedRival.x, steppedRival.z)}.`);
        return confront(steppedRival, true);
      }
      const steppedHazard = cellNear(f.x, f.z, TRIGGER_RADIUS, (cell) => !cell.revealed && cell.kind === FIELD_KINDS.hazard);
      if (steppedHazard) {
        revealCell(field, steppedHazard.index, knowledge);
        save(store);
        stumble = STUMBLE_TICKS;
        say("Loose gear underfoot — your footing goes for a breath. That patch is known now.");
        return null;
      }
      if (tick - lastProbe >= PROBE_EVERY) {
        lastProbe = tick;
        const radius = c.run ? PROBE_RADIUS_RUN : PROBE_RADIUS_WALK;
        // A flagged patch is one you have already decided about; the
        // glance spends itself on ground you have not judged yet.
        const target = cellNear(f.x, f.z, radius, (cell) => !cell.revealed && !cell.flagged);
        if (target) {
          const { kind } = revealCell(field, target.index, knowledge);
          save(store);
          if (kind === FIELD_KINDS.rival)
            say(`Movement by ${placeName(target.x, target.z)} — that is ${shortName(target.rival)}, lying in wait.`);
          else if (kind === FIELD_KINDS.hazard)
            say(`Bad ground by ${placeName(target.x, target.z)}: loose gear and a slick patch. Known now, avoidable now.`);
          else if (kind === FIELD_KINDS.tip)
            say("A chalk mark, left by somebody who knows this floor. The whole corner reads clearer now.");
        }
      }
      return intent;
    },
    close() {
      save(store);
      visit.close();
    },
  };
  return session;
}

// Settle a finished local match against a pending confrontation: the
// outcome becomes street knowledge. Anything that is not the pending pair's
// own singles match leaves the record exactly as it was.
export function settleArenaFieldResult(storage, m) {
  if (!m?.result || m.options?.mode !== "singles") return false;
  const [walker, rival] = m.options.ids ?? [];
  if (!walker || !rival) return false;
  const store = storage.get("arena-knowledge", {});
  const knowledge = store?.[walker]?.[m.options.venue];
  const pending = knowledge?.pending;
  if (!pending || pending.rival !== rival) return false;
  if (m.result.winner === 0) knowledge.wins++;
  else if (m.result.winner === 1) knowledge.losses++;
  knowledge.pending = null;
  storage.set("arena-knowledge", store);
  return true;
}

// tests/arena-field.test.js — the out-of-ring read: hidden field, Bayesian
// beliefs, street knowledge, flags, cascades and the confrontation hand-off.
import test from "node:test";
import assert from "node:assert/strict";
import {
  FIELD_KINDS,
  mulberry32,
  createArenaGrid,
  generateArenaField,
  dangerBelief,
  revealCell,
  toggleFlag,
  arenaRead,
  emptyVenueKnowledge,
  venueKnowledge,
  createArenaFieldSession,
  settleArenaFieldResult,
} from "../src/arena-field.js";
import {
  openArenaWalk,
  arenaWalkBounds,
  arenaWalkRingDistance,
  obstructsArenaWalk,
} from "../src/arena-walk.js";

// The field reasons over the walk state's own spatial queries, passed in
// exactly as production passes them.
const space = {
  bounds: arenaWalkBounds,
  ringDistance: arenaWalkRingDistance,
  obstructs: obstructsArenaWalk,
};

const fieldWith = (seed, knowledge = null, wrestler = "dale") =>
  generateArenaField({
    grid: createArenaGrid(space, "dome"),
    space,
    knowledge,
    wrestler,
    rng: mulberry32(seed),
  });

test("Field generation lays a modest hidden state over the walkable floor only", () => {
  const field = fieldWith(7);
  const walkable = field.cells.filter((c) => c.walkable);
  const kinds = (k) => field.cells.filter((c) => c.kind === k);
  assert.equal(kinds(FIELD_KINDS.rival).length, 3);
  assert.equal(kinds(FIELD_KINDS.hazard).length, 3);
  assert.equal(kinds(FIELD_KINDS.tip).length, 2);
  for (const special of field.cells.filter((c) => c.kind !== FIELD_KINDS.clear)) {
    assert.ok(special.walkable, "specials never hide inside the ring or off the floor");
    assert.ok(special.index >= 0);
  }
  for (const rival of kinds(FIELD_KINDS.rival)) assert.ok(rival.rival && rival.rival !== "dale");
  // The entrance aisle always starts safe: a visit opens with a choice.
  for (const cell of walkable)
    if (Math.hypot(cell.x + 7.6, cell.z) < 1.9) assert.equal(cell.kind, FIELD_KINDS.clear);
  // Same seed, same field: generation is the layer's own determinism.
  const again = fieldWith(7);
  assert.deepEqual(
    again.cells.map((c) => c.kind),
    field.cells.map((c) => c.kind),
  );
});

test("Evidence sharpens the read: danger found nearby raises the belief, clean ground lowers it", () => {
  const field = fieldWith(11);
  const rival = field.cells.find((c) => c.kind === FIELD_KINDS.rival);
  const neighbour = field.cells.find(
    (c) => c.walkable && !c.revealed && c.index !== rival.index &&
      Math.max(Math.abs(c.col - rival.col), Math.abs(c.row - rival.row)) === 1,
  );
  const before = dangerBelief(field, neighbour.index);
  revealCell(field, rival.index);
  const afterDanger = dangerBelief(field, neighbour.index);
  assert.ok(afterDanger > before, `belief rose ${before} -> ${afterDanger}`);

  const field2 = fieldWith(11);
  const clear = field2.cells.find(
    (c) => c.walkable && c.kind === FIELD_KINDS.clear &&
      field2.cells.every((o) => o.kind === FIELD_KINDS.clear ||
        Math.max(Math.abs(o.col - c.col), Math.abs(o.row - c.row)) > 1),
  );
  const neighbour2 = field2.cells.find(
    (c) => c.walkable && c.index !== clear.index &&
      Math.max(Math.abs(c.col - clear.col), Math.abs(c.row - clear.row)) === 1,
  );
  const before2 = dangerBelief(field2, neighbour2.index);
  revealCell(field2, clear.index);
  assert.ok(dangerBelief(field2, neighbour2.index) < before2, "clean evidence argues the neighbourhood down");
});

test("Street knowledge is the prior: a local starts sharp, a newcomer flat, and stale knowledge misleads", () => {
  const grid = createArenaGrid(space, "dome");
  const newcomer = emptyVenueKnowledge();
  const flat = generateArenaField({ grid, space, knowledge: newcomer, wrestler: "dale", rng: mulberry32(3) });
  const priors = new Set(flat.cells.filter((c) => c.walkable).map((c) => dangerBelief(flat, c.index).toFixed(6)));
  assert.equal(priors.size, 1, "no history, one flat prior everywhere");

  // A regular whose sectors have all been trouble carries hot priors.
  const local = emptyVenueKnowledge();
  for (const cell of grid.cells)
    if (cell.walkable) local.sectors[cell.sector] = { seen: 40, danger: 30 };
  const sharp = generateArenaField({ grid, space, knowledge: local, wrestler: "dale", rng: mulberry32(3) });
  const hot = dangerBelief(sharp, sharp.cells.find((c) => c.walkable).index);
  assert.ok(hot > [...priors][0] * 2, `local prior ${hot} far above the flat base`);
});

test("Contradicting evidence corrects a stale prior", () => {
  const grid = createArenaGrid(space, "dome");
  // Knowledge insists one sector is dangerous; this field keeps it clean.
  let field = null;
  for (let seed = 1; seed < 60 && !field; seed++) {
    const candidate = fieldWith(seed);
    const sectorOf = candidate.cells.find((c) => c.walkable).sector;
    const cells = candidate.cells.filter((c) => c.sector === sectorOf);
    if (cells.every((c) => c.kind === FIELD_KINDS.clear)) field = candidate;
  }
  assert.ok(field, "found a field with a fully clean sector");
  const sector = field.cells.find((c) => c.walkable).sector;
  const knowledge = emptyVenueKnowledge();
  knowledge.sectors[sector] = { seen: 60, danger: 55 };
  const stale = generateArenaField({ grid, space, knowledge, wrestler: "dale", rng: mulberry32(99) });
  // Rebuild beliefs on the same layout as `field` but with the stale prior:
  // copy the layout, keep stale's priors.
  for (const c of stale.cells) c.kind = field.cells[c.index].kind;
  const target = stale.cells.find((c) => c.walkable && c.sector === sector && !c.revealed);
  const start = dangerBelief(stale, target.index);
  assert.ok(start > 0.5, `stale prior starts confident: ${start}`);
  // Probe the sector's clean ground around the target.
  for (const c of stale.cells.filter((c) => c.sector === sector && c.index !== target.index))
    if (!c.revealed) revealCell(stale, c.index);
  const corrected = dangerBelief(stale, target.index);
  assert.ok(corrected < start - 0.25, `evidence dragged the read down: ${start} -> ${corrected}`);
});

test("Flags are the player's alone: generation, evidence and cascades never set one", () => {
  const field = fieldWith(5);
  assert.ok(field.cells.every((c) => !c.flagged));
  for (const cell of field.cells.filter((c) => c.walkable).slice(0, 12)) revealCell(field, cell.index);
  assert.ok(field.cells.every((c) => !c.flagged), "reveals and cascades left every flag unset");
  const f = field.cells.find((c) => c.walkable && !c.revealed);
  const on = toggleFlag(field, f.x, f.z, 0.5);
  assert.equal(on.flagged, true);
  assert.equal(field.cells[on.index].flagged, true);
  const off = toggleFlag(field, f.x, f.z, 0.5);
  assert.equal(off.flagged, false);
  assert.equal(field.cells[off.index].flagged, false);
});

test("Cascade opens connected clean ground, stays bounded, and never reveals danger", () => {
  let openedTotal = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const field = fieldWith(seed);
    for (const cell of field.cells.filter((c) => c.walkable && c.kind === FIELD_KINDS.clear)) {
      const { opened } = revealCell(field, cell.index);
      assert.ok(opened.length <= 48, "one reveal never opens more than the cascade bound");
      for (const i of opened) {
        const c = field.cells[i];
        assert.equal(c.kind, FIELD_KINDS.clear, "a cascade only ever opens clean ground");
      }
      openedTotal += opened.length;
    }
    for (const danger of field.cells.filter((c) => c.kind === FIELD_KINDS.rival || c.kind === FIELD_KINDS.hazard))
      assert.equal(danger.revealed, false, "danger is only ever revealed by a probe or a blunder");
  }
  assert.ok(openedTotal > 0);
});

test("The read speaks in hunches, not numbers", () => {
  const field = fieldWith(9);
  const read = arenaRead(field, -7.6, 0);
  assert.match(read.line, /quiet|trouble|wrong|prickle|clean/i);
  assert.ok(!/\d/.test(read.line), "no digits leak into the diegetic line");
});

// --- Session: probing, blundering, settling, settling up -----------------

async function fieldSession(seed = 4, wrestler = "dale") {
  const calls = [];
  const arena = { setCard: async (ids, venue, designs) => calls.push({ ids, venue, designs }) };
  const visit = await openArenaWalk(arena, wrestler, null);
  const store = {};
  let saved = null;
  const session = createArenaFieldSession(visit, {
    wrestler,
    space,
    store,
    save: (s) => {
      saved = JSON.parse(JSON.stringify(s));
    },
    rng: mulberry32(seed),
  });
  return { session, visit, f: visit.m.players[0], store, saved: () => saved };
}

test("Walking probes the ground: cells underfoot open as the visit goes on", async () => {
  const { session, f } = await fieldSession();
  f.x = 7.6; f.z = 5.5; // far corner, away from spawn
  for (let i = 0; i < 30; i++) session.move({ x: 0, z: 0 });
  assert.ok(session.field.revealedCount > 0, "standing and looking still reads the ground at your feet");
  assert.equal(session.knowledge.visits, 1);
  assert.ok(session.knowledge.probes >= session.field.revealedCount - 48);
  session.close();
});

test("Blundering onto a hidden rival starts a confrontation through the ambush intent", async () => {
  const { session, f, store } = await fieldSession();
  const rival = session.field.cells.find((c) => c.kind === FIELD_KINDS.rival);
  f.x = rival.x; f.z = rival.z;
  const intent = session.move({ x: 0, z: 0 });
  assert.equal(intent, "arena:ambush");
  assert.equal(session.ambush.rival, rival.rival);
  assert.equal(session.ambush.surprise, true);
  assert.equal(session.field.cells[rival.index].revealed, true);
  const knowledge = venueKnowledge(store, "dale", "dome");
  assert.equal(knowledge.pending.rival, rival.rival);
  assert.equal(knowledge.fights, 1);
  session.close();
});

test("A revealed rival is a choice: Action settles it, walking away does not", async () => {
  const { session, f } = await fieldSession();
  const rival = session.field.cells.find((c) => c.kind === FIELD_KINDS.rival);
  revealCell(session.field, rival.index, session.knowledge);
  f.x = rival.x + 0.8; f.z = rival.z;
  assert.equal(session.move({ x: 0, z: 0 }), null, "standing near is not a fight");
  assert.match(session.direction, /settle it/);
  const intent = session.move({ x: 0, z: 0, act: "action" });
  assert.equal(intent, "arena:ambush");
  assert.equal(session.ambush.surprise, false);
  session.close();
});

test("Guard marks the ground you least trust, and lifts the mark again", async () => {
  const { session, f } = await fieldSession();
  session.move({ x: 0, z: 0, guard: true });
  const flagged = session.field.cells.filter((c) => c.flagged);
  assert.equal(flagged.length, 1);
  assert.ok(Math.hypot(flagged[0].x - f.x, flagged[0].z - f.z) <= 2.3);
  session.move({ x: 0, z: 0, guard: false });
  session.move({ x: 0, z: 0, guard: true });
  assert.equal(session.field.cells.filter((c) => c.flagged).length, 0);
  session.close();
});

test("The confrontation's result becomes street knowledge, and only for its own match", async () => {
  const { session, f, store } = await fieldSession();
  const rival = session.field.cells.find((c) => c.kind === FIELD_KINDS.rival);
  f.x = rival.x; f.z = rival.z;
  session.move({ x: 0, z: 0 });
  session.close();
  const backing = { "arena-knowledge": store };
  const storage = {
    get: (k, fallback) => backing[k] ?? fallback,
    set: (k, v) => {
      backing[k] = v;
    },
  };
  // Somebody else's match does not settle this debt.
  assert.equal(
    settleArenaFieldResult(storage, {
      options: { mode: "singles", venue: "dome", ids: ["dale", "chad"] },
      result: { winner: 0 },
    }),
    false,
  );
  assert.ok(venueKnowledge(store, "dale", "dome").pending, "pending survives an unrelated result");
  assert.equal(
    settleArenaFieldResult(storage, {
      options: { mode: "singles", venue: "dome", ids: ["dale", rival.rival] },
      result: { winner: 0 },
    }),
    true,
  );
  const knowledge = venueKnowledge(store, "dale", "dome");
  assert.equal(knowledge.wins, 1);
  assert.equal(knowledge.pending, null);
});

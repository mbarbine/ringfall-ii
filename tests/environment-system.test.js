// tests/environment-system.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {
  createEnvironmentState, applyEnvironmentImpact, pieceById, pieceObstructs,
  obstructedAt, environmentDamageDebt, brokenPieces, serializeEnvironment, readEnvironment,
} from "../src/environment-system.js";

test("every venue seeds a full piece set with fixtures", () => {
  for (const venue of ["dome", "turkey_dome", "yard", "backstage", "underground"]) {
    const state = createEnvironmentState(venue);
    assert.ok(state.pieces.length >= 10, venue);
    assert.ok(pieceById(state, "chair"), venue);
    assert.ok(pieceById(state, "table"), venue);
    assert.ok(state.pieces.every((p) => p.stage === "intact" && p.condition === 100), venue);
  }
  const ring = createEnvironmentState("dome");
  assert.equal(ring.pieces.filter((p) => p.kind === "post").length, 4);
  assert.equal(ring.pieces.filter((p) => p.kind === "apron").length, 2);
  const open = createEnvironmentState("yard");
  assert.ok(open.pieces.some((p) => p.kind === "wall"));
  assert.ok(open.pieces.some((p) => p.kind === "door"));
});

test("impacts degrade deterministically: intact -> damaged -> broken, debris on break", () => {
  const a = createEnvironmentState("yard");
  const b = createEnvironmentState("yard");
  let event = null;
  for (let tick = 0; tick < 40 && pieceById(a, "lampLeft")?.stage !== "broken"; tick++) {
    event = applyEnvironmentImpact(a, "lampLeft", 1.18, tick);
    applyEnvironmentImpact(b, "lampLeft", 1.18, tick);
  }
  assert.equal(pieceById(a, "lampLeft").stage, "broken");
  assert.deepEqual(serializeEnvironment(a), serializeEnvironment(b));
  assert.equal(event.type, "env-break");
  assert.ok(pieceById(a, "lampLeft").debris > 0);
  assert.ok(brokenPieces(a).includes("lampLeft"));
  // A broken piece cannot break twice.
  assert.equal(applyEnvironmentImpact(a, "lampLeft", 1.18, 99), null);
});

test("tough fixtures outlast light ones under identical force", () => {
  const state = createEnvironmentState("dome");
  applyEnvironmentImpact(state, "post_0_0", 1.18, 1);
  applyEnvironmentImpact(state, "lampLeft", 1.18, 1);
  assert.ok(pieceById(state, "lampLeft").condition < pieceById(state, "post_0_0").condition);
  assert.equal(pieceById(state, "post_0_0").stage, "intact");
});

test("damaged and broken pieces obstruct; intact portable pieces do not", () => {
  const state = createEnvironmentState("yard");
  const chair = pieceById(state, "chair");
  assert.equal(pieceObstructs(chair), false);
  assert.equal(obstructedAt(state, chair.x, chair.z), null);
  applyEnvironmentImpact(state, "chair", 1.1, 1);
  applyEnvironmentImpact(state, "chair", 1.1, 2);
  assert.equal(pieceById(state, "chair").stage, "damaged");
  assert.equal(pieceObstructs(pieceById(state, "chair")), true);
  assert.equal(obstructedAt(state, chair.x, chair.z)?.id, "chair");
});

test("wear pre-damages a venue deterministically and never breaks a fixture", () => {
  const worn = createEnvironmentState("dome", { wear: 80 });
  assert.ok(worn.pieces.some((p) => p.condition < 100));
  assert.ok(worn.pieces.filter((p) => p.fixture).every((p) => p.condition === 100));
  assert.deepEqual(serializeEnvironment(worn), serializeEnvironment(createEnvironmentState("dome", { wear: 80 })));
  assert.equal(environmentDamageDebt(createEnvironmentState("dome")), 0);
  assert.ok(environmentDamageDebt(worn) > 0);
});

test("serialize/read round-trips and sanitises foreign records", () => {
  const state = createEnvironmentState("backstage");
  applyEnvironmentImpact(state, "bin", 1.18, 3);
  applyEnvironmentImpact(state, "bin", 1.18, 4);
  const back = readEnvironment(serializeEnvironment(state));
  assert.equal(pieceById(back, "bin").condition, pieceById(state, "bin").condition);
  assert.equal(readEnvironment({ venue: "nowhere", pieces: [] }), null);
  assert.equal(readEnvironment(null), null);
});

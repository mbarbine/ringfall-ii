// tests/environment-moves.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { moves, moveAt } from "../src/league.js";
import { envFamilies, envVerbs, envSwingMove, envThrowMove, envImpactMove, isEnvMove } from "../src/environment-moves.js";
import { createMatch } from "../src/simulation.js";
import { heldPiece, updatePiece } from "../src/environment.js";
import { objectAction, objectTick } from "../src/object-combat.js";

const envIds = Object.keys(moves).filter((id) => id.startsWith("env_"));

test("the environmental catalogue grows from 4 to 80 real entries", () => {
  assert.equal(envIds.length, 76);
  assert.equal(envIds.length + 4, 80); // + prop, prop_throw, prop_pickup, prop_drop
  for (const id of envIds) {
    const move = moves[id];
    assert.equal(move.category, "prop", id);
    assert.ok(move.displayName && move.damage > 0 && move.staminaCost > 0, id);
    assert.ok(move.anticipationDuration > 0 && move.recoveryDuration > 0, id);
    assert.equal(move.since, 39, id);
  }
  // Distinct execution data: no two entries share the full tactical tuple.
  const tuples = new Set(envIds.map((id) => {
    const m = moves[id];
    return [m.damage, m.staminaCost, m.anticipationDuration, m.recoveryDuration, m.knockback].join("/");
  }));
  assert.equal(tuples.size, envIds.length);
  assert.equal(envFamilies.length, 9);
  assert.equal(envVerbs.length, 8);
});

test("environmental moves resolve only at rules >= 39", () => {
  assert.equal(moveAt("env_chair_sweep", 39).id, "env_chair_sweep");
  assert.equal(moveAt("env_chair_sweep", 38), undefined);
  assert.equal(moveAt("env_table_crash", 30), undefined);
  assert.equal(moveAt("prop", 30).id, "prop");
});

test("selection helpers are deterministic and bounded to real families", () => {
  assert.equal(envSwingMove("chair", false), "env_chair_sweep");
  assert.equal(envSwingMove("chair", true), "env_chair_overhead");
  assert.equal(envSwingMove("bin", false), "env_bin_sweep");
  assert.equal(envSwingMove("speakerLeft", false), null);
  assert.equal(envThrowMove("bin"), "env_bin_hurl");
  assert.equal(envImpactMove("table", true), "env_table_crash");
  assert.equal(envImpactMove("rail", false), "env_rail_slam");
  assert.equal(envImpactMove("mystery", true), null);
  assert.ok(isEnvMove("env_chair_sweep") && !isEnvMove("prop"));
});

function fixture(version = 39) {
  const m = createMatch({ venue: "yard", mode: "singles", seed: 419 });
  m.version = version;
  const [f, p] = m.players;
  Object.assign(f, { x: 0, z: 0, angle: 0, mode: "ready", stamina: 100, outside: false });
  Object.assign(p, { x: 0, z: 3.2, angle: Math.PI, mode: "ready", guard: false, outside: false, poise: 100 });
  m.objects = m.objects.filter((o) => o.kind === "chair");
  Object.assign(m.objects[0], { x: .5, z: 0, outside: false });
  const state = (f, mode, duration = 0, action = null, target = null) =>
    Object.assign(f, { mode, duration, action, target, age: 0 });
  const events = [];
  const hooks = { state, ready: (f) => state(f, "ready"),
    startMove: (f, id, p) => { if (!moveAt(id, m.version)) return false; state(f, "attack", 73, id, p.slot); return true; },
    emit: (m, type, source, target, label) => { const e = { type, t: m.tick, slot: source?.slot, target: target?.slot, label }; events.push(e); return e; },
    terminal: () => {}, knockdown: (m, f, d) => { state(f, "down", d * 60); f.falls++; f.landed = false; },
    observeHit: (m, f, p, a, type) => { p.hp -= a.damage; f.hits++; return hooks.emit(m, type, f, p, a.displayName); } };
  return { m, f, p, hooks, events };
}

test("a held chair swing starts the named environmental move at 39, generic prop before", () => {
  const at39 = fixture(39);
  updatePiece(at39.m, "chair", { owner: at39.f.slot });
  assert.equal(objectAction(at39.m, at39.f, at39.p, { act: "punch" }, at39.hooks), true);
  assert.equal(at39.f.action, "env_chair_sweep");
  assert.equal(at39.f.objectMove.moveId, "env_chair_sweep");
  const guarded = fixture(39);
  updatePiece(guarded.m, "chair", { owner: guarded.f.slot });
  objectAction(guarded.m, guarded.f, guarded.p, { act: "punch", guard: true }, guarded.hooks);
  assert.equal(guarded.f.action, "env_chair_overhead");
  const at38 = fixture(38);
  updatePiece(at38.m, "chair", { owner: at38.f.slot });
  objectAction(at38.m, at38.f, at38.p, { act: "punch" }, at38.hooks);
  assert.equal(at38.f.action, "prop");
});

test("a chair hurl records and resolves env_chair_hurl with prop_throw damage", () => {
  const { m, f, p, hooks, events } = fixture(39);
  updatePiece(m, "chair", { owner: f.slot });
  objectAction(m, f, p, { act: "kick", x: 0, z: 0 }, hooks);
  assert.equal(f.objectMove.moveId, "env_chair_hurl");
  for (m.tick = 1; m.tick < 100; m.tick++) objectTick(m, hooks);
  const hit = events.find((e) => e.type === "gear-hit");
  assert.ok(hit);
  assert.equal(hit.move, "prop_throw"); // legacy recorded id preserved
  assert.equal(hit.moveId, "env_chair_hurl");
  assert.equal(p.hp, 86); // prop_throw's 14, unchanged by design
  assert.equal(heldPiece(m, f.slot), undefined);
});

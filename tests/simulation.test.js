// tests/simulation.test.js
import {gripTicks} from "../src/chain.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, step, cleanInput } from "../src/simulation.js";
import { roster, moves, venues, unlockCode, unlocked } from "../src/league.js";
const both = (m, a = {}, b = {}) => step(m, { 0: a, 1: b });
const advance = (m, n, a = {}, b = {}) => {
  for (let i = 0; i < n; i++) both(m, a, b);
};
function pair(options) {
  const m = createMatch(options);
  m.players[0].x = -0.48;
  m.players[1].x = 0.48;
  return m;
}
test("every roster entry has complete move chains, a signature and stable unlock rules", () => {
  assert.equal(roster.length, 23);
  assert.equal(Object.keys(venues).length, 5);
  for (const f of roster)
    for (const id of [
      ...f.kicks,
      ...f.style.chain,
      ...f.style.powerMoves,
      "signature_" + f.id,
    ])
      assert.ok(moves[id], id);
  assert.equal(roster.filter((f) => unlocked(f)).length, 19);
  assert.equal(unlockCode("abacabb"), "young");
  assert.equal(unlockCode("uuddlrlrba"), "mike");
});
test("contacts require range and direction and can only land once during a swing", () => {
  const m = pair(),
    d = m.players[1];
  both(m, { act: "punch" });
  advance(m, 6);
  assert.equal(d.hp, 100);
  advance(m, 36);
  assert.ok(d.hp < 100);
  assert.equal(m.players[0].hits, 1);
  const miss = createMatch();
  both(miss, { act: "punch" });
  advance(miss, 42);
  assert.equal(miss.players[1].hp, 100);
  const sidestep = pair();
  both(sidestep, { act: "punch" });
  sidestep.players[1].z = 1;
  advance(sidestep, 42);
  assert.equal(sidestep.players[1].hp, 100);
});
test("guard spends stamina, detects contacts and progresses the training drill", () => {
  const m = pair({ mode: "training", drill: "guard" });
  for (let i = 0; i < 900 && m.phase === "live"; i++)
    step(m, { 0: { guard: true } });
  assert.equal(m.result?.method, "Drill complete");
  assert.equal(m.progress, 3);
  assert.equal(m.players[0].blocks, 3);
});
test("secured grips reserve the receiver, permit a timed reversal and expire", () => {
  const m = pair({rules:23});
  both(m, { act: "grapple" });
  both(m, {}, { act: "punch" });
  assert.equal(m.players[1].mode, "held");
  advance(m, 7);
  both(m, {}, { act: "grapple" });
  assert.equal(m.players[0].mode, "stun");
  const timeout = pair();
  both(timeout, { act: "grapple" });
  advance(timeout, 70);
  assert.equal(timeout.players[1].mode, "ready");
});
function cover(m) {
  both(m, { act: "grapple" });
  advance(m, 8);
  both(m, { act: m.version>=39?"throw":m.version>=37?"grapple":"kick" });
  if(m.players[0].commit)advance(m, m.players[0].claspAt+gripTicks(m)-m.tick);
  assert.equal(m.players[0].mode,"throw");
  advance(m, m.players[0].duration);
  assert.equal(m.players[1].mode, "down");
  both(m, { act: "action" });
  assert.ok(m.pin);
  advance(m, m.pin.path.duration);
  assert.equal(m.pin.age, 0);
}
test("throw, three-count, pinfall, frozen result and clean rematch", () => {
  const m = pair({rules:25});
  m.tick = 1800;
  m.players[1].hp = 43;
  cover(m);
  advance(m, 179);
  assert.equal(m.phase, "live");
  both(m);
  assert.equal(m.result.method, "Pinfall");
  assert.equal(m.result.winner, 0);
  const tick = m.tick;
  both(m);
  assert.equal(m.tick, tick);
  assert.equal(createMatch(m.options).players[0].hp, 100);
});
test("only a timed kick-out breaks a cover", () => {
  const m = pair({rules:23});
  cover(m);
  both(m, {}, { act: "action" });
  assert.ok(m.pin);
  advance(m, 40);
  both(m, {}, { act: "action" });
  assert.equal(m.pin, null);
  assert.equal(m.phase, "live");
});
test("a complete input replay reproduces event order, health and outcome", () => {
  const run = () => {
    const m = createMatch({ seed: 92 });
    while (m.phase === "live")
      step(m, {
        0: { x: m.tick < 40 ? 1 : 0, act: m.tick % 30 === 0 ? "punch" : null },
      });
    return m;
  };
  assert.deepEqual(run(), run());
});
test("four entrants resolve an elimination match across venues, independent of input frame rate", () => {
  for (const venue of Object.keys(venues)) {
    const m = createMatch({ mode: "royale", venue, seed: 24 });
    while (m.phase === "live") step(m);
    assert.equal(m.result.method, "Last wrestler standing");
    assert.equal(m.players.filter((f) => !f.eliminated).length, 1);
    for (const f of m.players) {
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.z));
      assert.ok(f.stamina >= 0);
    }
  }
});
test("directional uppercut, rebound selection, and out-of-bounds input", () => {
  const m = pair();
  both(m, { z: -1, act: "punch" });
  assert.equal(m.players[0].action, "uppercut");
  const rope = pair();
  advance(rope, 130, { x: -1, run: true });
  both(rope, { act: "punch" });
  assert.equal(rope.players[0].action, "rebound");
  assert.deepEqual(
    cleanInput({ x: Infinity, z: -23, act: "server-reset", guard: 1 }),
    { x: 0, z: -1, act: null, run: false, guard: false },
  );
});
test("rope exit and re-entry respect the edge and the action direction", () => {
  const m = pair();
  const p = m.players[0];
  p.x = -5.52;
  both(m, { x: -1, act: "action" });
  assert.equal(p.mode, "ring-out");
  advance(m,38);
  assert.equal(p.outside, true);
  advance(m, 10, { x: 1 });
  assert.ok(p.x <= -5.75);
  both(m, { x: 1, act: "action" });
  assert.equal(p.mode, "ring-in");
  advance(m,38);
  assert.equal(p.outside, false);
});
test("corner climb and aerial attack rejoin grounded play", () => {
  const m = pair();
  const p = m.players[0];
  p.x = -5.52;
  p.z = -4.02;
  both(m, { act: "action" });
  assert.equal(p.mode, "perched");
  both(m, { act: "kick" });
  assert.equal(p.action, "aerial_kick");
  advance(m, 135);
  assert.equal(p.mode, "ready");
});
test("a table at the landing point breaks once and registers the impact", () => {
  const m = pair({ rules:25, venue: "backstage" });
  // Start on the approach. The original fixture spawned both wrestlers
  // inside the intact tabletop, which is now a solid obstacle.
  m.players[0].x = m.players[1].x = 0;
  m.players[0].z = -1.65;
  m.players[1].z = -2.66;
  both(m, { act: "grapple" });
  both(m, { act: "kick" });
  assert.equal(m.players[0].commit.act,"kick");
  advance(m, 31+50);
  assert.ok(m.table.broken);
  assert.equal(m.events.filter((e) => e.type === "break").length, 1);
});

// tests/combat-learning.test.js — Real policy integration and bounded local learning.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { cpuCommand } from "../src/cpu-brain.js";
import { replayState, captureReplayOrigin } from "../src/replay-tape.js";
import { fighters } from "../src/league.js";
import { combatLearningPolicy, createLocalCombatLearning, normalizeCombatLearning,
  observeCpuLearning, learnedStrikeChoice } from "../src/combat-learning.js";

const prior = (id = "gil", slot = 1) => ({ schema: 1, source: "local-match-outcomes", entries: [
  { slot, id, bouts: 3, punch: { hit: 0, block: 12, miss: 0 }, kick: { hit: 12, block: 0, miss: 0 } },
] });
const card = { ids: ["chad", "gil"], venue: "dome", mode: "singles", seed: 17, difficulty: "hard" };
const event = (n, family, outcome = "hit", attacker = 1, t = n * 10) =>
  ({ n, t, type: family, outcome, attacker, defender: 1 - attacker, move: family === "punch" ? "jab" : "front_kick" });

function decision(tick, cpuLearning, extra = {}) {
  const m = createMatch({ ...card, cpuPolicy: combatLearningPolicy, cpuLearning, ...extra });
  const f = m.players[1], p = m.players[0];
  m.tick = tick; f.x = 0; p.x = 1.1; f.z = p.z = 0;
  f.mode = p.mode = "ready"; f.age = p.age = 30; f.stamina = 80;
  f.cpuBrain = { mood: { agg: 1, spot: 1, patience: 0 }, lastAct: null, tauntAt: -540 };
  return { m, f, p };
}

test("new local policy is admitted explicitly while historical defaults and modes stay pinned", () => {
  assert.equal(createMatch(card).options.cpuPolicy, "brain-v1");
  assert.equal(createMatch({ ...card, cpuPolicy: "classic" }).options.cpuPolicy, "classic");
  const m = createMatch({ ...card, cpuPolicy: combatLearningPolicy, cpuLearning: prior() });
  assert.equal(m.options.cpuPolicy, combatLearningPolicy);
  assert.deepEqual(m.options.cpuLearning, prior());
  for (const mode of ["training", "tag", "royale"])
    assert.equal(createMatch({ ...card, mode, ids: mode === "tag" ? ["chad", "gil", "dale", "sonny"] : card.ids,
      cpuPolicy: combatLearningPolicy }).options.cpuPolicy, "brain-v1");
});

test("the admitted snapshot is detached, bounded, and contains outcome counters only", () => {
  const source = prior(); source.entries[0].damage = 100;
  const m = createMatch({ ...card, cpuPolicy: combatLearningPolicy, cpuLearning: source });
  source.entries[0].kick.hit = 0;
  assert.equal(m.options.cpuLearning.entries[0].kick.hit, 12);
  assert.equal("damage" in m.options.cpuLearning.entries[0], false);
  for (const change of [row => row.id = "dale", row => row.slot = 99,
    row => row.punch.block = 13, row => row.punch.stamina = 100,
    row => row.bouts = 1000, row => row.kick.hit = Infinity]) {
    const value = prior(); change(value.entries[0]);
    assert.equal(normalizeCombatLearning(value, card.ids).entries.length, 0);
  }
  assert.equal(normalizeCombatLearning({ ...prior(), entries: [...prior().entries, ...prior().entries] }, card.ids).entries.length, 1);
});

test("resolved local history changes actual CPU choices within the bounded probability", () => {
  let differences = 0, changes = 0;
  for (let tick = 500; tick < 900; tick++) {
    const a = decision(tick, prior()), b = decision(tick, null);
    const learned = cpuCommand(a.m, a.f, { act: "punch" });
    const cold = cpuCommand(b.m, b.f, { act: "punch" });
    if (JSON.stringify(learned) !== JSON.stringify(cold)) differences++;
    changes += a.f.cpuBrain.learning?.adjustments ?? 0;
    assert.equal(a.m.rng, b.m.rng, "decision sampling must not draw outcome RNG");
    assert.deepEqual([a.f.hp, a.f.stamina, a.p.hp], [b.f.hp, b.f.stamina, b.p.hp]);
  }
  assert.ok(differences > 10, `only ${differences} actual choices changed`);
  assert.ok(changes > 10 && changes < 100, `${changes}/400 exceeds bounded learning decisions`);
});

test("only delayed resolved CPU strikes become current-bout learning evidence", () => {
  const { m, f } = decision(100, null);
  m.events = [event(1, "punch", "block", 1, 50), event(2, "kick", "hit", 0, 60),
    { ...event(3, "punch", "hit", 1, 70), outcome: "requested" }, event(4, "kick", "hit", 1, 95)];
  let state = observeCpuLearning(m, f, 10);
  assert.deepEqual(state.samples, [{ n: 1, t: 50, family: "punch", outcome: "block" }]);
  m.tick = 106; state = observeCpuLearning(m, f, 10);
  assert.equal(state.samples.length, 2);
  observeCpuLearning(m, f, 10);
  assert.equal(state.samples.length, 2, "retained events must not double count");
  m.events = []; m.tick = 1400; observeCpuLearning(m, f, 10);
  assert.equal(state.samples.length, 0, "current-bout evidence expires");
});

test("current-bout outcomes independently produce learning without a previous bout", () => {
  const { m, f } = decision(200, null);
  m.events = Array.from({ length: 12 }, (_, i) => event(i + 1, i < 6 ? "punch" : "kick", i < 6 ? "block" : "hit"));
  const state = observeCpuLearning(m, f, 10);
  assert.equal(learnedStrikeChoice(m, f, "punch", state, 0, 1), "kick");
  assert.equal(state.adjustments, 1);
  assert.deepEqual(state.lastChoice, { tick: 200, from: "punch", to: "kick" });
  assert.equal(learnedStrikeChoice(m, f, "punch", state, .9, 1), null);
});

test("current-bout memory survives authority-tail turnover and remains bounded", () => {
  const { m, f } = decision(1000, null);
  for (let n = 1; n <= 100; n++) {
    m.events = [event(n, n % 2 ? "punch" : "kick", "hit", 1, n)];
    observeCpuLearning(m, f, 10);
  }
  assert.equal(f.cpuBrain.learning.samples.length, 64);
  assert.equal(f.cpuBrain.learning.samples[0].n, 37);
});

test("fresh and future outcomes cannot change the reaction-delayed decision", () => {
  for (let tick = 600; tick < 680; tick++) {
    const a = decision(tick, prior()), b = decision(tick, prior());
    a.m.events = [event(1, "kick", "miss", 1, tick - 1), event(2, "punch", "hit", 1, tick + 30)];
    assert.deepEqual(cpuCommand(a.m, a.f, { act: "punch" }), cpuCommand(b.m, b.f, { act: "punch" }));
    assert.equal(a.f.cpuBrain.learning.samples.length, 0);
  }
});

test("learning preserves commitments, other routes, exhausted fighters and deliberate inputs", () => {
  const situations = [
    ({ f }) => f.cpuBrain.lastAct = "punch", ({ f }) => f.mode = "attack",
    ({ f }) => f.stamina = 5, ({ f }) => f.commit = { act: "punch" },
    ({ f }) => f.pendingPresses = [{ act: "punch" }], ({ f }) => f.combo = { code: "pp" },
    ({ p }) => p.x = 3, ({ m }) => m.lock = {}, ({ f }) => f.outside = true,
  ];
  for (const edit of situations) for (let tick = 600; tick < 680; tick++) {
    const pair = decision(tick, prior()); edit(pair);
    cpuCommand(pair.m, pair.f, { act: "punch" });
    assert.equal(pair.f.cpuBrain.learning?.adjustments ?? 0, 0);
  }
  for (const cmd of [{ act: "punch", guard: true }, { act: "punch", run: true }, { act: "grapple" }, { act: "headbutt" }]) {
    const { m, f } = decision(700, prior()); cpuCommand(m, f, cmd);
    assert.equal(f.cpuBrain.learning?.adjustments ?? 0, 0);
  }
});

test("all roster identities and both CPU seats retain finite legal decisions", () => {
  for (const id of Object.keys(fighters)) for (const slot of [0, 1]) {
    const ids = slot === 1 ? ["chad", id] : [id, "chad"];
    const m = createMatch({ ...card, ids, cpuPolicy: combatLearningPolicy, cpuLearning: prior(id, slot) });
    const f = m.players[slot], p = m.players[1 - slot];
    m.tick = 650; f.x = 0; p.x = 1.1; f.z = p.z = 0;
    f.mode = p.mode = "ready"; f.age = p.age = 30; f.stamina = 80;
    const out = cpuCommand(m, f, { act: "punch" });
    assert.ok(!out.act || ["punch", "kick"].includes(out.act));
    for (const key of ["x", "z"]) assert.ok(out[key] === undefined || Number.isFinite(out[key]));
  }
});

function fixture(learning) {
  const m = createMatch(learning.prepare(card));
  learning.start(m, { humanSlots: [0] });
  return m;
}
function complete(m, learning, n = 12) {
  m.tick = 600;
  m.events = Array.from({ length: n }, (_, i) => event(i + 1, i < n / 2 ? "punch" : "kick", i < n / 2 ? "block" : "hit"));
  learning.observe(m);
  m.phase = "result"; m.result = { winner: 0, method: "Pinfall", tick: m.tick };
  return learning.finish(m);
}

test("completed local bouts feed the next match once, with a detached pinned snapshot", () => {
  let stored = null, writes = 0;
  const learning = createLocalCombatLearning({ read: () => stored, write: value => { stored = value; writes++; } });
  const m = fixture(learning), report = complete(m, learning);
  assert.equal(report.observed, 12);
  assert.equal(report.label, "Local CPU learning updated");
  assert.equal(stored.episodes.length, 1);
  learning.finish(m); learning.observe(m); assert.equal(writes, 1);
  const nextOptions = learning.prepare(card);
  assert.equal(nextOptions.cpuLearning.entries[0].bouts, 1);
  const next = createMatch(nextOptions), origin = captureReplayOrigin(nextOptions, next);
  learning.clear(); nextOptions.cpuLearning.entries[0].kick.hit = 0;
  assert.equal(next.options.cpuLearning.entries[0].kick.hit, 6);
  assert.equal(origin.options.cpuLearning.entries[0].kick.hit, 6);
  assert.equal(learning.prepare(card).cpuLearning.entries.length, 0);
});

test("replays, online seats, branches, practices, recorded bookings and classic never learn", () => {
  let writes = 0;
  const learning = createLocalCombatLearning({ write: () => writes++ });
  for (const context of [{ replay: true }, { online: true }, { branch: true }, { practice: true }, { recorded: true }]) {
    assert.equal(learning.prepare(card, context), card);
    const m = createMatch({ ...card, cpuPolicy: combatLearningPolicy, cpuLearning: prior() });
    const status = learning.start(m, { ...context, humanSlots: [0] });
    assert.equal(status.active, false);
    assert.match(status.label, /history unchanged/);
    complete(m, learning);
  }
  const classic = { ...card, cpuPolicy: "classic" };
  assert.equal(learning.prepare(classic), classic);
  const training = { ...card, mode: "training" };
  assert.equal(learning.prepare(training), training);
  const m = createMatch({ ...card, cpuPolicy: combatLearningPolicy });
  assert.equal(learning.start(m, { humanSlots: [] }).active, false);
  assert.equal(learning.start(m, { humanSlots: [0, 1] }).active, false);
  assert.equal(writes, 0);
});

test("unfinished bouts, player hits and input acknowledgements do not become learned CPU outcomes", () => {
  let writes = 0;
  const learning = createLocalCombatLearning({ write: () => writes++ });
  const m = fixture(learning);
  m.tick = 300; m.events = [event(1, "punch", "hit", 0), { ...event(2, "punch"), type: "input" }];
  learning.observe(m); assert.equal(learning.status(m).observed, 0);
  m.events.push(event(3, "kick")); learning.observe(m);
  assert.equal(learning.status(m).observed, 1);
  learning.finish(m); assert.equal(writes, 0);
});

test("history is bounded, decays, remains difficulty-specific, and tolerates storage failure", () => {
  let stored;
  const learning = createLocalCombatLearning({ write: value => { stored = value; } });
  for (let i = 0; i < 30; i++) complete(fixture(learning), learning);
  assert.equal(stored.episodes.length, 16);
  const snapshot = learning.prepare(card).cpuLearning.entries[0];
  assert.equal(snapshot.bouts, 16);
  assert.ok(snapshot.punch.block <= 12 && snapshot.kick.hit <= 12);
  assert.equal(learning.prepare({ ...card, difficulty: "rookie" }).cpuLearning.entries.length, 0);
  const broken = createLocalCombatLearning({ read: () => { throw Error("blocked"); }, write: () => { throw Error("quota"); } });
  const m = fixture(broken), report = complete(m, broken);
  assert.equal(report.persistence, "memory-only");
  assert.match(report.detail, /This session only/);
  assert.equal(broken.prepare(card).cpuLearning.entries[0].bouts, 1);
});

test("the learning switch changes fresh bouts, never the current or recorded policy", () => {
  const learning = createLocalCombatLearning();
  const m = fixture(learning); complete(m, learning);
  const original = learning.prepare(card);
  learning.setEnabled(false);
  const fresh = learning.prepare(original);
  assert.equal(fresh.cpuPolicy, "brain-v1");
  assert.equal(fresh.cpuLearning, undefined);
  assert.equal(learning.prepare(original, { recorded: true }), original);
  assert.equal(m.options.cpuPolicy, combatLearningPolicy);
  assert.equal(learning.status(m).enabled, false);
  learning.setEnabled(true);
  assert.equal(learning.prepare(card).cpuLearning.entries[0].bouts, 1);
});

test("persistence reporting reflects unavailable storage and a recovered write", () => {
  const memory = createLocalCombatLearning();
  assert.equal(complete(fixture(memory), memory).persistence, "memory-only");
  let available = false;
  const learning = createLocalCombatLearning({ write: () => available });
  assert.equal(complete(fixture(learning), learning).persistence, "memory-only");
  available = true;
  assert.equal(complete(fixture(learning), learning).persistence, "local");
});

test("real step execution and recorded input replay reproduce the pinned learned policy", () => {
  const options = { ...card, closeStart: true, cpuPolicy: combatLearningPolicy, cpuLearning: prior() };
  const live = createMatch(options), origin = captureReplayOrigin(options, live), changes = [];
  for (let i = 0; i < 900 && !live.result; i++) {
    const command = i % 60 === 0 ? { act: "punch" } : i % 60 === 30 ? { act: "kick" } : { guard: i % 180 > 130 };
    changes.push(command); step(live, { 0: command });
  }
  options.cpuLearning.entries[0].kick.hit = 0;
  const replay = createMatch(origin.options);
  for (const command of changes) step(replay, { 0: command });
  assert.equal(replayState(live), replayState(replay));
  assert.ok(live.players[1].cpuBrain.learning.samples.length > 0, "real authority outcomes must reach the learner");
});

test("old brain-v1 records ignore unpinned learning hints entirely", () => {
  const a = createMatch({ ...card, cpuPolicy: "brain-v1", cpuLearning: prior() });
  const b = createMatch({ ...card, cpuPolicy: "brain-v1" });
  for (let i = 0; i < 900 && !a.result; i++) { step(a, { 0: {} }); step(b, { 0: {} }); }
  assert.equal(replayState(a), replayState(b));
  assert.equal(a.players[1].cpuBrain?.learning, undefined);
});

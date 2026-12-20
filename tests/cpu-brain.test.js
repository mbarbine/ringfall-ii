// tests/cpu-brain.test.js
// Fairness and behaviour tests for the AI combat pass
// (docs/ai-combat-pass.md): delayed-evidence invariance (F2),
// decision-only difficulty (F3), determinism (F5), committed-action
// sanctity (F6), legal-command outputs (F7), adaptation bounds, and
// the telemetry schema the refinement loop consumes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { cpuCommand } from "../src/cpu-brain.js";
import { DIFFICULTY_TABLES, currentDifficultyTableVersion,
  validateDifficultyTable } from "../src/cpu-difficulty-table.js";
import { createMatchTelemetry, observeMatch, finishMatchRecord,
  createTelemetryAggregate, absorbRecord, mergeAggregate } from "../src/match-telemetry.js";
import { analyzeAggregate, proposeTable } from "../src/telemetry-analysis.js";
import { personaCard, templatePersona, templateRecap } from "../src/persona-forge.js";

const fighter = (slot, id, over = {}) => ({
  slot, id, x: 0, z: 0, hp: 100, stamina: 80, mode: "ready", age: 0,
  action: null, eliminated: false, ...over,
});

function fakeMatch({ tick = 1000, events = [], cpu = {}, rival = {}, options = {} } = {}) {
  const f = fighter(1, "gil", cpu);
  const p = fighter(0, "chad", { x: 1, ...rival });
  return {
    version: 39, phase: "live", tick, limit: 18000, events,
    options: { seed: 17, mode: "singles", difficulty: "normal",
      cpuPolicy: "brain-v1", difficultyTable: "cpu-diff-v1", ...options },
    players: [p, f],
  };
}

const hit = (t, move, type = "punch") =>
  ({ n: t, t, type, move, outcome: "hit", attacker: 0, defender: 1 });

test("shipped difficulty tables pass the structural fairness gate", () => {
  for (const table of Object.values(DIFFICULTY_TABLES))
    assert.deepEqual(validateDifficultyTable(table), []);
});

test("the gate rejects stat-bearing and out-of-range tables", () => {
  const poisoned = structuredClone(DIFFICULTY_TABLES[currentDifficultyTableVersion]);
  poisoned.tiers.normal.damageMultiplier = 1.2;
  assert.ok(validateDifficultyTable(poisoned).some((p) => p.includes("damageMultiplier")));
  const wild = structuredClone(DIFFICULTY_TABLES[currentDifficultyTableVersion]);
  wild.tiers.hard.errorRate = 5;
  assert.ok(validateDifficultyTable(wild).length > 0);
});

test("classic policy, training mode and unknown tables pass commands through untouched", () => {
  const cmd = { act: "punch", x: .2, z: .1 };
  const classic = fakeMatch({ options: { cpuPolicy: "classic" } });
  assert.equal(cpuCommand(classic, classic.players[1], cmd), cmd);
  const training = fakeMatch({ options: { mode: "training" } });
  assert.equal(cpuCommand(training, training.players[1], cmd), cmd);
  const ghost = fakeMatch({ options: { difficultyTable: "cpu-diff-ghost" } });
  assert.equal(cpuCommand(ghost, ghost.players[1], cmd), cmd);
});

test("F2: decisions are invariant to events inside the reaction-delay window", () => {
  // Rival (slot 0) has a long, repeated jab history outside the delay
  // window and is mid-attack with another jab now.
  const history = Array.from({ length: 8 }, (_, i) => hit(700 + i * 20, "jab"));
  const base = fakeMatch({ tick: 1000, events: history,
    rival: { mode: "attack", age: 3, action: "jab" } });
  const f = base.players[1];
  let chosen = null;
  for (let tick = 1000; tick < 1400 && !chosen; tick++) {
    base.tick = tick;
    delete f.cpuBrain;
    const out = cpuCommand(base, f, { act: "punch" });
    if (out.guard) chosen = { tick, out };
  }
  assert.ok(chosen, "adaptation should convert at some tick against a repeated jab");
  // Adding fresh events inside the delay window (t > tick - delay)
  // must not change the decision at that tick.
  const fresh = fakeMatch({ tick: chosen.tick,
    events: [...history, hit(chosen.tick - 2, "jab"), hit(chosen.tick - 1, "hook")],
    rival: { mode: "attack", age: 3, action: "jab" } });
  delete fresh.players[1].cpuBrain;
  assert.deepEqual(cpuCommand(fresh, fresh.players[1], { act: "punch" }), chosen.out);
  // Removing the old history must change it: no repetition, no guard.
  const blind = fakeMatch({ tick: chosen.tick, events: [],
    rival: { mode: "attack", age: 3, action: "jab" } });
  delete blind.players[1].cpuBrain;
  assert.notEqual(cpuCommand(blind, blind.players[1], { act: "punch" }).guard, true);
});

test("adaptation conversion is bounded and real", () => {
  let conversions = 0;
  const trials = 400;
  for (let tick = 2000; tick < 2000 + trials; tick++) {
    // History sits inside the 720-tick evidence window for every tick.
    const history = Array.from({ length: 8 }, (_, i) => hit(tick - 300 + i * 20, "jab"));
    const m = fakeMatch({ tick, events: history,
      rival: { mode: "attack", age: 3, action: "jab" } });
    const f = m.players[1];
    if (cpuCommand(m, f, { act: "punch" }).guard) conversions++;
  }
  const rate = conversions / trials;
  assert.ok(rate > .15 && rate <= .65, `adaptation rate ${rate} outside bounds`);
});

test("F6/F7: outputs are always legal transformations of the proposal", () => {
  const kinds = new Set();
  for (let tick = 500; tick < 900; tick++) {
    const m = fakeMatch({ tick, cpu: { id: "vex" },
      rival: tick % 3 === 0 ? { mode: "attack", age: 1, action: "jab" } : { mode: "ready" } });
    const f = m.players[1];
    const cmd = { act: tick % 2 ? "punch" : "kick", x: .3, z: -.2 };
    const out = cpuCommand(m, f, cmd);
    assert.ok(out && typeof out === "object");
    if (out.act) assert.ok(["punch", "kick", "grapple", "headbutt", "taunt"].includes(out.act));
    kinds.add(out.act ?? (out.guard ? "guard" : "held"));
  }
  assert.ok(kinds.size >= 2, "the layer should visibly shape decisions");
  // A committed action (previous issued act) is never rewritten.
  const m = fakeMatch({ rival: { mode: "attack", age: 1, action: "jab" } });
  const f = m.players[1];
  f.cpuBrain = { mood: { agg: 1, spot: 1, patience: 0 }, lastAct: "punch", tauntAt: -540 };
  const cmd = { act: "punch", x: .3 };
  assert.equal(cpuCommand(m, f, cmd), cmd);
});

test("F5: brain matches are deterministic and the brain is really engaged", () => {
  const run = (cpuPolicy) => {
    const m = createMatch({ ids: ["chad", "sonny"], seed: 99, difficulty: "normal", cpuPolicy });
    while (!m.result && m.tick < m.limit + 3600) step(m);
    return m;
  };
  const a = run("brain-v1"), b = run("brain-v1"), c = run("classic");
  assert.deepEqual(a.result, b.result);
  assert.equal(a.serial, b.serial);
  assert.notDeepEqual(
    { ...a.result, serial: a.serial }, { ...c.result, serial: c.serial },
    "brain and classic should diverge on this seed");
  assert.equal(a.options.difficultyTable, "cpu-diff-v1");
});

test("telemetry records carry the pinned schema and consistent histograms", () => {
  const m = createMatch({ ids: ["chad", "sonny"], seed: 7, difficulty: "hard" });
  const t = createMatchTelemetry();
  while (!m.result && m.tick < m.limit + 3600) { step(m); observeMatch(t, m); }
  const record = finishMatchRecord(t, m, ["proxy", "cpu"]);
  assert.equal(record.schema, "frwf2.match-telemetry");
  assert.equal(record.difficultyTable, "cpu-diff-v1");
  assert.equal(record.fighters.length, 2);
  assert.equal(record.fighters[0].archetype, "brawler");
  assert.equal(record.fighters[1].archetype, "defensive");
  for (const f of record.fighters) {
    const attempts = Object.values(f.stats.attempts).reduce((n, v) => n + v, 0);
    const hits = Object.values(f.stats.hits).reduce((n, v) => n + v, 0);
    assert.ok(attempts >= hits && hits === f.stats.landed);
    assert.ok(f.repetition.topShare >= 0 && f.repetition.topShare <= 1);
  }
  const agg = createTelemetryAggregate();
  absorbRecord(agg, record);
  const merged = createTelemetryAggregate();
  mergeAggregate(merged, agg);
  assert.equal(merged.matches, 1);
  const report = analyzeAggregate(merged);
  assert.equal(report.matches, 1);
  assert.equal(proposeTable(DIFFICULTY_TABLES["cpu-diff-v1"], merged, "cpu-diff-v2"), null,
    "one match is never enough evidence for a proposal");
});

test("persona cards and recaps build from data alone", () => {
  const card = personaCard("chad");
  assert.equal(card.archetype, "brawler");
  assert.ok(templatePersona(card).includes(card.name));
  const record = {
    fighters: [
      { id: "chad", stats: { landed: 12, signatures: 1, env: 2, taunts: 1 } },
      { id: "sonny", stats: { landed: 9, signatures: 0, env: 1, taunts: 0 } },
    ],
    result: { winner: 0, method: "Pinfall" }, lengthTicks: 5400, venue: "dome",
  };
  assert.ok(templateRecap(record).includes("chad"));
});

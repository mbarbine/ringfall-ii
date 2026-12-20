// tests/cpu-corner-challenge.test.js
// The CPU corner challenge (corner/climb plan step 2): when the
// rival climbs, the brain answers with the same range, cues, timing
// and recovery a player gets. It reads only visible state — the
// climber's mode and perch age, distance, angle, its own stamina —
// reacts no earlier than the tier's reaction delay, and shapes
// movement only: rush the corner, bait in the landing lane, or back
// out of it. It never originates an act and never reads a pending
// player input (it never receives one).
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { cpuCommand } from "../src/cpu-brain.js";

const fighter = (slot, id, over = {}) => ({
  slot, id, x: 0, z: 0, hp: 100, stamina: 80, mode: "ready", age: 0,
  action: null, eliminated: false, outside: false, ...over,
});

function fakeMatch({ tick = 1000, cpu = {}, rival = {}, options = {}, events = [] } = {}) {
  const f = fighter(1, "gil", cpu);
  const p = fighter(0, "chad", { x: 5.5, z: 4.0, mode: "perched", age: 60, ...rival });
  return {
    version: 39, phase: "live", tick, limit: 18000, events,
    options: { seed: 17, mode: "singles", difficulty: "normal",
      cpuPolicy: "brain-v1", difficultyTable: "cpu-diff-v1", ...options },
    players: [p, f],
  };
}

test("no reaction before the reaction delay: a fresh perch changes nothing", () => {
  const m = fakeMatch({ rival: { age: 0 } });
  const cmd = { x: .31, z: -.17 };
  assert.equal(cpuCommand(m, m.players[1], cmd), cmd);
  // Even a book of recent events cannot hurry it: the gate is the
  // perch's own visible age, not the event log.
  const noisy = fakeMatch({ rival: { age: 1 },
    events: [{ n: 1, t: 999, type: "climb", slot: 0 }] });
  assert.equal(cpuCommand(noisy, noisy.players[1], cmd), cmd);
});

test("the challenge shapes movement toward one committed station and never originates an act", () => {
  const m = fakeMatch();
  const f = m.players[1];
  const out = cpuCommand(m, f, {});
  assert.equal(out.act ?? null, null, "movement only — no act is ever originated");
  const plan = f.cpuBrain.cornerPlan;
  assert.ok(plan, "a plan is drawn for this perch");
  assert.ok([0, 1, 2].includes(plan.station));
  // The returned vector points at the plan's station (or holds if there).
  const rival = m.players[0];
  const lane = Math.hypot(rival.x, rival.z);
  const reach = [1.0, 2.2, 4.2][plan.station];
  const tx = rival.x + (-rival.x / lane) * reach, tz = rival.z + (-rival.z / lane) * reach;
  const mx = tx - f.x, mz = tz - f.z, gap = Math.hypot(mx, mz);
  if (gap >= .3) {
    const dot = (out.x * mx + out.z * mz) / gap;
    assert.ok(dot > .99, `movement heads for the station (dot ${dot})`);
  } else assert.deepEqual([out.x, out.z], [0, 0]);
  // The plan is committed: a later tick of the same perch keeps it.
  const out2 = cpuCommand(m, f, {});
  assert.equal(f.cpuBrain.cornerPlan.station, plan.station);
  assert.equal(f.cpuBrain.cornerPlan.perchStart, plan.perchStart);
  assert.deepEqual(out2, out);
});

test("a new perch draws a new plan; busy states and a spent challenger stand down", () => {
  const m = fakeMatch();
  const f = m.players[1];
  cpuCommand(m, f, {});
  const first = f.cpuBrain.cornerPlan.perchStart;
  m.players[0].age = 4; // a fresh climb: the perch clock restarted
  m.tick += 200;
  cpuCommand(m, f, {});
  assert.notEqual(f.cpuBrain.cornerPlan.perchStart, first);

  const pinned = fakeMatch();
  pinned.pin = { defender: 0, age: 3 };
  const cmd = { x: .2, z: .2 };
  assert.equal(cpuCommand(pinned, pinned.players[1], cmd), cmd);
  assert.equal(pinned.players[1].cpuBrain.cornerPlan ?? null, null);

  const spent = fakeMatch({ cpu: { stamina: 5 } });
  assert.equal(cpuCommand(spent, spent.players[1], cmd), cmd);
});

test("in a live match the CPU answers a climb by taking a station", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [a, b] = m.players;
  a.x = 5.5; a.z = 4.0; b.x = 0; b.z = 0;
  step(m, { 0: { act: "action" } });
  assert.equal(a.mode, "perched");
  const spawn = { x: b.x, z: b.z };
  let plan = null;
  for (let i = 0; i < 150 && a.mode === "perched"; i++) {
    step(m, { 0: {} });
    plan ??= b.cpuBrain?.cornerPlan ?? null;
  }
  assert.ok(plan, "the brain drew a corner plan against the climb");
  assert.ok([0, 1, 2].includes(plan.station));
  const moved = Math.hypot(b.x - spawn.x, b.z - spawn.z);
  assert.ok(moved > .5, `the challenger repositioned (${moved.toFixed(2)})`);
});

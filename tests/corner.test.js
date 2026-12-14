import test from "node:test";
import { guidance, touchAdvice } from "../src/controls.js";
import { crowdHeat, crowdCall } from "../src/crowd.js";
import assert from "node:assert/strict";
import { CornerCoach } from "../edge/corner.js";
import { lessons, review } from "../src/corner.js";
import { canCover, createMatch, step } from "../src/simulation.js";
function corner(ai) {
  const data = new Map();
  return new CornerCoach(
    {
      storage: {
        get: async (k) => data.get(k),
        put: async (k, v) => data.set(k, v),
      },
    },
    { AI: ai },
  );
}
const query = (k) => new Request("https://ring.test/api/corner?lesson=" + k);
test("the federation shares one inference for concurrent requests and serves stored advice", async () => {
  let calls = 0;
  const c = corner({
    run: async () => {
      calls++;
      return { response: "2" };
    },
  });
  const replies = await Promise.all([
    c.fetch(query("combos")),
    c.fetch(query("combos")),
  ]);
  for (const r of replies) assert.equal((await r.json()).source, "Workers AI");
  assert.equal(
    (await (await c.fetch(query("combos"))).json()).source,
    "Workers AI",
  );
  assert.equal(calls, 1);
  assert.equal((await c.fetch(query("unknown"))).status, 400);
});
test("offline coaching selects a playable drill and a completed comeback earns the result", async () => {
  const c = corner({
    run: async () => {
      throw Error("offline");
    },
  });
  assert.equal(
    (await (await c.fetch(query("brawl"))).json()).text,
    lessons.brawl.tip,
  );
  const match = createMatch({ mode: "training", drill: lessons.brawl.drill });
  for (let t = 0; t < 600 && match.phase === "live"; t++)
    step(match, { 0: { act: (t + 1) % 60 === 44 ? "action" : null } });
  assert.equal(match.result.method, "Drill complete");
  assert.equal(match.result.winner, 0);
  assert.ok(review(match, 0).line.includes("hits"));
});
test("rope and combination practice end only after the named action", () => {
  const quiet = { 0: {}, 1: {} };
  const m = createMatch({ mode: "training", drill: "whip", venue: "yard" });
  assert.equal(m.options.venue, "dome");
  m.players[0].x = 0;
  m.players[1].x = 0.9;
  step(m, { 0: { act: "grapple" }, 1: {} });
  step(m, { 0: { act: "grapple", run: true, x: 1 }, 1: {} });
  for (let t = 0; t < 130 && m.phase === "live"; t++) step(m, quiet);
  assert.equal(m.result.method, "Drill complete");
  const c = createMatch({ mode: "training", drill: "combo" });
  let act;
  for (let t = 0; t < 500 && c.phase === "live"; t++) {
    const [a, b] = c.players,
      inRange = Math.abs(b.x - a.x) < 1.17;
    act =
      inRange && a.mode === "ready" ? (a.hits < 2 ? "punch" : "kick") : null;
    step(c, { 0: { x: inRange ? 0 : 1, act }, 1: {} });
  }
  assert.equal(c.result?.method, "Drill complete");
  assert.ok(c.events.some((e) => e.label === "ONE-TWO BOOT"));
});

test("a corner rush can land into a cover or be evaded by either seat", () => {
  for (const slot of [0, 1])
    for (const dodge of [false, true]) {
      const m = createMatch({ mode: "singles", ids: ["chad", "dale"] });
      const a = m.players[slot],
        b = m.players[1 - slot];
      a.x = 0;
      b.x = 0.92;
      const command = (x = {}, y = {}) => step(m, { [a.slot]: x, [b.slot]: y });
      command({ act: "grapple" });
      command({ act: "corner", x: -1, z: 1 });
      for (let i = 0; i < 150 && b.mode !== "cornered"; i++) command();
      assert.equal(b.mode, "cornered");
      assert.ok(b.x < 0 && b.z > 0);
      command({ act: "punch" });
      assert.equal(a.mode, "rush");
      while (a.mode === "rush") {
        const escape = dodge && a.duration - a.age === 14;
        command({}, escape ? { act: "dodge" } : {});
      }
      if (dodge) {
        assert.equal(a.mode, "stun");
        assert.equal(b.hp, 100);
        assert.ok(m.events.some((e) => e.type === "pad-crash"));
      } else {
        assert.equal(b.mode, "down");
        assert.ok(b.hp < 100);
        while (a.mode !== "ready") command();
        command({ act: "action" });
        assert.ok(m.pin);
      }
    }
});
test("version two keeps its ordinary rope return with the guard and run modifier", () => {
  const m = createMatch({ rules: 2 });
  m.players[0].x = 0;
  m.players[1].x = 0.95;
  step(m, { 0: { act: "grapple" }, 1: {} });
  step(m, { 0: { act: "grapple", run: true, guard: true, x: 1 }, 1: {} });
  assert.equal(m.players[1].whip.corner, false);
});
test("model output cannot replace a drill's authored controls", async () => {
  const c = corner({
    run: async () => ({ response: "Press Kick to do everything." }),
  });
  const note = await (await c.fetch(query("combos"))).json();
  assert.equal(note.source, "Playbook");
  assert.equal(note.text, lessons.combos.tip);
});

test("crowd heat rewards a contested exchange, fades, and ignores future replay events", () => {
  const same = Array.from({ length: 8 }, (_, i) => ({
    slot: 0,
    type: "punch",
    t: i * 8,
  }));
  const rally = same.map((e, i) => ({
    ...e,
    slot: i % 2,
    type: ["punch", "block", "reversal", "throw"][i % 4],
  }));
  assert.ok(crowdHeat(rally, 60) > crowdHeat(same, 60));
  assert.ok(crowdCall(crowdHeat(rally, 60)));
  assert.equal(crowdHeat(rally, 680), 0);
  assert.equal(crowdHeat(rally, -1), 0);
});

test("the defensive drill runs an actual attacking partner and scores a timely slip", () => {
  for (const evade of [true, false]) {
    const m = createMatch({
      mode: "training",
      drill: "slip",
      venue: "backstage",
    });
    for (let i = 0; i < 650 && m.phase === "live"; i++) {
      const attacker = m.players[1];
      step(m, {
        0:
          evade &&
          attacker.mode === "rush" &&
          attacker.duration - attacker.age === 18
            ? { act: "dodge" }
            : {},
      });
    }
    assert.equal(m.result?.winner, evade ? 0 : 1);
    assert.equal(
      m.result.method,
      evade ? "Drill complete" : "Caught in the corner",
    );
  }
});

test("a corner splash settles the receiver and cover inside all four ropes", () => {
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const m = createMatch({ rules:25, mode: "training", drill: "corner" });
      const [a, b] = m.players;
      a.x = 0;
      b.x = 0.93;
      const stepWith = (act = null, dir = {}) =>
        step(m, { 0: { act, ...dir }, 1: {} });
      stepWith("grapple");
      stepWith("corner", { x, z });
      while (b.mode === "whipped") stepWith();
      stepWith("punch");
      while (a.mode === "rush") stepWith();
      assert.equal(a.mode, "stun");
      assert.equal(canCover(m, a, b), false);
      while (a.mode === "stun") stepWith();
      assert.equal(canCover(m, a, b), true);
      assert.equal(b.mode, "down");
      assert.ok(Math.abs(b.x) < 4.5 && Math.abs(b.z) < 3.1);
      assert.ok(b.x * Math.sin(b.angle) + b.z * Math.cos(b.angle) > 0);
      // Skip the first frames as a busy phone might. The mat controls
      // are now eligible as well, but this drill still asks for the cover.
      while (b.mode==="down" && b.age<32) stepWith();
      const tip=guidance(m,a,{KeyE:"action"});
      assert.equal(tip.action,"Cover");
      assert.equal(tip.cue,"","keep the existing corner instruction visible");
      const mobile=touchAdvice(m,a,tip,{coach:"ACTION NOW · Cover the opponent"});
      assert.equal(mobile.word,"Cover");
      assert.ok(mobile.urgent);
      stepWith("action");
      for (let i = 0; i < 80 && !m.result; i++) stepWith();
      assert.ok(m.events.some((e) => e.type === "cover"));
      assert.equal(m.result?.method, "Drill complete");
    }
});

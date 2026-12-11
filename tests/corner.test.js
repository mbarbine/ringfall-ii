import test from "node:test";
import assert from "node:assert/strict";
import { CornerCoach } from "../edge/corner.js";
import { lessons, review } from "../src/corner.js";
import { createMatch, step } from "../src/simulation.js";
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
      return { response: "Tap Punch twice, then Kick." };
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

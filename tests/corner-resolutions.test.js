// tests/corner-resolutions.test.js
// The two corner resolutions the quality pass stopped on (plan B4(b) and
// B4(d)), built rules-39 tape-safe: each one triggers only in input/state
// space that previously produced no resolution.
//
// 1. Perch takedown — a rework of the collar reach (grapple_miss): a
//    grapple that would whiff against a perched climber in tie-up range
//    is tagged at the press and converts the whiff's own expiry into the
//    takedown. The climber's answers are the ones they already have:
//    dive, climb down, or let the perch expire — any of them before the
//    reach resolves leaves the plain whiff exactly as it was.
// 2. Miss-both (checked rush) — a dodge press mid-rush, dead input in
//    every earlier state, checks the rush while canCheckRush leaves room
//    to stop: no pad contact, no crash cost, no damage, one record with
//    outcome "miss" beside the splash's "hit" and the crash's "slip".
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step, canCheckRush, canSlip } from "../src/simulation.js";

const VENUES = ["dome", "turkey_dome"];
const CORNERS = [[5.5, 4.0], [5.5, -4.0], [-5.5, 4.0], [-5.5, -4.0]];
// Unit vector from a corner toward ring centre, and the corner-challenge
// rush station 1.0 along it (the cpu-brain station the reach starts from).
const inward = ([cx, cz]) => {
  const len = Math.hypot(cx, cz);
  return [-cx / len, -cz / len];
};
const station = ([cx, cz], dist) => {
  const [ux, uz] = inward([cx, cz]);
  return [cx + ux * dist, cz + uz * dist];
};
const cmds = (seat, cmd) => ({ 0: seat === 0 ? cmd : {}, 1: seat === 1 ? cmd : {} });

function perchSetup({ venue = "dome", corner = [5.5, 4.0], seat = 0, chalDist = 1.0 } = {}) {
  const m = createMatch({ mode: "singles", venue, ids: ["chad", "dale"] });
  const climber = m.players[seat], chal = m.players[1 - seat];
  climber.x = corner[0]; climber.z = corner[1];
  const [px, pz] = station(corner, chalDist);
  chal.x = px; chal.z = pz;
  chal.angle = Math.atan2(climber.x - chal.x, climber.z - chal.z);
  step(m, cmds(seat, { act: "action" }));
  assert.equal(climber.mode, "perched", "climber perched");
  return { m, climber, chal, seat, corner };
}
function settle(m, seat, ticks) {
  for (let i = 0; i < ticks; i++) step(m, { 0: {}, 1: {} });
}
function collect(m, ticks, cmdAt = () => ({ 0: {}, 1: {} })) {
  const seen = new Set(); const out = [];
  for (let i = 0; i < ticks; i++) {
    step(m, cmdAt(i));
    for (const e of m.events) if (!seen.has(e.n)) { seen.add(e.n); out.push(e); }
  }
  return out;
}
const ofType = (evs, type) => evs.filter((e) => e.type === type);

// ---------- perch takedown: the authority matrix ----------

for (const venue of VENUES) for (const corner of CORNERS) for (const seat of [0, 1]) {
  test(`takedown resolves once: ${venue} corner ${corner} climber seat ${seat}`, () => {
    const { m, climber, seat: s } = perchSetup({ venue, corner, seat });
    settle(m, s, 30);
    step(m, cmds(1 - s, { act: "grapple" }));
    const t0 = m.tick;
    // Step to the resolution tick itself: the corner landing is the
    // fall's own record and is consumed by the landing that follows.
    const evs = [];
    let landing = null;
    for (let i = 0; i < 40 && !landing; i++) {
      step(m, { 0: {}, 1: {} });
      for (const e of m.events) if (!evs.includes(e)) evs.push(e);
      if (ofType(evs, "perch-takedown").length) landing = climber.cornerLanding;
    }
    const td = ofType(evs, "perch-takedown");
    assert.equal(td.length, 1, "exactly one takedown");
    assert.equal(td[0].t, t0 + 18, "resolves on the whiff's own expiry tick");
    assert.deepEqual(
      { kind: td[0].contact.kind, surface: td[0].contact.surface, outcome: td[0].contact.outcome },
      { kind: "takedown", surface: "rope", outcome: "takedown" });
    assert.equal(td[0].contact.x, corner[0]);
    assert.equal(td[0].contact.z, corner[1]);
    assert.equal(climber.mode, "down");
    assert.equal(climber.landed, true);
    assert.equal(climber.falls, 1);
    assert.equal(climber.hp, 100, "a takedown costs a fall, never HP (catch precedent)");
    assert.ok(landing, "the way off is carried like the splash victim's");
    assert.ok(landing.dx * corner[0] < 0, "falls inward on x");
    assert.ok(landing.dz * corner[1] < 0, "falls inward on z");
  });
}

test("takedown covers the interrupted climb (reach pressed during the ascent)", () => {
  const { m, climber, seat } = perchSetup({});
  // The perch presents its first ticks as the climb; a reach pressed two
  // ticks after the climb press resolves while the climber is still low.
  step(m, { 0: {}, 1: {} });
  step(m, cmds(1 - seat, { act: "grapple" }));
  const evs = collect(m, 40);
  assert.equal(ofType(evs, "perch-takedown").length, 1);
  assert.equal(climber.mode, "down");
});

test("takedown window: the climber's own options beat the reach", () => {
  // Dive out from under it.
  {
    const { m, climber, seat } = perchSetup({});
    settle(m, seat, 30);
    step(m, cmds(1 - seat, { act: "grapple" }));
    const t0 = m.tick;
    settle(m, seat, 8);
    step(m, cmds(seat, { act: "jump" }));
    const evs = collect(m, 40);
    assert.equal(ofType(evs, "perch-takedown").length, 0);
    assert.equal(ofType(evs, "miss").length, 1, "the reach falls back to the plain whiff");
    assert.equal(ofType(evs, "miss")[0].t, t0 + 18);
    assert.equal(climber.falls, 0);
  }
  // Climb down from under it.
  {
    const { m, climber, seat } = perchSetup({});
    settle(m, seat, 30);
    step(m, cmds(1 - seat, { act: "grapple" }));
    settle(m, seat, 8);
    step(m, cmds(seat, { act: "action" }));
    const evs = collect(m, 40);
    assert.equal(ofType(evs, "perch-takedown").length, 0);
    assert.equal(climber.mode, "ready");
  }
  // Last legal escape: a dive pressed one tick before the resolution
  // tick still beats it, from either seat.
  for (const seat of [0, 1]) {
    const { m, climber, seat: s } = perchSetup({ seat });
    settle(m, s, 30);
    step(m, cmds(1 - s, { act: "grapple" }));
    settle(m, s, 16);
    step(m, cmds(s, { act: "jump" }));
    const evs = collect(m, 40);
    assert.equal(ofType(evs, "perch-takedown").length, 0, `seat ${s} escapes at +17`);
    assert.equal(climber.falls, 0);
  }
  // The 210-tick perch expiry is an escape too: a reach pressed at perch
  // age ~198 resolves after the climber has already come down.
  {
    const { m, climber, seat } = perchSetup({});
    settle(m, seat, 196);
    step(m, cmds(1 - seat, { act: "grapple" }));
    const evs = collect(m, 40);
    assert.equal(ofType(evs, "perch-takedown").length, 0);
    assert.equal(climber.falls, 0);
  }
});

test("takedown range: inside the whiff's own 1.4, never beyond it", () => {
  const inside = perchSetup({ chalDist: 1.39 });
  settle(inside.m, inside.seat, 30);
  step(inside.m, cmds(1 - inside.seat, { act: "grapple" }));
  assert.equal(ofType(collect(inside.m, 40), "perch-takedown").length, 1, "1.39 connects");
  const outside = perchSetup({ chalDist: 1.6 });
  settle(outside.m, outside.seat, 30);
  step(outside.m, cmds(1 - outside.seat, { act: "grapple" }));
  const evs = collect(outside.m, 40);
  assert.equal(ofType(evs, "perch-takedown").length, 0, "1.60 is a plain whiff");
  assert.equal(outside.climber.mode, "perched");
});

test("takedown off-axis: a reach from beside the post still finds the hold", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [climber, chal] = m.players;
  climber.x = 5.5; climber.z = 4.0;
  const [ux, uz] = inward([5.5, 4.0]);
  chal.x = 5.5 + ux * 1.0 - uz * 0.55; // 1.0 in, half a step sideways
  chal.z = 4.0 + uz * 1.0 + ux * 0.55;
  chal.angle = Math.atan2(climber.x - chal.x, climber.z - chal.z);
  step(m, { 0: { act: "action" }, 1: {} });
  settle(m, 0, 30);
  step(m, { 0: {}, 1: { act: "grapple" } });
  assert.equal(ofType(collect(m, 40), "perch-takedown").length, 1);
});

test("takedown needs a perch: a reach at a climber who already dove is a plain whiff", () => {
  const { m, climber, seat } = perchSetup({});
  settle(m, seat, 30);
  step(m, cmds(seat, { act: "jump" }));
  settle(m, seat, 3);
  step(m, cmds(1 - seat, { act: "grapple" }));
  const evs = collect(m, 60);
  assert.equal(ofType(evs, "perch-takedown").length, 0);
});

test("repeated reach presses cannot double-resolve the takedown", () => {
  const { m, climber, seat } = perchSetup({});
  settle(m, seat, 30);
  const evs = collect(m, 90, () => cmds(1 - seat, { act: "grapple" }));
  assert.equal(ofType(evs, "perch-takedown").length, 1);
  assert.equal(climber.falls, 1);
});

test("takedown from a human-style approach: walk to the station, then reach", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [climber, chal] = m.players;
  climber.x = 5.5; climber.z = 4.0; chal.x = 0; chal.z = 0;
  step(m, { 0: { act: "action" }, 1: {} });
  const [tx, tz] = station([5.5, 4.0], 1.0);
  let pressed = false;
  const evs = collect(m, 200, () => {
    if (pressed) return { 0: {}, 1: {} };
    const dx = tx - chal.x, dz = tz - chal.z, d = Math.hypot(dx, dz);
    if (d <= 0.25) { pressed = true; return { 0: {}, 1: { act: "grapple" } }; }
    return { 0: {}, 1: { x: dx / d, z: dz / d } };
  });
  assert.equal(ofType(evs, "perch-takedown").length, 1);
  assert.equal(climber.falls, 1);
});

test("the CPU produces the takedown through its own corner challenge", () => {
  // The challenger's seat is never commanded: the CPU (brain + classic
  // bot) owns it, exactly as in a human-vs-CPU match. In both pinned
  // matches the brain draws the rush station and the bot's own grapple —
  // never a brain-originated act (F7) — produces the takedown. (Other
  // draws bait or back out, and some rush draws end in strikes or a
  // tie-up instead: the station makes the takedown reachable, not
  // scripted.)
  for (const [seat, seed] of [[0, undefined], [1, 9]]) {
    const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"],
      ...(seed ? { seed } : {}) });
    const climber = m.players[seat], chal = m.players[1 - seat];
    climber.x = 5.5; climber.z = 4.0; chal.x = 0; chal.z = 0;
    step(m, { [seat]: { act: "action" } });
    let plan = null, td = 0;
    const seen = new Set();
    for (let i = 0; i < 211; i++) {
      step(m, { [seat]: {} });
      plan ??= chal.cpuBrain?.cornerPlan ?? null;
      for (const e of m.events) if (!seen.has(e.n)) { seen.add(e.n); if (e.type === "perch-takedown") td++; }
    }
    assert.equal(plan?.station, 0, "the brain took the rush station");
    assert.equal(td, 1, `CPU seat ${1 - seat} takes the perch down exactly once`);
    assert.equal(climber.falls, 1);
  }
});

test("rules 38 has no takedown: the same reach is the historical whiff", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"], rules: 38 });
  const [climber, chal] = m.players;
  climber.x = 5.5; climber.z = 4.0;
  const [px, pz] = station([5.5, 4.0], 1.0);
  chal.x = px; chal.z = pz;
  step(m, { 0: { act: "action" }, 1: {} });
  settle(m, 0, 30);
  step(m, { 0: {}, 1: { act: "grapple" } });
  const evs = collect(m, 40);
  assert.equal(ofType(evs, "perch-takedown").length, 0);
  assert.equal(climber.mode, "perched");
});

// ---------- the first-playable milestone's fourth leg, one corner ----------

for (const seat of [0, 1]) {
  test(`milestone corner, climber seat ${seat}: dive / takedown / baited miss / descent`, () => {
    // Clean dive onto the challenger waiting at the station.
    {
      const { m, climber, chal, seat: s } = perchSetup({ seat });
      settle(m, s, 30);
      step(m, cmds(s, { act: "jump" }));
      const evs = collect(m, 70);
      const hit = ofType(evs, "dive-hit");
      assert.equal(hit.length, 1, "clean dive connects");
      assert.equal(hit[0].contact.outcome, "hit");
      assert.ok(chal.hp < 100);
    }
    // Takedown (the leg this build proves).
    {
      const { m, climber, seat: s } = perchSetup({ seat });
      settle(m, s, 30);
      step(m, cmds(1 - s, { act: "grapple" }));
      const evs = collect(m, 40);
      assert.equal(ofType(evs, "perch-takedown").length, 1, "visible takedown off the perch");
      assert.equal(climber.mode, "down");
    }
    // Baited miss: the challenger shows at the bait station, steps off
    // the dive's committed line, and the dive lands empty.
    {
      const { m, climber, chal, seat: s } = perchSetup({ seat, chalDist: 2.2 });
      settle(m, s, 30);
      const evs = collect(m, 70, (i) =>
        i === 0 ? { 0: s === 0 ? { act: "jump" } : { x: 0.59, z: -0.81 },
                    1: s === 1 ? { act: "jump" } : { x: 0.59, z: -0.81 } }
                 : cmds(1 - s, { x: 0.59, z: -0.81 }));
      const miss = ofType(evs, "dive-miss");
      assert.equal(miss.length, 1, "the baited dive lands empty");
      assert.equal(miss[0].contact.outcome, "evaded");
      assert.ok(Number.isFinite(miss[0].contact.x) && Number.isFinite(miss[0].contact.z),
        "the miss record names the landing point");
      assert.equal(chal.hp, 100);
    }
    // Safe descent.
    {
      const { m, climber, chal, seat: s } = perchSetup({ seat });
      settle(m, s, 30);
      step(m, cmds(s, { act: "action" }));
      const evs = collect(m, 10);
      assert.equal(climber.mode, "ready");
      assert.equal(ofType(evs, "perch-takedown").length + ofType(evs, "dive-miss").length, 0);
      assert.equal(climber.hp, 100); assert.equal(chal.hp, 100);
    }
  });
}

// ---------- miss-both: the checked rush ----------

function rushSetup({ venue = "dome", corner = [5.5, 4.0], seat = 0, range = 4.88 } = {}) {
  const m = createMatch({ mode: "singles", venue, ids: ["chad", "dale"] });
  const atk = m.players[seat], vic = m.players[1 - seat];
  vic.x = corner[0]; vic.z = corner[1];
  vic.mode = "cornered"; vic.duration = 138; vic.age = 0; vic.target = seat;
  vic.angle = Math.atan2(-corner[0], -corner[1]);
  const [ax, az] = station(corner, range);
  atk.x = ax; atk.z = az;
  atk.angle = Math.atan2(vic.x - atk.x, vic.z - atk.z);
  step(m, cmds(seat, { act: "punch" }));
  assert.equal(atk.mode, "rush", "the corner rush is away");
  return { m, atk, vic, seat, corner, dur: atk.duration };
}
// Step a rush, pressing dodge for the attacker on the step where their
// observed age equals pressAge (the press is heard at act-age pressAge+1).
function runRush(m, seat, atk, { pressAge = null, victimSlipAt = null, ticks = 160 } = {}) {
  const seen = new Set(); const out = [];
  for (let i = 0; i < ticks; i++) {
    const cmd = { 0: {}, 1: {} };
    if (pressAge != null && atk.mode === "rush" && atk.age === pressAge) cmd[seat] = { act: "dodge" };
    if (victimSlipAt != null && atk.mode === "rush" && atk.duration - atk.age === victimSlipAt)
      cmd[1 - seat] = { act: "dodge" };
    step(m, cmd);
    for (const e of m.events) if (!seen.has(e.n)) { seen.add(e.n); out.push(e); }
    if (atk.mode !== "rush" && i > 5) break;
  }
  return out;
}

for (const venue of VENUES) for (const corner of CORNERS) for (const seat of [0, 1]) {
  test(`checked rush is a clean miss: ${venue} corner ${corner} attacker seat ${seat}`, () => {
    const { m, atk, vic, seat: s, corner: c } = rushSetup({ venue, corner, seat });
    const evs = runRush(m, s, atk, { pressAge: 19 });
    const check = ofType(evs, "rush-check");
    assert.equal(check.length, 1, "exactly one checked resolution");
    assert.deepEqual(
      { kind: check[0].contact.kind, surface: check[0].contact.surface, outcome: check[0].contact.outcome },
      { kind: "splash", surface: "mat", outcome: "miss" });
    assert.equal(ofType(evs, "splash").length + ofType(evs, "pad-crash").length, 0,
      "no pad was ever reached");
    assert.equal(atk.hp, 100, "no crash penalty");
    assert.equal(atk.poise, 100);
    assert.equal(vic.hp, 100, "nobody is damaged");
    assert.notEqual(vic.mode, "down");
    assert.ok(Math.hypot(atk.x - c[0], atk.z - c[1]) > 1.0, "stops short of the corner");
    assert.equal(atk.mode, "stun");
  });
}

test("canCheckRush pins the window the slip leaves open", () => {
  assert.equal(canCheckRush({ mode: "rush", age: 7, duration: 57 }), true, "first legal tick");
  assert.equal(canCheckRush({ mode: "rush", age: 6, duration: 57 }), false, "still launching");
  assert.equal(canCheckRush({ mode: "rush", age: 34, duration: 57 }), true, "23 remaining");
  assert.equal(canCheckRush({ mode: "rush", age: 35, duration: 57 }), false, "22 remaining: committed");
  assert.equal(canCheckRush({ mode: "ready", age: 20, duration: 57 }), false);
  assert.equal(canCheckRush(null), false);
  // The two windows partition the rush: wherever the defender can slip,
  // the attacker can no longer check, and vice versa.
  for (let age = 0; age <= 57; age++) {
    const r = { mode: "rush", age, duration: 57 };
    assert.ok(!(canCheckRush(r) && canSlip(r)), `no overlap at age ${age}`);
  }
});

test("checked-rush window edges resolve like every other window", () => {
  // Act-age 6 (pressed at observed age 5): too early, the rush runs on.
  {
    const { m, atk, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, { pressAge: 5 });
    assert.equal(ofType(evs, "rush-check").length, 0);
    assert.equal(ofType(evs, "splash")[0]?.contact.outcome, "hit");
  }
  // Act-age 7 (pressed at observed age 6): first legal tick.
  {
    const { m, atk, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, { pressAge: 6 });
    assert.equal(ofType(evs, "rush-check").length, 1);
  }
  // Long rush (duration 104): last legal at 23 remaining, committed at 22.
  {
    const { m, atk, seat } = rushSetup({ range: 10 });
    assert.equal(atk.duration, 104);
    const evs = runRush(m, seat, atk, { pressAge: 80 }); // heard at 81, 23 left
    assert.equal(ofType(evs, "rush-check").length, 1, "23 remaining still checks");
  }
  {
    const { m, atk, seat } = rushSetup({ range: 10 });
    const evs = runRush(m, seat, atk, { pressAge: 81 }); // heard at 82, 22 left
    assert.equal(ofType(evs, "rush-check").length, 0, "22 remaining is committed");
    assert.equal(ofType(evs, "splash")[0]?.contact.outcome, "hit");
  }
});

test("miss-both discriminates from hit-wrestler and hit-pad on the same record", () => {
  // Victim stays: splash, outcome "hit", victim damaged.
  {
    const { m, atk, vic, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, {});
    assert.equal(ofType(evs, "splash")[0]?.contact.outcome, "hit");
    assert.ok(vic.hp < 100);
  }
  // Victim slips late: pad-crash, outcome "slip", attacker pays the crash.
  {
    const { m, atk, vic, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, { victimSlipAt: 15 });
    assert.equal(ofType(evs, "pad-crash")[0]?.contact.outcome, "slip");
    assert.equal(atk.hp, 96, "the crash still costs what it always cost");
    assert.equal(atk.poise, 78);
    assert.equal(vic.hp, 100);
  }
  // Attacker checks: outcome "miss", nobody pays anything.
  {
    const { m, atk, vic, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, { pressAge: 19 });
    assert.equal(ofType(evs, "rush-check")[0]?.contact.outcome, "miss");
    assert.equal(atk.hp, 100); assert.equal(vic.hp, 100);
  }
  // A checked rush cannot be slipped into a crash: the defender's dodge
  // lands during the attacker's slide (remaining 20 is inside the slip
  // window) and still meets no arrival — the check already owns it.
  {
    const { m, atk, vic, seat } = rushSetup({});
    const evs = runRush(m, seat, atk, { pressAge: 26, victimSlipAt: 20 });
    assert.equal(ofType(evs, "rush-check").length, 1);
    assert.equal(ofType(evs, "pad-crash").length, 0);
    assert.equal(vic.hp, 100);
  }
});

test("repeated dodge presses through the check resolve exactly once", () => {
  const { m, atk, seat } = rushSetup({});
  const seen = new Set(); let checks = 0;
  for (let i = 0; i < 160; i++) {
    step(m, cmds(seat, { act: "dodge" }));
    for (const e of m.events) if (!seen.has(e.n)) { seen.add(e.n); if (e.type === "rush-check") checks++; }
    if (atk.mode !== "rush" && i > 20) break;
  }
  assert.equal(checks, 1);
});

test("rules 38 has no checked rush: a mid-rush dodge is the historical dead press", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"], rules: 38 });
  const [atk, vic] = m.players;
  vic.x = 5.5; vic.z = 4.0;
  vic.mode = "cornered"; vic.duration = 138; vic.age = 0; vic.target = 0;
  vic.angle = Math.atan2(-5.5, -4.0);
  const [ax, az] = station([5.5, 4.0], 4.88);
  atk.x = ax; atk.z = az;
  atk.angle = Math.atan2(vic.x - atk.x, vic.z - atk.z);
  step(m, { 0: { act: "punch" }, 1: {} });
  assert.equal(atk.mode, "rush");
  const evs = runRush(m, 0, atk, { pressAge: 19 });
  assert.equal(ofType(evs, "rush-check").length, 0);
  assert.equal(ofType(evs, "splash").length, 1, "the rush still arrives as it always did");
  assert.ok(vic.hp < 100, "and the cornered wrestler still pays for it");
});

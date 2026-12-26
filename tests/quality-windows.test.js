// tests/quality-windows.test.js
// The slip and crossing windows, pinned at their current baseline
// BEFORE any tuning: first and last legal ticks, one press earning at
// most one follow-up, and every cancellation route. These are the
// numbers the quality plan promises not to move silently.
import test from "node:test";
import assert from "node:assert/strict";
import { canWriggle } from "../src/carry.js";
import {
  releaseRopeFollowup,
  pendingRopeFollowup,
  clearRopeFollowup,
} from "../src/local-rope-followup.js";

test("slip window baseline: first legal age 20, last 37, period 75", () => {
  assert.equal(canWriggle(19), false);
  assert.equal(canWriggle(20), true, "first legal tick");
  assert.equal(canWriggle(37), true, "last legal tick of the first window");
  assert.equal(canWriggle(38), false);
  assert.equal(canWriggle(94), false, "(94-20) % 75 = 74, still closed");
  assert.equal(canWriggle(95), true, "second window opens");
  assert.equal(canWriggle(112), true, "second window's last legal tick");
  assert.equal(canWriggle(113), false);
  assert.equal(canWriggle(170), true, "third window opens on the same period");
});

function fakeMatch(tick = 100, extra = {}) {
  return {
    version: 39, phase: "live", options: { mode: "singles" },
    pin: null, lock: null, standCount: null, intermission: null,
    result: null, tick, ...extra,
  };
}
// A fighter crossing the ropes (ring-in) with `left` ticks remaining.
function crosser(left, extra = {}) {
  return {
    slot: 0, mode: "ring-in", duration: 50, age: 50 - left,
    actionInstance: 7, outside: true, eliminated: false, ...extra,
  };
}
// For ring-in the target must be on the inside (the floor side).
const insideTarget = (extra = {}) => ({ slot: 1, mode: "ready", outside: false, eliminated: false, ...extra });
const press = (act = "punch", pressId = 1) => ({ act, pressId, x: 0, z: 0 });

test("crossing window baseline: a press is held at left=10 and left=1, never at left=11", () => {
  for (const left of [10, 1]) {
    const m = fakeMatch(), f = crosser(left), p = insideTarget();
    const out = releaseRopeFollowup(m, f, p, press());
    assert.equal(out.act, null, `left=${left}: the press is held, not dispatched`);
    assert.equal(pendingRopeFollowup(m, f), "punch");
    clearRopeFollowup(m);
  }
  const m = fakeMatch(), f = crosser(11), p = insideTarget();
  const out = releaseRopeFollowup(m, f, p, press());
  assert.equal(out.act, "punch", "left=11 is outside the window: the press dispatches now");
  assert.equal(pendingRopeFollowup(m, f), null);
});

test("one press earns at most one follow-up, fired on the recovery tick", () => {
  const m = fakeMatch(100), f = crosser(6), p = insideTarget();
  releaseRopeFollowup(m, f, p, press("punch", 42));
  // The crossing completes: ready, age 0, next action instance, same side.
  const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
  m.tick = 105;
  const fired = releaseRopeFollowup(m, landed, p, {});
  assert.equal(fired.act, "punch");
  assert.equal(fired.pressId, 42, "the follow-up is the same press, not a new one");
  const again = releaseRopeFollowup(m, landed, p, {});
  assert.equal(again.act ?? null, null, "a second dispatch never happens");
});

test("guard and a neutral stick each cancel the held press", () => {
  for (const cancel of [{ guard: true }, { neutral: true }]) {
    const m = fakeMatch(), f = crosser(6), p = insideTarget();
    releaseRopeFollowup(m, f, p, press());
    assert.equal(pendingRopeFollowup(m, f), "punch");
    releaseRopeFollowup(m, f, p, { ...cancel });
    assert.equal(pendingRopeFollowup(m, f), null);
    const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
    assert.equal(releaseRopeFollowup(m, landed, p, {}).act ?? null, null, "nothing fires after the cancel");
  }
});

test("ordinary replacement candidates preserve both deliberate strike edges in order", () => {
  const m = fakeMatch(), f = crosser(8), p = insideTarget();
  const a = press("punch", 1), b = press("kick", 2);
  assert.equal(releaseRopeFollowup(m, f, p, a).act, null);
  m.tick++; f.age++;
  assert.equal(releaseRopeFollowup(m, f, p, b).act, null);
  assert.equal(pendingRopeFollowup(m, f), "punch");
  const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
  m.tick = 108;
  assert.deepEqual(releaseRopeFollowup(m, landed, p, {}), a);
  assert.equal(pendingRopeFollowup(m, landed), "kick");
  m.tick++;
  Object.assign(landed, { mode: "attack", age: 1, actionInstance: 9 });
  assert.deepEqual(releaseRopeFollowup(m, landed, p, {}), b);
  assert.equal(releaseRopeFollowup(m, landed, p, {}).act ?? null, null);
});

test("a contextual grapple replaces the held punch, never doubles it", () => {
  const m = fakeMatch(), f = crosser(8), p = insideTarget();
  const events = [];
  const note = (cmd, status, reason) => events.push([cmd.pressId, status, reason]);
  releaseRopeFollowup(m, f, p, press("punch", 1), note);
  m.tick++; f.age++;
  const out = releaseRopeFollowup(m, f, p, press("grapple", 2), note);
  assert.equal(out.act, null, "the replacement is itself inside the window, so it is held");
  assert.equal(pendingRopeFollowup(m, f), "grapple");
  const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
  m.tick = 108;
  const fired = releaseRopeFollowup(m, landed, p, {});
  assert.equal(fired.act, "grapple");
  assert.equal(fired.pressId, 2);
  assert.equal(releaseRopeFollowup(m, landed, p, {}).act ?? null, null);
  assert.deepEqual(events, [[1,"queued","rope-crossing"],[1,"canceled","replaced"],[2,"queued","rope-crossing"],[2,"dispatched",undefined]]);
});

test("target loss and a side change cancel without firing", () => {
  for (const spoil of [{ eliminated: true }, { outside: true }]) {
    const m = fakeMatch(), f = crosser(6), p = insideTarget();
    releaseRopeFollowup(m, f, p, press());
    const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
    const out = releaseRopeFollowup(m, landed, insideTarget(spoil), {});
    assert.equal(out.act ?? null, null);
    assert.equal(pendingRopeFollowup(m, f), null);
  }
});

test("no stale attack fires after the follow-up deadline", () => {
  const m = fakeMatch(100), f = crosser(6), p = insideTarget();
  releaseRopeFollowup(m, f, p, press());
  const landed = { ...f, mode: "ready", age: 0, duration: 0, actionInstance: 8, outside: false };
  m.tick = 100 + 6 + 2; // entry.until was tick + left + 1 = 107
  const out = releaseRopeFollowup(m, landed, p, {});
  assert.equal(out.act ?? null, null, "past the deadline the press is gone, not late");
});

test("only strike-class presses hold, and only at the current rules", () => {
  const m = fakeMatch(), f = crosser(6), p = insideTarget();
  const out = releaseRopeFollowup(m, f, p, press("taunt", 9));
  assert.equal(out.act, "taunt", "a non-strike press is never held");
  assert.equal(pendingRopeFollowup(m, f), null);
  const old = fakeMatch(100, { version: 38 });
  const outOld = releaseRopeFollowup(old, f, p, press());
  assert.equal(outOld.act, "punch", "rules before 39 dispatch immediately");
});

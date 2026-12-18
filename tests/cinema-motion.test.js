import assert from "node:assert/strict";
import test from "node:test";
import {turnPose} from "../src/drive-pose.js";
import {crashScale, settleTicks} from "../src/articulated-response.js";

// Turning-kick follow-through (rules 39): the sway is zero at both ends
// of the finish, so contact and rest poses are the released poses; only
// the travel between them changes. Older rules are byte-identical.
test("turn pose follow-through is gated to rules 39 and vanishes at the ends", () => {
  const id = "spinning_roundhouse";
  for (const out of [0, 1]) {
    assert.deepEqual(turnPose(id, 1, .5, out, 1.2, 39), turnPose(id, 1, .5, out, 1.2, 38));
    assert.deepEqual(turnPose(id, 1, .5, out, 1.2), turnPose(id, 1, .5, out, 1.2, 38));
  }
  const mid39 = turnPose(id, 1, .5, .161, 1.2, 39);
  const mid38 = turnPose(id, 1, .5, .161, 1.2, 38);
  assert.ok(Math.abs((mid39.yaw - mid38.yaw) - .07) < .01, "peak sway adds ~0.07 rad of yaw");
  assert.ok(Math.abs((mid39.sight - mid38.sight) - .05) < .01, "sight tracks the sway");
  assert.equal(mid39.pitch, mid38.pitch);
  assert.equal(mid39.lift, mid38.lift);
  const left39 = turnPose(id, -1, .5, .161, 1.2, 39);
  const left38 = turnPose(id, -1, .5, .161, 1.2, 38);
  assert.ok(Math.abs((left39.yaw - left38.yaw) + .07) < .01, "sway mirrors with the side");
});

// Crash weighting (rules 39): longer flights land harder within a hard
// cap; heavy downed landings settle 18 ticks longer. All other versions
// are the identity.
test("crash scale and settle ticks are bounded and gated", () => {
  assert.equal(crashScale(38, 200), 1);
  assert.equal(crashScale(39, 40), 1);
  assert.equal(crashScale(39, 20), 1);
  assert.ok(Math.abs(crashScale(39, 62) - 1.2) < 1e-12);
  assert.equal(crashScale(39, 84), 1.4);
  assert.equal(crashScale(39, 400), 1.4);
  assert.equal(settleTicks(39, true, 1.1), 18);
  assert.equal(settleTicks(39, true, 1.09), 0);
  assert.equal(settleTicks(39, false, 1.75), 0);
  assert.equal(settleTicks(38, true, 1.75), 0);
});

// tests/strike-timing.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { Input } from "../src/input.js";
import { StrikeTiming } from "../src/strike-timing.js";
import { createMatch, step } from "../src/simulation.js";

const punch = { act: "punch", x: 1 };
function drill(range, guard = false, rules) {
  const match = createMatch({ mode: "training", drill: "timing", rules });
  match.players[0].x = -range / 2;
  match.players[1].x = range / 2;
  const timing = new StrikeTiming();
  function advance(ticks, command = {}) {
    for (let i = 0; i < ticks; i++) {
      const cmd = i === 0 ? command : {};
      step(match, [cmd, { guard }]);
      timing.observe(match, cmd);
    }
  }
  return { match, timing, advance };
}

test("a blocked or missed hook cannot pad the contact stats", () => {
  const miss = drill(3);
  miss.advance(28, punch);
  assert.equal(miss.timing.misses, 1);
  assert.match(miss.timing.cue, /missed/);
  const guard = drill(1.1, true);
  guard.advance(14, punch);
  assert.match(guard.timing.cue, /blocked in 12 ticks/);
  assert.equal(guard.timing.summary(), "");
  assert.equal(guard.timing.misses, 0);
});

for (const rules of [7,8]) test("buffered punch timing includes recovery under rules "+rules, () => {
  const { match, timing, advance } = drill(2,false,rules);
  advance(33, punch);
  match.players[1].x = match.players[0].x + 1.1;
  advance(1, punch);
  assert.equal(match.players[0].buffer.act, "punch");
  advance(20);
  assert.deepEqual(timing.landed, [rules===7 ? 19 : 18]);
  assert.match(timing.summary(), rules===8 ? /18 ticks \(300 ms in game\)/ : /19 ticks \(317 ms in game\)/);
});

test("queued touches and simultaneous pad presses retain independent control snapshots", () => {
  const input = Object.create(Input.prototype);
  Object.assign(input, {
    held: new Set(), touches: new Map([[1, "left"], [2, "guard"]]),
    edges: [], padButtons: [],
  });
  const pad = { buttons: Array.from({ length: 12 }, () => ({ pressed: false })), axes: [0, 0] };
  const original = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
  Object.defineProperty(navigator, "getGamepads", { value: () => [pad], configurable: true });
  try {
    input.push("punch", performance.now());
    input.touches.clear();
    pad.axes[0] = 1;
    for (const i of [0, 1, 10]) pad.buttons[i].pressed = true;
    assert.deepEqual(input.sample(), { act: "punch", x: -1, z: 0, guard: true, run: false });
    pad.axes[0] = -1;
    pad.buttons[10].pressed = false;
    for (const act of ["punch", "kick"])
      assert.deepEqual(input.sample(), { act, x: 1, z: 0, guard: false, run: true });
    assert.deepEqual(input.sample(), { act: null, x: -1, z: 0, guard: false, run: false });
    assert.ok(Number.isFinite(input.queueMs));
  } finally {
    if (original) Object.defineProperty(navigator, "getGamepads", original);
    else delete navigator.getGamepads;
  }
});

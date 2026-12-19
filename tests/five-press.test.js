// tests/five-press.test.js
// The §9 five-press gate as a suite test: the same probe the CLI runs
// (tools/five-press.mjs), asserted per spacing. Five deliberate legal punch
// presses at 50/100/150/250 ms must close with five distinct starts, every
// press accounted by exactly one terminal receipt, and the receipt ledger
// must satisfy the combat contract's validator.
import test from "node:test";
import assert from "node:assert/strict";
import {
  fivePressScenario,
  ticksForMs,
  FIVE_PRESS_SPACINGS_MS,
} from "../tools/five-press.mjs";

for (const ms of FIVE_PRESS_SPACINGS_MS) {
  test(`five presses at ${ms} ms produce five distinct accountable starts`, () => {
    const s = fivePressScenario(ticksForMs(ms));
    assert.deepEqual(s.ledgerViolations, [], "the receipt ledger is contract-valid");
    for (const o of s.outcomes) {
      assert.equal(o.terminalCount, 1, `press ${o.pressId} closes exactly once`);
      assert.ok(
        o.status === "started" || o.reason != null,
        `press ${o.pressId} either starts or keeps its reason`,
      );
    }
    assert.equal(s.startedCount, 5, "every press starts");
    assert.equal(s.distinctStarts, 5, "no two presses share a start tick");
  });
}

test("the §9 spacings are the plan's four intervals in ticks", () => {
  assert.deepEqual(FIVE_PRESS_SPACINGS_MS, [50, 100, 150, 250]);
  assert.deepEqual(FIVE_PRESS_SPACINGS_MS.map(ticksForMs), [3, 6, 9, 15]);
});

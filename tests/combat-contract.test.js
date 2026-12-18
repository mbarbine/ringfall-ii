// tests/combat-contract.test.js
// The 0.6 Impact contract names the stages every press traverses and the
// invariants of the receipt ledger. These tests hold the contract to the
// machinery it describes: the queue limits are the command queue's own
// exports, and the ledgers validated here are produced by the real
// inputReceipt / cancelPresses paths and by a live rules 39 match.
import test from "node:test";
import assert from "node:assert/strict";
import {
  CONTRACT_STAGES,
  CONTRACT_STAGE_IDS,
  CONTRACT_QUEUE_LIMITS,
  RECEIPT_STATUSES,
  TERMINAL_RECEIPT_STATUSES,
  RECEIPT_LEDGER_LIMIT,
  stageForReceiptStatus,
  validateReceiptLedger,
  pressLifecycle,
} from "../src/combat-contract.js";
import {
  pressLimit,
  captureLimit,
  intentCaptureLimit,
  continuationLimit,
  inputReceipt,
  cancelPresses,
} from "../src/command-queue.js";
import { createMatch, step } from "../src/simulation.js";

test("the contract pipeline is the eight stages in order", () => {
  assert.deepEqual(CONTRACT_STAGE_IDS, [
    "capture", "interpret", "qualify", "commit",
    "anticipate", "contact", "react", "recover",
  ]);
  assert.deepEqual(pressLifecycle(), CONTRACT_STAGE_IDS);
  for (const stage of CONTRACT_STAGES) {
    assert.ok(stage.owner.length > 0, `${stage.id} names an owner`);
    assert.ok(stage.summary.length > 0, `${stage.id} has a summary`);
    assert.ok(stage.evidence.length > 0, `${stage.id} names its evidence`);
  }
});

test("contract queue limits are the command queue's own limits", () => {
  assert.equal(CONTRACT_QUEUE_LIMITS.pressLimit, pressLimit);
  assert.equal(CONTRACT_QUEUE_LIMITS.captureLimit, captureLimit);
  assert.equal(CONTRACT_QUEUE_LIMITS.intentCaptureLimit, intentCaptureLimit);
  assert.equal(CONTRACT_QUEUE_LIMITS.continuationLimit, continuationLimit);
});

test("every receipt status maps to a stage and terminals are a subset", () => {
  for (const status of RECEIPT_STATUSES)
    assert.ok(CONTRACT_STAGE_IDS.includes(stageForReceiptStatus(status)), status);
  for (const status of TERMINAL_RECEIPT_STATUSES)
    assert.ok(RECEIPT_STATUSES.includes(status), status);
  assert.equal(stageForReceiptStatus("vanished"), null);
});

const fighterWithLedger = () => ({ inputReceipts: [], inputReceiptSeq: 0, pendingPresses: [] });

test("receipts written by inputReceipt satisfy the ledger contract", () => {
  const f = fighterWithLedger();
  inputReceipt(f, 10, { pressId: 1, act: "punch", pressedAt: 10 }, "queued", "startup");
  inputReceipt(f, 12, { pressId: 1, act: "punch", pressedAt: 10 }, "started");
  assert.deepEqual(validateReceiptLedger(f.inputReceipts), []);
  // A second terminal receipt for a closed press returns the original and
  // does not append: one press, one accountable outcome.
  const before = f.inputReceipts.length;
  const again = inputReceipt(f, 13, { pressId: 1, act: "punch", pressedAt: 10 }, "rejected", "late");
  assert.equal(again.status, "started");
  assert.equal(f.inputReceipts.length, before);
  assert.deepEqual(validateReceiptLedger(f.inputReceipts), []);
});

test("cancelPresses closes queued presses with canceled receipts", () => {
  const f = fighterWithLedger();
  f.pendingPresses = [
    { command: { pressId: 7, act: "kick", pressedAt: 20 }, at: 20 },
    { command: { pressId: 8, act: "punch", pressedAt: 22 }, at: 22 },
  ];
  cancelPresses(f, 30, "interrupted");
  assert.equal(f.pendingPresses.length, 0);
  const canceled = f.inputReceipts.filter((r) => r.status === "canceled");
  assert.deepEqual(canceled.map((r) => r.pressId), [7, 8]);
  assert.deepEqual(validateReceiptLedger(f.inputReceipts), []);
});

test("the ledger stays within its bound under sustained input", () => {
  const f = fighterWithLedger();
  for (let id = 1; id <= 40; id++)
    inputReceipt(f, id, { pressId: id, act: "punch", pressedAt: id }, "started");
  assert.ok(f.inputReceipts.length <= RECEIPT_LEDGER_LIMIT);
  assert.deepEqual(validateReceiptLedger(f.inputReceipts), []);
});

test("the validator flags ledgers the machinery would never write", () => {
  const good = { seq: 1, tick: 1, pressedAt: 1, pressId: 1, act: "punch", status: "started" };
  assert.deepEqual(validateReceiptLedger([good]), []);
  // A press closed twice.
  assert.ok(validateReceiptLedger([good, { ...good, seq: 2, status: "rejected" }]).length > 0);
  // Sequence regression.
  assert.ok(validateReceiptLedger([good, { ...good, seq: 1, pressId: 2 }]).length > 0);
  // Unknown status.
  assert.ok(validateReceiptLedger([{ ...good, status: "lost" }]).length > 0);
  // Over the retained bound.
  const many = Array.from({ length: RECEIPT_LEDGER_LIMIT + 1 }, (_, i) => ({
    ...good, seq: i + 1, pressId: i + 1,
  }));
  assert.ok(validateReceiptLedger(many).length > 0);
});

test("a live rules 39 match produces a contract-valid receipt ledger", () => {
  const m = createMatch({ rules: 39, ids: ["chad", "dale"], seed: 7 });
  let press = 0;
  for (let t = 0; t < 600 && !m.result; t++) {
    const act = t % 37 === 0 ? ["punch", "kick", "grapple"][press % 3] : null;
    step(m, [act ? { act, pressId: ++press } : {}, {}]);
  }
  const f = m.players[0];
  assert.ok(f.inputReceipts.length > 0, "the match recorded receipts");
  assert.deepEqual(validateReceiptLedger(f.inputReceipts), []);
  const closed = f.inputReceipts.filter((r) => TERMINAL_RECEIPT_STATUSES.includes(r.status));
  assert.ok(closed.length > 0, "at least one press reached a terminal outcome");
});

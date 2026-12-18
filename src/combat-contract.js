// src/combat-contract.js
// The 0.6 Impact combat execution contract.
//
// Every combat action in Ringfall II is expected to traverse one pipeline:
// Capture -> Interpret -> Qualify -> Commit -> Anticipate -> Contact ->
// React -> Recover. This module formalises that pipeline as data and pure
// predicates over the existing rules 39 machinery. It is a contract layer
// only: it allocates no match state, mutates no fighter, reads no clock and
// is not yet called by the simulation loop. Wiring it into the loop is a
// separate, separately qualified step; this file exists so the stages, the
// receipt vocabulary and the ledger invariants have one authoritative
// statement that tests can hold the implementation to.
//
// The numbers below are not copies. The queue limits are re-exported from
// src/command-queue.js so the contract cannot silently drift from the
// machinery it describes.

import {
  pressLimit,
  captureLimit,
  intentCaptureLimit,
  continuationLimit,
} from "./command-queue.js";

export const CONTRACT_VERSION = 1;

// The eight stages, in order. `owner` names the existing module or function
// that performs the stage today; `evidence` names where a reader can verify
// that claim in this source tree.
export const CONTRACT_STAGES = Object.freeze([
  Object.freeze({
    id: "capture",
    name: "Capture",
    owner: "src/input.js device adapters; src/command-queue.js press identity",
    summary:
      "A physical press is registered once, with its direction and modifiers " +
      "held together. Rules 39 assigns a pressId (supplied by the client or " +
      "from the fighter's press serial) and stamps pressedAt; a duplicate " +
      "pressId is rejected rather than executed twice.",
    evidence: "continuationCommand in src/command-queue.js; initializeActions in src/action-state.js",
  }),
  Object.freeze({
    id: "interpret",
    name: "Interpret",
    owner: "src/intent-model.js beliefs; src/combat-intent.js neutral selection",
    summary:
      "The intended action, target and direction are determined from the " +
      "press and the visible state. Bounded Bayesian beliefs about the " +
      "opponent may rank neutral variants; an explicit button category and " +
      "a firm directional call always take precedence over inference.",
    evidence: "src/intent-model.js; runningPunch in src/combat-intent.js; repair plan section 6",
  }),
  Object.freeze({
    id: "qualify",
    name: "Qualify",
    owner: "src/command-queue.js continuation gates; src/league.js move registry",
    summary:
      "Distance, momentum, posture, target state, grip readiness and queue " +
      "capacity decide whether the press may proceed. A press that cannot " +
      "proceed is refused with a structured reason on its receipt; it is " +
      "never silently dropped and never converted into a different action.",
    evidence: "continuationCommand, gripActionAt in src/command-queue.js; moveAt in src/league.js",
  }),
  Object.freeze({
    id: "commit",
    name: "Commit",
    owner: "src/command-queue.js release window; src/action-state.js action instances",
    summary:
      "A qualified press is selected inside an explicit execution window " +
      "and becomes an action instance with its own identity and start tick. " +
      "Repeating a move never blends the previous instance's age into the " +
      "new one.",
    evidence: "continuationAt in src/command-queue.js; amendActionInstance in src/action-state.js",
  }),
  Object.freeze({
    id: "anticipate",
    name: "Anticipate",
    owner: "move metadata (anticipationDuration) in src/league.js; pose layer",
    summary:
      "Stance, limbs and weight transfer prepare the committed action. The " +
      "anticipation interval is authored per move and is part of its " +
      "timing contract, not a rendering afterthought.",
    evidence: "anticipationDuration in the move registry, src/league.js; repair plan section 5",
  }),
  Object.freeze({
    id: "contact",
    name: "Contact",
    owner: "src/contact.js resolution; match events",
    summary:
      "The interaction is resolved once, as an event with a stable identity: " +
      "participants, limb and side, contact point, and a hit, block or miss " +
      "outcome. Presentation consumes this record; it does not re-derive " +
      "what happened.",
    evidence: "src/contact.js; resolved-contact contract in repair plan section 4.1",
  }),
  Object.freeze({
    id: "react",
    name: "React",
    owner: "src/articulated-response.js; src/response.js; receipt ledger",
    summary:
      "Physical response, damage, audio and effects follow the contact " +
      "event. The press that caused the action receives its terminal " +
      "receipt here at the latest: every accepted press ends with exactly " +
      "one accountable outcome.",
    evidence: "inputReceipt in src/command-queue.js; src/articulated-response.js",
  }),
  Object.freeze({
    id: "recover",
    name: "Recover",
    owner: "src/command-queue.js continuation and cancellation paths",
    summary:
      "Control returns, or the next queued press is released inside its " +
      "own window. Guard, disengagement, incapacitation, target loss and " +
      "ownership changes cancel pending presses under declared rules, and " +
      "each cancellation is written to the ledger.",
    evidence: "takeBeat, cancelPresses in src/command-queue.js; repair plan section 6.3",
  }),
]);

export const CONTRACT_STAGE_IDS = Object.freeze(CONTRACT_STAGES.map((s) => s.id));

// Queue capacity, stated by the machinery itself. pressLimit bounds the
// historical startup queue, captureLimit the device capture tail,
// continuationLimit the rules 39 continuation queue, and intentCaptureLimit
// the documented ceiling a continuation may reach in a released state.
export const CONTRACT_QUEUE_LIMITS = Object.freeze({
  pressLimit,
  captureLimit,
  intentCaptureLimit,
  continuationLimit,
});

// Receipt vocabulary, mirroring inputReceipt in src/command-queue.js. A
// receipt is queued at most once per decision point; exactly one terminal
// status may close a pressId.
export const RECEIPT_STATUSES = Object.freeze(["queued", "started", "rejected", "canceled", "expired"]);
export const TERMINAL_RECEIPT_STATUSES = Object.freeze(["started", "rejected", "canceled", "expired"]);

// inputReceipt retains the newest 16 receipts per fighter (it appends after
// slicing to the last 15). The ledger is a bounded diagnostic, not a log.
export const RECEIPT_LEDGER_LIMIT = 16;

// Which stage a receipt status belongs to. Refusals happen at Qualify;
// expiry is a Qualify deadline lapsing before Commit; cancellation is the
// Recover stage's declared interruption path.
const STAGE_BY_RECEIPT_STATUS = Object.freeze({
  queued: "qualify",
  started: "commit",
  rejected: "qualify",
  expired: "qualify",
  canceled: "recover",
});

export function stageForReceiptStatus(status) {
  return STAGE_BY_RECEIPT_STATUS[status] ?? null;
}

// Validate a fighter's receipt ledger against the contract. Pure: pass the
// receipts array (f.inputReceipts), get back every violation found. An
// empty violations list means the ledger satisfies the contract; it does
// not by itself prove the match was fair or the motion readable.
export function validateReceiptLedger(receipts) {
  const violations = [];
  if (!Array.isArray(receipts)) return ["ledger is not an array"];
  if (receipts.length > RECEIPT_LEDGER_LIMIT)
    violations.push(`ledger holds ${receipts.length} receipts; limit is ${RECEIPT_LEDGER_LIMIT}`);
  const closedPresses = new Set();
  let previousSeq = 0;
  receipts.forEach((receipt, index) => {
    const where = `receipt ${index}`;
    if (!receipt || typeof receipt !== "object") {
      violations.push(`${where} is not an object`);
      return;
    }
    if (!RECEIPT_STATUSES.includes(receipt.status))
      violations.push(`${where} has unknown status ${JSON.stringify(receipt.status)}`);
    if (!Number.isFinite(receipt.seq) || receipt.seq <= previousSeq)
      violations.push(`${where} seq ${receipt.seq} does not follow ${previousSeq}`);
    if (Number.isFinite(receipt.seq)) previousSeq = receipt.seq;
    if (!Number.isFinite(receipt.tick) || !Number.isFinite(receipt.pressedAt))
      violations.push(`${where} lacks a finite tick or pressedAt`);
    if (receipt.act == null) violations.push(`${where} lacks an act`);
    if (receipt.pressId != null && TERMINAL_RECEIPT_STATUSES.includes(receipt.status)) {
      if (closedPresses.has(receipt.pressId))
        violations.push(`${where} closes press ${receipt.pressId} a second time`);
      closedPresses.add(receipt.pressId);
    }
  });
  return violations;
}

// The stages a single press traverses, in order, for diagnostics and
// documentation. Every press passes Capture, Interpret and Qualify; only a
// qualified press continues through Commit to Recover.
export function pressLifecycle() {
  return CONTRACT_STAGE_IDS;
}

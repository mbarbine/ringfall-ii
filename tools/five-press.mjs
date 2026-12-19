// tools/five-press.mjs
// The §9 five-press instrument: five deliberate, legal punch presses at a
// fixed spacing must produce five distinct, accountable starts — the Phase 1
// acceptance in the Unleashed plan ("five rapidly entered punches produce a
// coherent exchange with accountable input outcomes — not five identical
// loops or unexplained missing commands").
//
// The probe drives the real simulation (createMatch/step at rules 39) with
// explicit pressIds and reads the outcome from the fighter's receipt ledger
// (f.inputReceipts), validated with the combat contract's own validator.
// A press is accounted when exactly one terminal receipt closes it; a press
// that does not start must close rejected/canceled/expired WITH its reason
// retained on the receipt. Anything else is an unexplained missing command.
//
// Usage: node tools/five-press.mjs [--seed N]
// Exit 0: every spacing produced five distinct starts and a valid ledger.
// Exit 1: at least one press was unaccounted, reasonless, or not started.
import { createMatch, step, HZ } from "../src/simulation.js";
import {
  validateReceiptLedger,
  TERMINAL_RECEIPT_STATUSES,
} from "../src/combat-contract.js";

// The §9 spacings, in milliseconds and in ticks at the sim's fixed rate.
export const FIVE_PRESS_SPACINGS_MS = [50, 100, 150, 250];
export const ticksForMs = (ms) => Math.round((ms / 1000) * HZ);

// One scenario: walk in from the normal bell (no position or state resets,
// the hand-speed convention), then issue five punch presses for player 0 at
// the given tick spacing, each with its own explicit pressId.
export function fivePressScenario(spacingTicks, seed = 39) {
  const m = createMatch({ rules: 39, ids: ["chad", "dale"], seed });
  const [a, b] = m.players;
  while (b.x - a.x > 1.14 && m.tick < 130 && !m.result) step(m, [{ x: 1 }, {}]);
  const firstPressTick = m.tick + 6;
  const presses = [];
  for (let k = 0; k < 5; k++)
    presses.push({ pressId: k + 1, tick: firstPressTick + k * spacingTicks });
  const lastTick = firstPressTick + 4 * spacingTicks + 420;
  for (let t = m.tick; t <= lastTick && !m.result; t++) {
    const due = presses.find((p) => p.tick === t);
    step(m, [due ? { act: "punch", pressId: due.pressId } : {}, {}]);
    const closed = new Set(
      a.inputReceipts
        .filter((r) => TERMINAL_RECEIPT_STATUSES.includes(r.status))
        .map((r) => r.pressId),
    );
    if (presses.every((p) => closed.has(p.pressId))) break;
  }
  const outcomes = presses.map((p) => {
    const receipts = a.inputReceipts.filter((r) => r.pressId === p.pressId);
    const terminal = receipts.filter((r) =>
      TERMINAL_RECEIPT_STATUSES.includes(r.status),
    );
    const close = terminal[0] ?? null;
    return {
      pressId: p.pressId,
      pressedAtTick: p.tick,
      receipts: receipts.length,
      terminalCount: terminal.length,
      status: close?.status ?? null,
      startTick: close?.status === "started" ? close.tick : null,
      reason: close?.reason ?? null,
    };
  });
  const startTicks = outcomes
    .map((o) => o.startTick)
    .filter((t) => t != null);
  return {
    spacingTicks,
    outcomes,
    ledgerViolations: validateReceiptLedger(a.inputReceipts),
    distinctStarts: new Set(startTicks).size,
    startedCount: startTicks.length,
    // Every press closed exactly once, and every non-start kept its reason.
    accounted: outcomes.every(
      (o) => o.terminalCount === 1 && (o.status === "started" || o.reason != null),
    ),
  };
}

export function fivePressProbe(seed = 39) {
  const scenarios = FIVE_PRESS_SPACINGS_MS.map((ms) =>
    fivePressScenario(ticksForMs(ms), seed),
  );
  const pass = scenarios.every(
    (s) =>
      s.accounted && s.distinctStarts === 5 && s.ledgerViolations.length === 0,
  );
  return { scenarios, pass };
}

const isMain =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const seedArg = process.argv.indexOf("--seed");
  const seed = seedArg >= 0 ? Number(process.argv[seedArg + 1]) : 39;
  const { scenarios, pass } = fivePressProbe(seed);
  console.log(`five-press probe — rules 39, HZ ${HZ}, seed ${seed}`);
  for (const s of scenarios) {
    console.log(
      `\nspacing ${s.spacingTicks} ticks: ${s.startedCount}/5 started, ` +
        `${s.distinctStarts} distinct start ticks, ledger violations: ${s.ledgerViolations.length}`,
    );
    for (const o of s.outcomes)
      console.log(
        `  press ${o.pressId} @tick ${o.pressedAtTick}: ${o.status ?? "UNCLOSED"}` +
          (o.startTick != null ? ` at tick ${o.startTick}` : "") +
          (o.reason ? ` — ${o.reason}` : "") +
          (o.terminalCount !== 1 ? ` [terminal receipts: ${o.terminalCount}]` : ""),
      );
    for (const v of s.ledgerViolations) console.log(`  ledger: ${v}`);
  }
  console.log(
    pass
      ? "\n§9 gate: PASS — five presses, five distinct accountable starts at every spacing."
      : "\n§9 gate: NOT CLEAN — see the per-press accounting above.",
  );
  process.exit(pass ? 0 : 1);
}

# Combat contract — adoption audit

**Scope:** `src/combat-contract.js` (contract layer, Phase 0.6) and every
module that emits or consumes press receipts. Audited against main on
Dec 18, 2026 by direct source read. The contract layer was landed
deliberately **unwired** — this audit records what "unwired" precisely
means today, so the wiring decision can be taken on facts.

## Headline

No `src/` module imports `combat-contract.js`. The contract is a
*specification the machinery mirrors*, not a library the machinery calls:
the receipt vocabulary, the terminal-status set and the queue limits in
the contract are the command queue's own values, re-exported or restated
(the contract's header says so, and the contract test pins the equality).
Adoption is therefore measured in *conformance*, not imports — and on
that measure adoption is broad: every press-outcome path in the sim
writes contract-shaped receipts through one hub.

## Receipt emitters

| Module | How it emits |
| --- | --- |
| `src/command-queue.js` | The hub. Owns `inputReceipt` (the only receipt writer), `cancelPresses`, the duplicate-press guard and the closed-press guard (a second terminal receipt for a closed pressId returns the original instead of appending). |
| `src/simulation.js` | Direct `inputReceipt` calls across the input, rack/carry, escape, commit-replacement and resolution paths (~30 call sites), all at their rules gates (≥31 / ≥39 as each path requires). |
| `src/breakfall.js` | Imports `inputReceipt` directly: release-choice starts, "choice-locked" rejections, breakfall reply outcomes. |
| `src/continuations.js` | Imports `inputReceipt` directly: after-throw cancellations with reasons, landing-queued continuations. |
| `src/struggle.js` | Imports `inputReceipt` directly: struggle rejections and escape/struggle starts (rules ≥31). |
| `src/live-wire.js` | Emits **through an injected callback**, not an import: `springReturn(m, f, p, cmd, emit, ledger)` calls `ledger.receipt?.(...)` for wire-press cancellations ("expired" / "target-changed" / "defense" / "replaced") and `ledger.amend?.(f)`. `src/simulation.js` injects the real functions: `{receipt: inputReceipt, amend: amendActionInstance}`. |

Every receipt carries the contract's fields (`seq`, `tick`, `pressedAt`,
`pressId`, `act`, `status`, and `reason` whenever the path names one),
and the ledger retains the newest 16 per fighter, as the contract states.

## Consumers

| Consumer | What it reads |
| --- | --- |
| `src/command-queue.js` (`continuationCommand`, `ownsPress`) | The ledger and pending queues, to refuse a re-issued pressId as "duplicate" unless the press is still owned somewhere in the fighter's live state. |
| `src/command-queue.js` (`inputReceipt` itself) | The ledger's closed-press set: exactly one terminal receipt may close a pressId. |
| `src/simulation.js` | Guards on receipt/press state in the input paths (duplicate and closed-press handling ride on the same records the emitters write). |
| `tests/combat-contract.test.js` | `validateReceiptLedger` over machinery-written ledgers and a live rules-39 match. |
| `tools/five-press.mjs` | `validateReceiptLedger` + the terminal-status set, as the §9 gate's accounting standard (see `docs/evidence/five-press-instrument.md`). |

## Findings

1. **The validator has no production consumer.** `validateReceiptLedger`
   is exercised by the contract test and now by the five-press
   instrument — both diagnostic. Nothing in the runtime validates a
   ledger in play; the invariants hold by construction of the single
   writer (`inputReceipt`), which is the design's stated intent.
2. **The stage vocabulary is documentary.** `CONTRACT_STAGES` /
   `stageForReceiptStatus` are consumed by the contract test and by
   documentation. The sim does not route presses by stage objects; the
   stages name the phases the queue/simulation code already implements.
3. **One emitter pattern differs.** `live-wire.js` alone emits through
   injection rather than import — deliberate (it keeps the wire module
   decoupled from the queue), and the injection site is a single line in
   `simulation.js`, so the pattern is auditable rather than scattered.
4. **No drift found.** Receipt statuses in the wild are exactly the
   contract's five; terminal statuses exactly its four; the queue limits
   the contract re-exports are the queue's live values (pinned by test).

## The open decision

Wiring the contract *into* the runtime (imports, stage routing, live
ledger validation) remains a named decision for Michael, unchanged by
this audit. The audit's conclusion is narrower: the unwired contract is
**not** drifting from the machinery it describes, and the five-press
instrument gives its invariants a second, executable consumer — so the
decision can be taken whenever it is wanted, not because conformance is
decaying.

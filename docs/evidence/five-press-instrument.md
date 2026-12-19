# §9 evidence — the five-press instrument

**Instrument:** `tools/five-press.mjs` · **Suite form:** `tests/five-press.test.js`
**Gate source:** Unleashed plan Phase 1.4 acceptance — "five rapidly entered
punches produce a coherent exchange with accountable input outcomes — not
five identical loops or unexplained missing commands." Program §9 names
this the input-accountability evidence item for the 0.6 Impact milestone.

## What the instrument does

For each of the four §9 spacings — 50 / 100 / 150 / 250 ms, i.e. exactly
3 / 6 / 9 / 15 ticks at the sim's fixed 60 Hz — the probe:

1. Creates a real rules-39 match (`createMatch({rules: 39, ids:
   ["chad", "dale"], seed: 39})`) and walks player 0 into range from the
   normal bell. No position, balance, stamina or HP resets (the
   hand-speed tool's convention).
2. Issues five punch presses for player 0 at the spacing, each carrying an
   explicit `pressId` (1–5), so every press is individually traceable.
3. Steps the match until every pressId has closed or the window lapses,
   then reads player 0's receipt ledger (`f.inputReceipts`).

## How a press is accounted

The terminal receipt for each pressId is the press's outcome:

- **started** — the press committed; its receipt tick is the start tick.
- **rejected / canceled / expired** — the press did not start; the receipt
  must retain its `reason` (the machinery writes one: "duplicate",
  "interrupted", "choice-locked", "busy", …). A non-start without a reason
  is an unexplained missing command and fails the gate.
- A press closing **zero or two** times fails the gate outright; the
  ledger itself is checked with the contract's own validator
  (`validateReceiptLedger` from `src/combat-contract.js`) and must return
  no violations.

**Gate:** at every spacing — five presses, five *distinct* start ticks,
every press accounted, ledger valid. The CLI exits 0 only on a full pass
and prints the per-press accounting either way, so a failure record names
the press, the spacing and the reason instead of a bare count.

## Status of this record

The instrument and its suite form were written on Dec 18, 2026 as the
instruments tranche of the production pass. **No execution results are
recorded here yet**: the tranche landed under Michael's Dec 18 instruction
to skip testing for this push sequence, so the probe has not been run and
this record deliberately carries no numbers. The first run — by Michael on
his Mac checkout, or in any later gated pass — appends its per-spacing
accounting below, with the exact revision it ran against (§3A: evidence
is tied to the exact source revision).

## Run record

_(empty — first run pending)_

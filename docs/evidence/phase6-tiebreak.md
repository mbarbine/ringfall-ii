# Phase 6: Cadence Tie-break, reciprocal qualification

Base: `8299d90b89351db4b82c2b605bbce78dc030d79c`. Both previous Cadence no-go reports and frozen evidence remain unchanged.

## Preregistered before opening the holdouts

Cadence Tie-break applies only to the latest landed punch or kick from the same seat in the last 360 ticks. It first uses the unchanged selector, including affordability, range and stock scores. If the legal top choice would repeat that contact zone, use the highest-scoring legal alternate zone only when it is the same attack kind and at most 0.18 points behind. There is no general zone penalty, no punch/kick bias, and no approach or pacing override.

The test uses two fresh, disjoint cohorts: add 137,309 or 191,071 to all 20 fixed quality seed fixtures. Each cohort runs both seat orders for classic and the candidate. The same opponents/venues appear in earlier work; the seeds are previously unused in these trials. Each of the four orientation splits must improve weighted landed-family repetition by at least 0.50 percentage points, with no worse maximum lull. Each cohort must also pass the existing quality and reciprocal seat-skew rules. Scores are not pooled to make a failing direction pass. No changes after inspecting the holdout.

The diagnostic pairs the per-seed policy deltas across seat orders and reports discordant effects and largest orientation differences with exact seed/venue/format. Use it to investigate sequence sensitivity; it does not infer that venue or seating alone caused a difference.

```sh
node tools/fight-lab-tiebreak.mjs --gate --verify-determinism
```

Offline only: no live activation, default behavior change, published strategy, or standard replay support.

## Measured on 8299d90 + the frozen experimental candidate

| Fresh seed offset | Order | Classic | Tie-break | Change |
| ---: | --- | ---: | ---: | ---: |
| 137,309 | Original | 8.00% | 7.23% | −0.77 pp |
| 137,309 | Reversed | 7.68% | 7.47% | −0.21 pp |
| 191,071 | Original | 9.02% | 7.34% | −1.68 pp |
| 191,071 | Reversed | 7.81% | 6.48% | −1.33 pp |

**Held.** All four averages moved in the intended direction, but the first reversed split missed the preregistered 0.50-point minimum. Both cohorts passed ordinary quality and relative seat-skew gates. There were no new flags or one-sided bouts and no first-contact p90 or worst-lull increases in any split. Largest orientation difference: Chad/Dale standard in Underground, seed `275196` (−17.31 points original, unchanged reversed). A slot swap also changes each fighter's slot-salted decision stream, so this diagnoses transfer sensitivity, not a causal geometry or seat advantage.

The literal qualifier CLI exited 1 as intended. It repeated all 160 bouts and produced identical reports (320 total bouts). Thirteen focused tests passed. Before the virtual CLI launch, 280 unchanged loaded Git blobs matched exact base hashes. This was rules-39 only; historical authority dispatch was not loaded or qualified.

**Diagnostic retained, candidate code omitted.** The Tie-break command above records the experiment's reproduction command for the frozen candidate; the held source edits are not included here and cannot be activated. The included diagnostic `node tools/fight-lab-orientation.mjs --policy cadence-local` runs the same reciprocal breakout on either already-held `cadence` or `cadence-local`, including per-fixture disagreements and exact seeds. `--gate` evaluates the same orientation requirements; running with or without it never publishes a policy.

# Phase 6: Offline Cadence qualification

Cadence is a deterministic alternate opponent policy tested through the real current-rules CPU. It uses recent landed contacts to favor a different attack or contact zone and briefly closes distance after a quiet period when stamina allows. It does not receive the other seat's inputs, activate automatically, change the production policy list, or create normal replay files.

Run the full offline gate:

```sh
node tools/fight-lab-cadence.mjs --gate --verify-determinism
```

The 20 development scenarios cover four roster pairings, all five venues, normal and hard CPU levels, and standard and brawl bouts. The other two 20-scenario splits reuse that layout with fresh seeds: one uses the original seating, and the other reverses it. The reversed split is a deliberate reciprocal control, not a third independent seed sample. Each scenario runs once per policy. The optional determinism check repeats all 120 bouts and compares the reports byte for byte; the run neither contacts the Worker nor publishes a policy.

The gate requires at least 0.5 percentage points of weighted landed-family repeat reduction on every split without increasing the worst measured lull, plus the common Fight Lab checks for new flags, one-sided bouts, excessive pacing regression and repetition. Across both reciprocal holdout splits it also rejects more than 5 percentage points of additional seat contact-share skew or 10 points of additional winner-share skew. The latter excludes draws and fails closed if there are no decided results. These are fixed-cohort guardrails, not a claim of roster-wide fairness, human playability, performance, or historical replay qualification.

`canPublish` is always false. A failed gate retains the measurements for investigation when run without `--gate`; with the flag the command exits nonzero.

## Result against the Impact baseline

The 120-bout measurement was repeated from scratch; reports were byte-identical. The gate **held the candidate**:

| Set | Classic family repetition | Cadence family repetition |
| --- | ---: | ---: |
| Development | 6.94% | 4.91% |
| Fresh seeds | 8.93% | 6.93% |
| Same fresh seeds, seats reversed | 6.30% | 6.86% |

No new quality flags, one-sided bouts or pacing regressions were found. The measured extra hit-share skew was +0.47 percentage points and winner-share skew decreased by 5 points. Those passed their limits, but cannot override the repeat regression when changing seats. Retain the classic production policy. Any redesigned policy must be evaluated against additional frozen, unseen reciprocal fixtures, not tuned just to pass these seeds.

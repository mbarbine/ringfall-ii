# Phase 6 follow-up: reciprocal failure localization

Base: `a128f868b8dc56726550822f6845de2b971804cc`. The original gate and `phase6-cadence.md` are unchanged. Cadence remains held.

## Declared before running the new holdout

The prior reciprocal failure is a diagnostic set only: report per-fixture weighted repeat changes and venue aggregates. The new candidate is **Cadence Local**, which has no additional punch/kick bias or quiet-period approach rule. The existing engine already makes its own contextual attack-kind transitions; this narrow probe adjusts only the order among qualified choices matching the latest landed same-seat strike family. It applies a 0.92 score penalty for at most 360 ticks. It does not alter affordability, range, damage, timing, player or opponent inputs, or grapple mechanics. The working hypothesis is that removing duplicated attack-kind steering and stale history can reduce seat-dependent regressions.

The untouched holdout adds 94,671 to all 20 fixed quality seeds. Run both seat orders and both classic and candidate, separately validating each direction. The same five venues, four opposing pairs, and match formats are used; these are unseen seeds, not entirely new wrestlers. Success requires a decrease of at least 0.50 percentage points of weighted family repetition in **each** direction, no worse maximum lull, ordinary Fight Lab guardrails, and the established reciprocal seat-skew checks. A win in one direction cannot offset a regression in the other. Do not tune or relax this gate after opening it.

```sh
node tools/fight-lab-reciprocal.mjs --gate --verify-determinism
```

This adds an opt-in match-local offline probe only. It cannot publish a Worker policy, change default gameplay, or produce standard replay files. A failed gate retains the localization and qualification evidence; do not promote.

## Results: rules 39

The unchanged Cadence failed the original mirrored split again: landed-family repeats increased 0.56 percentage points. Ten fixtures regressed, eight improved, and two were unchanged. Turkey Dome (+4.01 points) and Backstage (+1.66 points) led the venue-rate increases. The largest observed increase was Mondo/Holly Claw backstage brawl seed `95878`: three repeats in 44 eligible contacts became seven in 42 (+9.85 points). These are reproduced concentrations, not proof that venue geometry or selection code caused the difference.

| Preregistered unseen split | Classic | Cadence Local | Change |
| --- | ---: | ---: | ---: |
| Original seats | 7.24% | 7.95% | +0.71 pp |
| Reversed seats | 6.73% | 5.73% | −1.00 pp |

**Hold both variants.** Cadence Local passed ordinary quality and relative seat-skew checks (+1.24 points of excess hit-share skew; +2.50 points of excess win-share skew). It introduced no new flags or one-sided bouts and did not regress first-contact p90 or maximum lull in the measured cohort. But it regressed in the preregistered original seating. Its win in the other direction does not satisfy the release gate. The candidate and fixed thresholds were not changed after measuring the holdout.

The 120-bout report used the exact current-rules authority graph, with historical dispatch stubbed for this current-rules-only audit. It does not qualify historical replays, performance, other roster pairings, or human playability.

Repeating all 120 bouts produced an identical report. Eight tests passed against the current-rules graph; the isolated four-case qualifier/probe fixture suite passed as well.

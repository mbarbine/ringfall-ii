# R07 and R08 · Paired tactical outcomes in development

This manual [offline experiment](../../tools/renaissance/advantage.mjs) asks whether a short sequence of actual contacts after a tactical choice can guide a better policy than the incumbent CPU. It requires a fresh synthetic study and exact checkout. `brain-v1` remains the authority and rollback. No model, data collection, provider, schedule, browser or runtime switch is added to the game.

The [previous league](DEVELOPMENT-LEARNING.md#optional-tactical-league) compares two preset directions with an unchanged parent using whole-match utility. That design can miss a small effect. Movement can consume a tactical read, the quantized tilt can saturate, and a different proposal can still start the same attack. Whole-bout scores also include events long after the decision. These are hypotheses about sensitivity. The previous study does not establish which mechanism dominated. The new diagnostics distinguish reads, true state divergence, accepted choices and a nonzero short-term effect.

## Run once on a clean revision

Use the same pinned Node version and locked dependencies throughout. Set `REG` to a **fresh external mode 0700 directory**. Keep this directory, working logs and independent timestamps outside source and deployment assets. No prior registry, results or private inputs are required. Coordinate a previously unused six-hour UTC identifier across operators and keep its reservation. The registry cannot see reservations in other directories or detect a repeated seed block after the ledger wraps.

The example identifier below is reserved for the first paired study. A slot selects deterministic seeds. It never schedules a task, asserts a time of execution or marks future work complete. Record the actual UTC start and finish of each command separately. Never reuse this identifier for another study.

```sh
umask 077
SLOT=2026-12-31T00:00:00Z
node tools/renaissance/advantage.mjs --registry "$REG" --action plan --slot "$SLOT"
```

Retain the full revision, Node version, seed, slot and returned `planSha256` as `PLAN` with an independent timestamp **before fitting**. The private `advantage-plan-<seed>.json` binds the curriculum, exposures, optimizer, validation, independent fixtures, budgets and decision version. Conflicting plans for the same seed in that registry fail.

```sh
node tools/renaissance/advantage.mjs --registry "$REG" --action train \
  --slot "$SLOT" --plan "$PLAN"
```

Retain the returned `pin` as `PIN`, model commitment and complete development selection with an independent timestamp before evaluation. The private `advantage-<pin>.json` records calibration, training evidence, validation and selection. It contains no weight file. The holdout is untouched at this point.

```sh
node tools/renaissance/advantage.mjs --registry "$REG" --action evaluate \
  --pin "$PIN" --gate
```

Evaluation regenerates the entire development commitment in memory. Only an exact match may consume the one-use reservation in the [existing registry](../../tools/refinement-registry.mjs). A completed gate failure returns exit 1 and a valid `reportSha256`. Preserve all failed checks and save that digest as `REPORT`. A missing or invalid report indicates an execution problem. Preserve the reservation even if a run was interrupted. Do not rerun a consumed evaluation.

```sh
node tools/renaissance/advantage.mjs --registry "$REG" --action replay \
  --pin "$PIN" --report "$REPORT"
```

Replay reconstructs the selected ordinary and opposing-policy diagnostics through the real simulator from recorded tactical signals and compares whole receipts. No inference or fitting runs in that action. These traces remain separate from ordinary game archives.

## Frozen protocol

| Stage | Offset in 20,000-seed block | Encounter pairs | Work per pass |
| --- | ---: | ---: | ---: |
| Native demonstrations | 12,300 | 45 | 90 full bouts |
| Matched self-play | 12,700 | 45 | 180 bounded trajectories |
| Unseen development matchups | 13,400 | 60 | 240 full bouts |
| Independent CPU comparison | 14,700 | 90 | 360 full bouts |
| Independent opponent stress | 14,900 | 30 | 120 full bouts |

One serial Node process alternates two matched simulations one tick at a time. Each development pass has a 25-minute ceiling and charges all 180 partial trajectories as bouts against a 510-bout budget. Evaluation repeats development, then allows a separate 25 minutes for 480 independent bouts and up to 16 internal replays. The separate replay command has another 25 minutes and up to 16 bouts. The complete protocol is bounded by 1,532 trajectories, including both replay passes. Timeouts abort and never change a score. These are budgets, not measured results.

**Training roster and opponents.** The [schedule](../../tools/renaissance/advantage-training.mjs) inherits the existing split of 15 development and eight reserved wrestlers. The 45 teaching matchups and 60 validation matchups partition all 105 unordered development pairings. The existing three-fold teacher calibration fits the starting model. Three stages revisit the teaching pairings on fresh seeds, first at rookie, then normal and hard. Each stage has 15 fixtures and three encounters against each of five opponents. They are ordinary CPU, fixed clinch pressure, fixed kick pressure, the current frozen snapshot, and either the raw clone in stage one or the preceding snapshot thereafter. The snapshots can match. A responsive rival appears only in independent stress evaluation.

**Intervention.** Each [paired trial](../../tools/renaissance/advantage-pair.mjs) starts two clean matches at tick zero with the same card, CPU and opponent. The same fighter plays once in each seat. A preassigned counterfactual changes a single coordinate between its legal extremes, either kick −32 versus +32 or grip −24 versus +24, in units of 1/256. Both use the existing match-local tactical probe. Their normal policy sees only the established delayed 16-feature observation. No raw input, queue, identity, random state or second sample is given to a model.

The probe begins after 0, 180, 360, 540 or 720 ticks. It uses ready opportunities with delayed distance feature at most 64, roughly two meters. It waits at most 2,400 ticks. Before each exposure both serialized states, delayed views and policies' signals must agree. Equal results count as inert reads. At the first consumed difference the probe stops, including when a requested attack was refused. Both branches resume the same frozen mappings on their own observations. The window includes the divergent tick and lasts 240 ticks or until the first terminal state. No contact, arrival time or match outcome is scripted.

**Local score.** For each window, let `L` be landed moves, `R` immediate repetitions by that fighter including the last pre-window hit, `D` distinct landed move IDs, `Q` longest gap without a hit, block or grip, `T` measured window length, `A` resolved move attempts and `B` blocks. The training score is

```text
0.25 (L − R)/(L + 1) + 0.25 min(1, D/4) + 0.20 (1 − Q/T)
  + 0.20 (2 min(left hits, right hits))/(L + 1) + 0.10 (L + B)/(A + 1)
```

This score values exchange and variety for both wrestlers. Wins and damage do not enter it. Report `localHighMinusLow` by axis over reciprocal fixtures, including a zero for unchanged trajectories. The report also counts directly observed punch-to-kick and strike-to-grip or grip-miss starts separately from other divergences. The first differing decision is conditional on the fixed exploration protocol. The score cannot establish the value of intermediate biases or a whole match.

**Policy update.** [Two ridge regressions](../../tools/renaissance/advantage-fit.mjs) predict the high-minus-low score difference multiplied by four and clipped to ±1 from the delayed observation at divergence. Every seat gets half weight. A trajectory with no divergent state has no invented feature or label. A divergence with a tied score contributes a real zero. Each stage uses the cumulative development trials. Hold out both seat orders of one fixture at a time to choose the strongest ridge penalty from 16, 4 and 1 within one paired standard error of minimum squared loss. These are training diagnostics because snapshots can depend on earlier stages.

Translate predicted kick and grip adjustments into zero-sum changes to the three action logits. Each integer coefficient stays within 24 of the original calibrated anchor and within ±127. Try scales 1, ½, ¼ and ⅛ in that order. The first eligible update must change an actual compiled signal in aggregate agreement with the observed treatment effects, keep teacher negative log likelihood below its class prior and lose at most 0.025 relative to the anchor. Otherwise retain the anchor for that stage. Policy hashes and post-quantization diagnostics show whether any coefficients and outputs actually changed.

**Acceptance.** The proposal is frozen before any validation score is observed. Require at least one directly observed choice with a nonzero effect on each axis plus an eligible final policy update. Recompute the starting model on the candidate's actual consumed validation observations. At least one signal must differ. The `validationInfluence` report gives changed reads, total absolute shifts and counts at each coordinate limit. This read-only comparison measures signal changes and cannot isolate the utility of the update relative to the starting model.

All existing [development requirements](DEVELOPMENT-LEARNING.md#what-the-study-measures) also apply to the full-bout comparison against ordinary CPU, including positive lower bounds on paired utility and prior-relative imitation gains, seat fairness, pacing, repetition, coverage and no new issues. A rejection retains `brain-v1` and fixes the probe's role to `rejected-diagnostic-only`. No independent result can reverse that choice.

The unchanged [independent and stress gates](DEVELOPMENT-LEARNING.md#reading-independent-evidence) evaluate the pinned probe. Never fit, select, change thresholds or retry based on blind outcomes. A passing report would support engineering review. Any runtime candidate still requires independent qualification, owner approval and rollback planning. No result here measures human preference, releases a policy or changes gameplay.

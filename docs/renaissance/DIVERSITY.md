# R07 and R08 · Learning from accepted tactical alternatives

This [manual experiment](../../tools/renaissance/diversity-study.mjs) tests whether learning from different **accepted starts** can improve move variety and pace. A consumed bias may leave the command unchanged. A state difference can also be a refusal or a movement change. Those distinctions matter when the objective is visible exchanges. The incumbent and rollback remain `brain-v1`. No promotion path, runtime input, human evidence, external provider or schedule is added.

## Precommit before fitting

Use a clean pinned checkout, locked dependencies and one fixed Node version. Set `REG` to a **new external mode 0700 directory**. Keep all receipts and timestamps private. The following six-hour UTC identifier is reserved for the initial diversity study. It selects seeds and makes no assertion about execution time. Coordinate additional unused seed blocks across operators because separate registries cannot detect each other's reservations. Do not use prior plans, weights, validation outcomes or evaluation reports as inputs.

```sh
umask 077
SLOT=2026-12-31T06:00:00Z
node tools/renaissance/diversity-study.mjs --registry "$REG" --action plan --slot "$SLOT"
```

Before training, record actual UTC time, full revision, Node version and `planSha256` as `PLAN` independently. The private `diversity-plan-<seed>.json` fixes the source, splits, intervention, optimizer, budgets and selection rule. A different plan for that block fails.

```sh
node tools/renaissance/diversity-study.mjs --registry "$REG" --action train \
  --slot "$SLOT" --plan "$PLAN"
```

Retain the returned `pin` as `PIN`, model digest, exact development selection and actual UTC time before evaluation. The private `diversity-<pin>.json` records the evidence. No weights are saved. Evaluation must reproduce this commitment in memory before consuming the [one-use seed reservation](../../tools/refinement-registry.mjs).

```sh
node tools/renaissance/diversity-study.mjs --registry "$REG" --action evaluate \
  --pin "$PIN" --gate
```

A completed rejection exits 1 and returns a valid `reportSha256`. Preserve failures and save that digest as `REPORT`. Stop and investigate if no valid report exists. Preserve the reservation even on interruption. Never repeat a consumed evaluation.

```sh
node tools/renaissance/diversity-study.mjs --registry "$REG" --action replay \
  --pin "$PIN" --report "$REPORT"
```

The same [paired replay and quality gates](DEVELOPMENT-LEARNING.md#reading-independent-evidence) apply. Replay uses recorded tactical signals from both sides through the ordinary simulator, with no inference or refitting.

## What the learner can see

| Phase | Ledger offset | Work per pass |
| --- | ---: | ---: |
| Teaching matches | 12,400 | 90 bouts |
| Reciprocal training probes | 12,800 | 180 bounded trajectories |
| Frozen development comparison | 13,500 | 240 bouts |
| Independent CPU assessment | 14,200 | 360 bouts |
| Independent opponent stress | 14,350 | 120 bouts |

The [paired protocol](ADVANTAGE.md#frozen-protocol) supplies the roster partition, actual 60 Hz simulation, opposing snapshots, reaction delay, common state checks, two legal bias axes and four-second matched windows. All 45 training matchups are distinct from the 60 validation matchups. The independent roster remains separate. No validation or evaluation outcomes enter fitting. One serial CPU has 25 minutes per 510-trajectory development pass, including the repeat for pin verification. Evaluation and its internal replay share a further 25 minutes. The separate replay has its own 25-minute ceiling. At most 16 trajectories per replay pass bring the total cap to 1,532.

**Credit.** The [learner](../../tools/renaissance/diversity-learning.mjs) requires a punch versus kick or a strike versus grip attempt on the same tactical read. It retains a confirmed missed grip as an attempt. At least one matched window must have a resolved hit or block. Remaining cases still count in coverage. They supply no directional labels. For each eligible arm, use

```text
0.50 paired local exchange score
  + 0.25 distinct landed moves / (resolved attempts + 1)
  + 0.25 (1 − longest quiet gap / common duration)
  − 0.25 if any landed move immediately repeats
  − 0.125 for a missed grip
  − 0.0625 for matching the last visible strike family
```

The signed target is the higher-bias arm's score minus the lower-bias arm's score, clipped to ±1. Actual repetitions include the move before the fork. A strike-family match uses only the delayed observation and is a smaller training preference. The original full-match scoring and rejection thresholds stay unchanged.

**Conservative correction.** The existing reciprocal ridge fit predicts the signed target from delayed observations. Given a nonzero fit, preserve the common logit center and retain 100%, 93.75%, 87.5%, 75% or 62.5% of each orthogonal kick and grip contrast. Evaluate all 25 combinations on training data only. Quantize first and restrict every coefficient to ±16 from the calibrated anchor and ±127 overall. For each treatment, measure the observed score difference times the actual signal shift divided by the full coordinate span. Average over all trials, with zero for absent labels. This is a directional training diagnostic.

Require positive alignment against both the original anchor and the anchor under identical attenuation. Require teacher log loss below the class prior, at most 0.025 above the anchor and no increase in the number of accepted teacher observations at either bias limit. Above 75% of each limit, apply a quadratic penalty rising to one at the limit. The mean of these penalties must also stay at or below the anchor.

Rank by the smaller alignment minus 0.025 times that mean penalty, 0.03 times mean absolute signal shift normalized by each limit, and 0.25 times any log-loss increase. A strict improvement over the anchor is required. Ties among qualifying corrections retain the first in descending kick then grip retention order. Each round recomputes from the original anchor and cumulative training contrasts. A failed fit falls back to that anchor. The final proposal freezes before validation.

**Reading the evidence.** The `actions` fields distinguish tactical reads and accepted starts of the designated fighter. The three family counts cover both wrestlers in punch, kick, grip order. `changedSequences` counts paired comparisons where either seat's start count or the ordered family list changed. It does not measure the quality of that change. The training evidence separately records divergences, direct alternatives, contact coverage and observed effects. Validation additionally compares the anchor's signals on consumed proposal observations.

Every previous development, independent and stress gate remains binding. Require changed accepted sequences in all three comparisons. A rejected proposal remains diagnostic only, even on favorable independent results. Signal changes, local rewards and aggregate family counts cannot establish improved whole-match play or human preference. A successful study would still need separate engineering qualification, owner approval and rollback planning.

# R07 and R08 · Selecting a challenger on development matches

The opt-in `development` profile measures whether a calibrated imitation policy predicts accepted starts and improves match quality on unfamiliar matchups. `brain-v1` remains the CPU. A successful study still needs independent qualification, owner approval and a reversible release before it could affect play.

The [original pilot and study](LEARNING.md) retain their training, motion eligibility and scoring. The [new profile](../../tools/refinement-development.mjs) takes synthetic simulator observations only. Use the original profile and a different seed block for an authorized motion study. Never supply a previous evaluation, traces, player data or externally selected weights as training data.

## Run a single cycle

Use the same clean, pinned checkout, locked dependencies, Node version and private registry throughout the cycle. Record an unused six-hour UTC slot as `SLOT` and the external mode 0700 registry directory as `REG`. The slot uses the format `YYYY-MM-DDThh:00:00Z`. Check reservations across operators before committing a plan.

```sh
umask 077
node tools/refinement-learning.mjs --action train --profile development \
  --slot "$SLOT" --registry "$REG"
```

The [manual queue](LEARNING.md#optional-local-training-queue) can handle this training step with `--profile development` under the same 510-bout limit. Choose one training route. A queue step returns the pin. The detailed selection, calibration scores and controls are in the private pin under `rounds[0]`.

Save the full revision, slot, plan digest, returned `pin` as `PIN`, model digest and development decision with an independent timestamp before opening any holdout results. The pin commits to both the diagnostic policy and the development decision. The separate evaluation process reproduces development and verifies the pin before making an exclusive seed-block reservation. Keep a consumed reservation even if evaluation is interrupted.

```sh
node tools/refinement-learning.mjs --action evaluate --registry "$REG" \
  --pin "$PIN" --gate
```

A completed evaluation can exit 1 with a valid `reportSha256`. Preserve that report and the failed checks. Save its digest as `REPORT` and run diagnostic replay once.

```sh
node tools/refinement-learning.mjs --action replay --registry "$REG" \
  --pin "$PIN" --report "$REPORT"
```

Replay checks baseline receipts and reconstructs the challenger from applied signals through the same 60 Hz sampler. No model inference runs during replay. The traces stay outside ordinary match archives. A missing or invalid report requires investigation. Never rerun a consumed holdout or use its outcomes to change the fit or select a policy.

## What the study measures

| Stage | Encounters | Bouts | Role in the decision |
| --- | ---: | ---: | --- |
| Demonstrations | 45 | 90 | Fit and cross-fit the imitation policy |
| Development validation | 60 | 360 | Compare CPU, raw clone and frozen calibrated proposal against CPU |
| Development round robin | 5 | 60 | Describe relative performance and possible cycles after selection |
| Independent evaluation | 90 | 360 | Test the pinned probe against CPU on eight reserved wrestlers |

The first three stages total 510 bouts and repeat during pin verification. Counts exclude diagnostic replays. These are planned workloads. Only actual receipts establish completed measurements.

Each of the 105 unordered pairings among 15 development wrestlers appears once across demonstrations and validation. Each block of 15 covers five venues at each of three difficulties. Each wrestler appears in two pairings per block. Both seat orders, both fighters and all starts from an encounter stay together. Validation has new opponents for each wrestler, while the independent evaluation uses a separate roster. The descriptive round robin reuses development wrestlers on fresh seeds and cannot change the decision.

**Calibration.** The three folds each reserve 15 teacher encounters. Fit the original L2-regularized softmax on the other 30, including its smoothed class prior. The prior supplies a constant reference predictor for punch, kick and grip. For each fold, center its log prior into the intercepts, then retain 50%, 75% or 100% of the fitted deviation from that reference. Divide logits by a temperature of 1, 1.25 or 0.8 and quantize into the existing signed coefficients. Measure negative log likelihood (NLL) using those same integers. Lower NLL means that the model assigned more probability to the observed starts.

**Selection.** Rank the nine settings by mean NLL across encounters. Compare each setting with the best using the standard error of paired loss differences. Choose the strongest shrinkage within one such error of the best. Temperature ties follow the listed order. Refit once on all teacher encounters with that setting. Cross-fit scores guided calibration and therefore cannot establish generalization. The independent development validation tests only this proposal for advancement. The raw clone is a diagnostic control.

**Uncertainty and quality.** Use 1,000 seeded bootstrap resamples of whole reciprocal fixtures for the utility difference and the prior's NLL minus the proposal's NLL. Each 95% interval must have a positive lower bound. Also require lower pooled NLL, observations on every encounter, changed trajectories, no new issues, passing seat fairness, no increase in repeat rate and no longer worst lull. The same wrestlers recur, so these intervals are descriptive. No claim about human players follows.

**Abstention.** A failed development check selects `brain-v1`. The calibrated probe remains pinned as `rejected-diagnostic-only` so a precommitted independent evaluation can measure the failure. The probe's receipts describe the counterfactual policy. They do not describe a change to the incumbent. The evaluation retains the original utility, coverage, fairness and quality checks and adds two requirements. Development must have advanced the proposal, and imitation must beat the training prior on the full 90-pair independent sample. A favorable diagnostic cannot reverse an earlier rejection.

Development uses ledger offsets 12,000, 13,000 and 13,800. This profile's holdout starts at 14,500, separate from earlier profiles at 14,000. All profiles share the same one-use registry reservation per 20,000-seed block. Private pins, reports and weights must remain outside source, asset and deployment directories. Closing the study leaves the existing CPU unchanged.

## Optional tactical league

The [league experiment](../../tools/refinement-learning-league.mjs) adds a short self-play curriculum between calibration and validation. The question is whether paired search against several opposing styles can improve match utility while retaining predictive fidelity and the existing quality checks. It has its own manual CLI and commitment format. No switch enables this policy in play.

Use a **different unused UTC block** for each study, including comparisons with another profile or revision. The block is an experiment identifier. The commands launch local work immediately. Set `REG` and `SLOT` as above. Run only on a clean recorded checkout with locked dependencies.

```sh
umask 077
node tools/refinement-learning-league.mjs --registry "$REG" --action train --slot "$SLOT"
```

Before independent evaluation, record the returned `pin` as `PIN` together with the revision, model digest, plan digest, development decision and UTC time. The private `league-<pin>.json` file contains the plan, calibration and search evidence, selection, and model commitment. No weight file is written.

```sh
node tools/refinement-learning-league.mjs --registry "$REG" --action evaluate --pin "$PIN" --gate
```

Keep the report even on a nonzero qualification exit. Save the resulting `reportSha256` as `REPORT`. As with the original profile, stop if no valid report exists and preserve the seed reservation.

```sh
node tools/refinement-learning-league.mjs --registry "$REG" --action replay --pin "$PIN" --report "$REPORT"
```

### Bounded search and controls

| Work | Ledger offset | Bouts per pass |
| --- | ---: | ---: |
| Three-fold teacher calibration | 12,200 | 90 |
| Three curriculum stages | 12,500 | 180 |
| Frozen validation on different pairings | 13,200 | 240 |
| Independent comparison with ordinary CPU | 14,600 | 360 |
| Independent opponent stress test | 14,800 | 120 |

One serial CPU runs at most 510 development bouts. Evaluation first reproduces the entire development commitment in memory. It then consumes the same exclusive seed reservation as every other profile and runs 480 independent bouts. Verification and the separate replay command each consume up to 16 extra bouts. This gives 1,500 scheduled bouts through evaluation plus up to 32 diagnostic bouts. Each development pass has a 25-minute ceiling. Independent evaluation including internal replay has another 25 minutes. The separate replay command has its own ceiling. No network service, provider fee, player evidence or motion permit is involved.

The [trainer](../../tools/renaissance/league-training.mjs) starts from the three-fold calibrated model. Each stage rehearses ten teaching matchups on fresh seeds. Every proposal and its unchanged parent face identical opponents in both seat orders. The ordinary CPU, a grip-biased rival and a kick-biased rival occur at every stage. The latter two are synthetic pressure tests on the normal sampler. They have no special commands, reaction speed, damage or access to pending inputs.

1. Rookie explores a spacing response using delayed distance and approach observations.
2. Normal explores variation after prior exchanges. The opponent pool adds the raw clone and the frozen current champion.
3. Hard explores rhythm and available stamina against a pool including the previous and current champion snapshots.

The two opposing directions on each axis adjust the three action logits in integer space. Each coefficient stays within 24 units of the calibrated anchor and inside the signed model range. The score takes mean paired utility gain, subtracts one paired standard error, subtracts a quarter of the worst adverse mean against any rival and deducts 0.05 times any increase in teacher NLL. A step needs a positive score, no newly flagged bout, NLL below the teacher prior and at most 0.05 NLL deterioration from the anchor. Ties keep the parent. Search receipts include snapshot digests, chosen steps and distinct coefficient changes. A snapshot can equal its predecessor.

### Reading independent evidence

The [assessment](../../tools/renaissance/league.mjs) tests one frozen proposal against ordinary CPU on the 60 independent development pairings. All earlier validation requirements remain binding. Development rejection keeps `brain-v1` selected. The league can still measure the precommitted probe as a rejected diagnostic. A positive result cannot reverse that decision.

The independent comparison uses 90 paired encounters from the reserved roster. It requires the original quality and fairness checks and stronger-than-prior predictive evidence. Another 30 paired encounters test grip pressure, kick pressure and an unseen responsive rival. That rival uses only delayed observations of its own last strike and failed attempts. Both control and challenger face the same opponent condition. Stress approval requires positive lower-bound utility, no new flags, no worse repeat rate or longest lull, seat fairness, changed trajectories in all three styles and no negative mean utility change in any style. The stress test does not contribute labels to the ordinary CPU imitation score.

Inspect `byOpponent`, `byRival`, `byDifficulty` and `byVenue` alongside the pooled results. Small strata are descriptive. A rival's tactical reads never count as challenger interventions. Replay reconstructs both sides of the comparison from applied signals, including the rival's signals, and checks entire receipts. A passing result supports independent engineering review only. The executable incumbent, rollback and authority remain `brain-v1`.

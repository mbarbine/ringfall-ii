# R07 and R08 · Learning tactical options from accepted actions

Can a CPU predict a wrestler's next accepted action, estimate its likely follow-up, and use that information to choose a better legal option? This [manual synthetic experiment](../../tools/renaissance/tactics-study.mjs) records every accepted family start at eligible tactical reads across full matches. It keeps an untouched CPU and a separate imitation-only control. The existing CPU remains the authority and rollback. Nothing here enables a policy in play.

## Fixed development protocol

| Work | Ledger offset | Unordered encounters | Bouts |
| --- | ---: | ---: | ---: |
| Untouched teaching matches | 12,100 | 30 | 60 |
| Two exploration conditions on those matchups | 12,600 | 30 | 120 |
| Frozen three-way comparison | 12,900 | 15 | 90 |
| Ordinary development validation | 13,600 | 60 | 240 |
| Reserved independent CPU comparison | 14,100 | 90 | 360 |
| Reserved opposing-style stress | 14,400 | 30 | 120 |

The first two rows are the only fitting inputs. The 30 teaching matchups, 15 three-way comparisons and 60 ordinary validation matchups partition all 105 unordered encounters among 15 development wrestlers. The independent roster contains eight other wrestlers. Each fixture runs in both seat orders. The learning sample size is measured from accepted decisions in those bouts. A read can result in movement or no accepted action.

One serial CPU has 25 minutes for 510 development bouts. Evaluation reconstructs and verifies all 510 before consuming the one-use reservation. It then has another 25 minutes for 480 independent bouts and at most 16 internal replays. The separate replay action has a further 25-minute ceiling and at most 16 bouts. The total ceiling is 1,532 full trajectories. Timeouts abort. The numerical model and specification together must fit within 4,096 bytes. This is a private native study with no browser export.

## How the choices work

The [trajectory collector](../../tools/renaissance/tactics-panel.mjs) uses the ordinary 60 Hz simulation, existing reaction delay and one-tick local tactical probe. Only an accepted punch, kick or grip that starts on the sampled tick becomes a family label. The two exploratory conditions rotate through the option table at consumed reads, offset by three positions between conditions and two between seats. They begin at the fixture's precommitted offset. The schedule is independent of combat draws. They provide observational response examples and do not replace the native demonstrations.

| Option | Kick bias | Grip bias |
| ---: | ---: | ---: |
| 0 · Defer | No signal | No signal |
| 1 · Hand | −20 | 0 |
| 2 · Leg | +20 | 0 |
| 3 · Tie | 0 | +18 |
| 4 · Hand over tie | −20 | −12 |
| 5 · Leg over tie | +20 | −12 |
| 6 · Stay in strikes | 0 | −12 |

Each integer is in units of 1/256. The authority decides whether a legal move starts. No command, timing, stamina, damage, private input or random draw is supplied or changed by the actor.

**Response label.** Look at the first subsequent hit or block with a move ID by that same wrestler, within 120 ticks and before that wrestler's next sampled start. Score one if its move differs from that wrestler's last landed move before contact. Otherwise score zero, including when no such event occurs. A grip alone earns no credit. This is a follow-up window. The eventual contact can come from a subsequent action, so these observations do not prove that one particular start caused the response.

**Hierarchy.** The [learner](../../tools/renaissance/tactics-policy.mjs) fits two regularized binary logistic models to native decisions. One predicts a grip versus a strike, the other a kick conditional on striking. Three more predict the response conditional on each accepted family, using native and exploratory examples. Their intercepts start from smoothed native frequencies. The only inputs are the established 16 delayed features plus four products of those features. All five heads use 64 fixed gradient steps with coefficient scale 64 and signed limits ±127.

For each action, multiply its hierarchical probability by the exponential of the feedback strength times its predicted response improvement over the native frequency for that family. Renormalize across the three families. The imitation-only control uses the same model with this feedback disabled. The untouched control emits no signal. On distant observations the model defers. Otherwise a grip probability increase above four percentage points selects the tie. A decrease beyond four points suppresses the tie. The conditional kick probability selects a strike preference only when it changes by more than four points. Differences are relative to the native training frequencies.

**Calibration.** Three folds hold out ten whole training matchups each, keeping both orders, both fighters, and all exploratory variants together. Try scales 0.5, 1 and 1.5 for imitation, response and feedback. Choose the lowest mean joint log loss across the 30 held native encounters, breaking ties in the listed order. Refit once on the 30 training matchups. Seal the model digest before opening any other matchups. Calibration scores guide fitting and cannot establish independent improvement.

## What counts as evidence

The primary predictive objective on the 15 new matchups is the sum of the negative log probabilities of the accepted family and its observed binary response conditional on that family. Score both wrestlers in the untouched matches. Compare with a constant smoothed family distribution and the native response frequency for that family. Compute mean loss per reciprocal fixture. The improvement is reference loss minus model loss. Require all 15 fixtures, lower pooled loss and a positive lower bound from 1,000 seeded bootstrap resamples of whole fixtures. Also require no increase in response Brier score. The same roster recurs, so these intervals are descriptive.

The `panel.commonViews` counts compare the two policies on identical accepted observations from the untouched designated fighter. On those views the full policy must choose a nonzero option at least once and differ from the imitation-only policy at least once. In the separately simulated matches, at least two active options must coincide with accepted actions. Against each control, at least one shared ordinal position in the designated fighter's accepted family sequence must change. A different duration or sequence length alone cannot pass this test. These are decision differences. They do not establish that an option improved play.

The [qualifying comparisons](../../tools/renaissance/tactics-evaluate.mjs) use the real option actor with the ordinary sparring harness. They preserve [the development and independent league gates](DEVELOPMENT-LEARNING.md#reading-independent-evidence), including paired utility, predictive fidelity, repetition, pacing, fairness, new issues and opposing-style conditions. Each comparison additionally requires changes to accepted sequences and consumption of at least two active options. The sequence diagnostic here compares the ordered list of families across both seats and the designated fighter's count. Only the three-way panel measures individual family switches against both controls.

Predictive gains can coexist with worse gameplay. A development failure permanently selects `brain-v1` and assigns the proposal to rejected diagnostics. Independent outcomes cannot reverse it. No experiment establishes human preference, grants promotion or replaces separate engineering and owner review.

## Reproduce the study

Use the same clean pinned checkout, locked dependencies and exact Node version for all steps. Set `REG` to an unused external mode 0700 directory. Retain receipts and actual UTC timestamps privately. The six-hour identifier below selects the first study's seed block. It neither schedules execution nor establishes an execution date. Coordinate disjoint blocks across operators because separate registries cannot observe each other's reservations.

```sh
umask 077
SLOT=2026-12-31T12:00:00Z
node tools/renaissance/tactics-study.mjs --registry "$REG" --action plan --slot "$SLOT"
```

Record the revision, Node version and returned `planSha256` as `PLAN` independently before fitting. The private `tactics-plan-<seed>.json` fixes the conditions, splits, objective and bounds.

```sh
node tools/renaissance/tactics-study.mjs --registry "$REG" --action train \
  --slot "$SLOT" --plan "$PLAN"
```

Retain the resulting `pin` as `PIN`, `modelSha256`, whole development selection, and actual UTC completion time before any independent evaluation. The private `tactics-<pin>.json` holds metadata only. No weight file is saved.

The following separate actions belong to the independent evaluator. Run evaluation once. Its gate returns exit 1 with a valid report on a completed rejection. Preserve the reservation even on interruption and investigate any missing report. Never reuse a consumed evaluation or feed its data back into fitting.

```sh
node tools/renaissance/tactics-study.mjs --registry "$REG" --action evaluate \
  --pin "$PIN" --gate
```

Save the returned `reportSha256` as `REPORT`. Diagnostic replay reproduces selected ordinary and candidate receipts, including any rival signals, without running inference.

```sh
node tools/renaissance/tactics-study.mjs --registry "$REG" --action replay \
  --pin "$PIN" --report "$REPORT"
```

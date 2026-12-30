# Motion Lab and combat learning

A player should be able to stop on a blocked kick, identify who struck and who defended, and see when each wrestler was ready again. The same exchange must count as a blocked kick in the next local bout and in an eligible offline study, regardless of camera, scrubbing or speed.

## Design and ownership

```mermaid
flowchart TD
  A["Rules 39 · 60 Hz"] --> B["Resolved strike classification"]
  B --> C["Completed local singles counters"]
  C --> D["Next bout's pinned prior"]
  B --> E["Motion observer"]
  E --> F["Verified replay window"]
  F --> G["Phase stepping and slow motion"]
  E --> H["Consented development aggregates"]
  H --> I["Signed replay admission and cohort minimums"]
  E --> J["Fresh scripted simulation only"]
  J --> K["Offline fit and disjoint evaluation"]
```

**Authority.** Only ordinary commands and the existing fixed step determine the result. Use the attacker's slot and the defender's slot on strike resolution. Guard events name the defender first. Identify the family of a miss or defense from the matching action on the attacking wrestler. Keep short, evade and parry distinct in review. Map them to miss, miss and block respectively only in the bounded local prior. Leave the recorded brain-v2 in-bout decision algorithm and RNG untouched.

**Observation.** Sample from the opening, once per simulation tick. Reject a changed match, a gap in ticks or event serials, or an incomplete event tail. Capture the separation of the wrestlers' roots in the horizontal plane and closing speed using the previous two ticks. Separate the last sample before commitment from the last sample before resolution. Neither estimates hand contact or impact force. Track the first observed return to ready for each seat, leaving missing data unknown. A replay window may start partway through a move. Verify through the terminal result before exposing any window and expire its exchange data with its frames.

**Learning.** Keep three distinct data paths. The on-device learner retains only its existing capped outcome counters for completed eligible bouts. Consented replay refinement retains minimized, signed, expiring development aggregates and suppresses small cohorts. Offline model fitting uses newly simulated bouts with known provenance. Exclude personal tapes, unconsented play, rehearsal attempts, fitted IK corrections, footage and playback timing. Split related fixtures together before fitting. Score an unseen group against a training-only baseline. No automatic policy promotion or model inference in the game loop.

**Playback.** Keep normal play at full speed by default. Manual local pace and optional impact slow motion change how much real time an integer tick takes. Preserve action lengths, buffer windows, captures and room authority. Reduced motion suppresses automatic retiming. Review can use future event markers after reconstruction. Live play may react only to a resolved event.

## Qualification

Reproduce both seats, Guard, clean hits, short attempts, reversals, throws and missing recovery. Compare replay state at different rates, test expiry and cancellation, and verify the old recorded policy. Confirm exact event poses, post-contact movement and visible speed controls in the browser. F02–F04 cover control and paired action, F07 covers motion and F09–F10 cover integration and release. Michael owns release and any later policy promotion. Roll back by reverting the candidate, retaining the original tapes, v1 local counters and previously signed observations.

## Using the candidate

- Open **Controls** and select **Impact slow motion**. At 1× in local singles, a counter, heavy strike or confirmed combination can ease to 0.55× for an eight-tick envelope. Throws and signatures use 0.35× and twelve ticks. Each envelope holds its lowest speed for two ticks and returns smoothly to normal. A 45-tick interval between starts prevents repeated hits from trapping a player in slow motion. Ordinary jabs, wind-up, Guard and misses receive no new accent.
- Use the in-match **×** button to cycle 1, 0.85, 0.7, 0.5 and 0.25. A manual slowdown or custom Studio timing takes precedence. **Reduce motion** disables automatic impact timing. Live automatic effects default to off. The matchup, room service, Gym and saved commands keep their own clocks.
- In Motion Lab, **Slow exchanges** eases from 1× ten ticks before the outcome to ¼× at three ticks before it, holds through three ticks after it and returns to 1× by ten ticks after it. Nearby outcomes use the slower rate without multiplication. For a fixed inspection use **⅛×**, including with reduced motion. A single button combines phases that share a tick.
- **Review in Motion Lab** on a retained result opens this browser's verified tape. Range is horizontal root separation at tick T−1. Closing speed is the reduction since T−2 multiplied by 60. A negative value means the wrestlers moved apart. The first ready tick may be the resolution itself. A seat still down at the bell has no observed recovery. Jump controls show only destinations within the six-second window.

## Experiment and reproduction

Run `npm run test:motion` for the integrated regression set, `npm run test:controls` for the gameplay battery and `npm run test:dockyard` for native fitted checks. Run `npm run build` and serve the production output locally on 127.0.0.1. With the server at port 4192, run `node tests/dockyard/replay.mjs` to exercise a retained CPU fixture in a fresh browser profile. The optional FRWF_CHROMIUM variable selects a local browser executable.

Run `npm run --silent study:motion` to reproduce the [study receipt](../evidence/motion-strike-study-v1.json). The [study](../../tools/dockyard/strike-study.mjs) uses the existing reciprocal fixtures with ordinary CPU commands, a fresh policy snapshot for each bout and the same [observer](../../src/motion-observer.js) used in Motion Lab. It fits logistic regression to a clean-hit label for a resolved punch or kick. Inputs are opening separation, closing speed, visible guard and the attempted family. The family is observed on commitment. All other predictors precede it. Timing, the outcome and recovery are excluded from predictors. The roster and seed groups are disjoint, and both seat orders stay together.

| Measurement | Development | Held out |
| --- | ---: | ---: |
| Simulated bouts | 20 | 10 |
| Usable strikes | 932 | 520 |
| Missing or unmatched openings excluded | 37 | 6 |
| Observed attacker returns | 930 | 517 |
| Median ticks to ready | 21 | 21 |

Mean squared probability error (Brier score) on the held-out bouts was 0.215906, compared with 0.234252 using the constant development hit rate. Lower is better. These correlated strikes come from ten simulated evaluation bouts. The difference does not establish human performance, latency or a gameplay improvement. The study records coefficients for inspection only. Retain the split for reproducibility and use a fresh unseen group when tuning a successor.

For consented replay evidence the [producer](../../tools/refinement-replay-producer.mjs) retains the original all-seat consent, signature, revocation and expiry checks. Only eligible development rows can carry an optional version-1 motion summary. The [admission boundary](../../tools/refinement-replay-admission.mjs) verifies and deduplicates each observation and rejects conflicting counters. Publication requires at least 20 distinct contributing bouts for the exchange summary and separately for each timing metric. The report counts short attempts as a fraction of recorded punch, kick, throw and reversal exchanges. Unobserved returns are omitted. Earlier signatures remain valid. No personal bout is part of the model study.

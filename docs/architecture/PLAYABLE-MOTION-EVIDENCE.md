# Play the replay · engineering evidence

[Design and roadmap](PLAYABLE-MOTION.md) · [Run commands, inventory and rollback](../../tools/dockyard/README.md)

**Local motion lab only.** No game rule, network, control binding, game asset, archive format or live build entry changed. No player records, human reference data, source video, derived human coordinates, jobs or generated binaries in this patch. No training, launch or F00–F10 acceptance.

| Git revision | What was checked |
| --- | --- |
| `dcdc6d0f7ac7332e177302658889868d6ff220a7` | Earlier Dockyard review after the AI Training changes at `511ada0` and `658a3ee`. |
| `270e0928eedbf15e88a031747b7a93bc50fe7bce` | Main before the first merge. Preserves the fitted-native work through `6362d8d` and later desk changes. |
| `347f26aab4bc5d7c4210173fafb5271adcf700c9` | Integrated pipeline, intake guard, guided, fitted and skinned tracks. Reference for exact legacy exchange hashes. |
| `d31ff24efd1857d0d3b683d98533afa41ba31d65` | Playable experiment and independently reconstructed decision study. |
| `c501e4676958c49bdb27920db6a7a8b385223379` | Selectable comparison tick, player-side evidence and reference for the reversal correction. |
| `f081d230f9663b756c171de953b1a5826987eb73` | Final executable revision for the planted turn, measured drift and comparison warnings. |

## Can the same attack be reversed?

The fixed experiment uses rules 39, seed 17, one roster pair and 60 Hz commands. Four openings vary initiator, distance and lead-in. Each has an unanswered control and 28 opportunities for a single guarded grab. Matching gameplay receipts matter. A struggle can consume a command without reversing the attack.

| Initiator | Opening | Idle ticks | Tie-up | Successful offsets, inclusive |
| --- | --- | ---: | ---: | ---: |
| Dale | Walk in | 43 | 68 | +5 to +21 |
| Chad | Close | 60 | 61 | +4 to +20 |
| Dale | Close | 34 | 35 | +5 to +21 |
| Chad | Walk in | 51 | 76 | +4 to +20 |

- **116 different command tapes, 27,194 matching state samples, 280 retained key-tick samples.** There were 68 reversals. Of the remaining trials, 24 entered struggle, 20 were rejected as busy and four had no input. All successful defenses returned control after 85 ticks. The defender recovered 167 or 168 ticks after a Slam. Exhaustively sweeping a window is not a player success rate.
- The independent sweep additionally tries a simultaneous press instead of the no-input control. With Dale initiating, the planned throw can be preempted. The two unresolved simultaneous cases remain in the sweep and are excluded from the playable input window. All 116 advice decisions agreed with the step outcome on whether a reversal occurred.
- Max pre-input difference in fitted joint positions was zero. On all 68 reversals both rigs crossed the 1 cm threshold on the same simulation tick as the intervention. This is a comparison with no response over seven landmarks per rig through +45 ticks. No claim about input hardware, display latency, human reaction or fun follows.
- Study payload SHA-256 at `d31ff24` was `3e44139d2499edb8fb3b3e61dd00497ac3c451db11dc33baade89bf62cf2c8af` on both runs. The verifier replays the experiment and the mutation suite rejected 23 rehashed corruptions. Regenerating on a new revision changes the pin. All four full 60 Hz examples passed the separate episode validator. Related interventions share one development group. Force and measured confidence remain unknown. The study uses the original game fits, independent of the optional offline stance correction.

## Where the old rig result failed

The earlier transfer ended the turning step after waist acquisition. One moving boot could remain in swing during the first eight loaded ticks. Simply shortening the step introduced 44–46 mm of travel immediately after the plant. Locking both feet removed that slide but increased foot jerk as much as 16.2% against the previous correction. The selected solution joins both turns to one reach-constrained stance and penalizes third differences before the existing IK, knee and skin passes. The 60 Hz weight of 20 was tuned on these four development cases. They provide no independent generalization evidence.

| Initiator and start | Min signed margin before → after, mm | Min opposed sole separation axis, mm | Foot RMS jerk change |
| --- | ---: | ---: | ---: |
| Chad · walk | −327.8 → +14.5 | 65.8 | −6.2% |
| Dale · walk | −281.8 → +12.3 | 34.4 | −6.6% |
| Chad · close | −328.8 → +13.9 | 67.2 | −21.3% |
| Dale · close | −251.3 → +14.6 | 43.4 | −27.7% |

The comparison is against `c501e46` on the same input. All 228 waist samples kept both holder boots planted and the holder torso projection inside the hull. Heel and toe drift during the bearing interval was below 0.001 mm. Opposed separation is a lower bound between available convex sole footprints within 6 mm of the assumed mat. There may be fewer than four grounded feet. No dynamic mass, pressure, impulse or full-body separation was measured. **Tradeoffs** include 3.3% higher knee jerk in Chad's walk-in reversal and 4.4 mm extra cumulative near-mat travel on a close start. The viewer compares against the original engine track, a different denominator.

## Grip, weight transfer and recovery

- The eight reference exchanges contain 1,582 sampled ticks including tick zero. The two fitted wrestlers contribute 43,638 and 49,604 skinned vertices per tick. The CPU audit therefore checks 147,508,844 vertex samples per track. On `c501e46` the original had 1,512,602 samples under the floor tolerance and the worst depth was 134.8 mm. The corrected track had zero below the 0.01 mm tolerance on both `c501e46` and `f081d23`. This is a static authored plane, not contact certification.
- On the two walk-in Slams the minimum combined torso margin during seven carry ticks moved from −171.4 to +14.0 mm and −72.4 to +19.6 mm against the engine. The receiver posts the left hand on ticks 215–221 or the right on 216–222. Palm skin is about 1.9 mm above the floor. The receiver is ready on tick 262 or 263. The other fighter is ready at 95.
- **Still unresolved.** Carry gaps fell from 33.90 to 1.61 mm and 29.05 to 0.54 mm. Hand crossings remained at 8/14 and 9/14. Selected collar, sleeve, forearm and shoulder regions also cross. The optional surface study changes the authored wrist goal and remains held. The walk-in reversal waist sample improved from 114/114 crossings to zero per seat. These are discrete selected triangle checks.
- Both reversal participants become ready at tick 119 or 95. The Dale-initiated reversal still trips the local pose audit. On the walk-in sample the game facing changed by π, the fitted turn by 0.225 rad. The alert is preserved alongside world and rig measurements. Do not infer foot teleportation from a facing-relative speed alone.
- The 46 local rotations per actor are reconstructed from the rig at each game tick. The separate GLB round trip samples five moments. Neither certifies every GPU or a real actor. Close-ups show procedural skin relief and expression, rendered eyes, stylized hair and clothing. Skin breakup, moisture, hair edges and light response still need calibrated assets and temporal device review. The matched clips use a neutral test stage, no source footage and no audio.

## Video and variety evidence

The synthetic controls are 140 Slam and 69 reversal frames. Of 6,270 possible actor-joint samples, 6,260 are synthetic and 10 stay unknown after processing. Both actors appear on all 209 frames. No additional human observations. The same source ledgers at `347f26a` and `d31ff24` matched. On eligible hidden-image tests the tracking proposal had a median 0.108 px error against 0.049 px linear for the Slam (154 accepted proposals) and 0.193 px against 1.885 px for the reversal (79). These are selected subsets in display pixels. Image trials never overwrite the originals.

The separate timing-only intake test on `347f26a` decoded 30,182 frames. The seven upstream measurement files were byte-identical to direct execution. Review flagged 207 upstream peaks and 106 possible flashes, with overlapping categories. No pose frames, no rig mapping, no likeness generation, no training or distribution. Keep the private receipt and all media outside this repository. The [candidate inventory](../../tools/dockyard/README.md#candidate-disposition) distinguishes the nine private guides and the author-reported G02 metrics from these new synthetic examples.

The existing full-match strategy comparison used five reciprocal pairs at seed base 730001, then 24 pairs at 740001 across rookie, normal and hard. In the larger 48-bout set each strategy yielded 47 distinct openings and a maximum repetition run of four. Mean distinct moves were 29.73 vs 29.69, control changes 16.19 vs 16.96, and both had 20 standing ten-count finishes. This does not establish increased surprise, enjoyment or generalization. No strategy switch.

## Reproduction and status

Mac arm64, Node 26.15.1, Python 3.13.18, Three 0.188.0, FFmpeg 9.1, Chrome 159.0.8154.113. The commands in the [lab guide](../../tools/dockyard/README.md#reproduce-a-complete-run) use fresh private output. Pin the matching revision in a clean worktree for any reconstruction. Compare content under the same inputs, environment and deadline. The job clocks and revision hashes prevent cross-revision byte equality.

| Run | Result |
| --- | --- |
| `d31ff24` gameplay and core | 18/18 keyboard gameplay checks in static preview. The earlier `347f26a` no-retry run had 17/18 with only one corner aerial render-progress sample. Prior retried Slam was flaky. Keep device qualification open. |
| `d31ff24` unchanged game dependencies | 228/228 focused tests, 64/64 replay, 279/279 refinement, 46/46 long rig and grip tests, 4/4 scheduler recovery and build passed. Build emitted chunk-size warnings. |
| AI Training | 99/99 Python at `c501e46`, 26/26 native JS at `d31ff24` with explicit pins and a generated E01 fixture. The synthetic fixture does not qualify the private job. |
| `c501e46` lab | 29/29 JS and 17/17 Python, all eight control cases, both bound synthetic jobs, eight silent films and the two browser paths. The browser drill used keyboard and emulated touch, including a second 1× round, changed input with the same result, interruption, comparison cancellation and cleanup. |
| `f081d23` final lab | 30/30 JS tests, 1,582 replay samples across eight cases, eight silent films, no below-floor samples in the final transfer. Chrome replay, overlay, comparison text, turn warning, reduced motion, context loss and restoration passed with the earlier bound synthetic fixtures. The browser assertion first read an unopened panel. The final test opens it. The two regenerated bound jobs reproduced the earlier source ledger hashes. |
| `c501e46` broader gates | `npm run test:combat-review` passed 109 tests and the gallery, then stopped on fitted-data drift. Direct `--check` failed too. Pre-existing drift was present at `658a3ee`. A separate earlier motion browser check passed and the shortcut check failed on gamepad ground at `1906c20`, also on an untouched baseline. No historical data regenerated. |

```sh
python3 -B -m unittest discover -s tests/refinement-video-pipeline -p 'test_*.py' -v
node --test --test-concurrency=1 tests/refinement-video-pipeline/*.test.mjs
node --test --test-concurrency=1 tests/grip-sequence.test.js tests/neutral-authority-replay.test.js tests/pair-motion-audit.test.js tests/paired-motion.test.js tests/pose-handoff-audit.test.js tests/highlight-desk.test.js tests/exchange-cinema.test.js tests/replay-tape.test.js
node --test --test-concurrency=1 tests/grip-continuity.test.js tests/rig-contact.test.js
node --test tests/desk-prefetch-scheduler-recovery.test.js
npm run test:replay
npm run test:refinement
npm run build
FRWF_STATIC_PREVIEW=1 npm run test:gameplay-evidence
npm run test:combat-review
node tools/combat-fitted-review.mjs --check
node tools/check-combat-motion.mjs
node tools/check-combat-shortcuts.mjs
node tools/fight-lab-full-match-diversity.mjs --pairs 5 --seed 730001
```

Final synthetic job fingerprints for this execution only

- Slam `a3a2daa63e7c72d542c1fe745226c3f35cbfdb79b9b552566599ceea5297517e`
- Reversal `95c859ab97732703279375d8189829fb55e08473a24febff9cd2afe66e78fd31`

Supply the [native test pins](../../tools/refinement-video/README.md) including the E01 fitted package, support output and audit to avoid optional skips. No device lab, human playtest, network qualification, full historical repair, production rollout or model training was performed.

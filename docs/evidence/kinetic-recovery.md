# 0.7 Kinetic candidate · stamina, movement and standing combat

The [player guide](../controls.md#catching-your-breath) describes the controls. This pass keeps the 0.5.1 package, 60 Hz simulation and rules 39. Fresh local singles, gauntlet, tag and battle royal bookings record `kineticPolicy: "recovery-v1"`. Training and online matches ignore that option. Existing unmarked recordings retain their movement, stamina and CPU behavior, including at takeover.

## Integration

The first implementation [f328699b932dfc0fe0977629efe3fb70d69a0c92](https://github.com/mbarbine/plathorm-FRWF-2/commit/f328699b932dfc0fe0977629efe3fb70d69a0c92) starts from [b3fe4a05e363ece1106130784f70c5816bd717ae](https://github.com/mbarbine/plathorm-FRWF-2/commit/b3fe4a05e363ece1106130784f70c5816bd717ae), including the contextual object, rope and aerial controls.

The tested revision [4e371121bd4aa6631c033e3d6b029eeb8b1ccf4c](https://github.com/mbarbine/plathorm-FRWF-2/commit/4e371121bd4aa6631c033e3d6b029eeb8b1ccf4c) includes the apron fix, Gym evidence reset, the updated rope and mount behavior and rig runner through [33681d3086c4adbd2750fb2662994d1cbafba9be](https://github.com/mbarbine/plathorm-FRWF-2/commit/33681d3086c4adbd2750fb2662994d1cbafba9be). The later [main review files](https://github.com/mbarbine/plathorm-FRWF-2/commit/a5d503a751c96983b7d1690811a5a640569b29da) are integrated in `96f4aeac4b1cc63f9b5cd845e823fbc2b46fedb3`. Source, tests, package manifest and lockfile are identical to the tested revision at that merge.

## What changes during a bout

- Standing restores 18 stamina per second. Stick magnitude scales recovery down to 13 at full walking speed. A grounded wrestler resting after contact gains 10. The first 24 ticks of a standing knockdown, the contact tick itself, crawling, waking, holds and active attacks give no free recovery. Each wrestler retains their own cap.
- A hard change of direction now has a braking step. Retreating strikes shorten the forward step in proportion to actual backpedaling velocity. Neutral counters favor reachable same-button strikes that can arrive while the opponent is still recovering. The original contact and reply clocks still apply.
- A tired CPU can circle to recover or move into open space along a blocked edge. It returns to pressure at a higher reserve than the one that triggered the rest. A fresh fighter can pursue after hesitating on a breakaway. Adaptation uses the tier and personality delay, ignores spent attacks and preserves the original damage and difficulty settings.
- Directional walking blends authored gait, lateral, backpedal, sprint and fatigue variants on a shared stride clock. A loaded front lift shifts the hips toward the supporting leg. Reduced motion omits this extra transfer.
- Jump landings use the existing 12-tick support and compression sequence. Body mass and jump height affect load. Traction and load affect how much horizontal velocity survives when the match uses movement tuning v2. A stationary jump generates no slide.

## Paired CPU observations

Run `node tools/kinetic-balance.mjs` from the repository root. The sample covers four pairs, both seat orders, all three difficulty levels and seeds 17 and 83. Each comparison uses 48 standard singles openings lasting 30 seconds with the same grip, spacing and surface policies. The command also plays the eight normal-difficulty seed 17 matches through the finish for each policy.

| Observation | Unmarked | Recovery v1 |
| --- | ---: | ---: |
| Fighter ticks under 10 stamina out of 172,800 | 32,117 (18.6%) | 20,148 (11.7%) |
| Attack starts | 1,216 | 1,287 |
| Hits | 881 | 903 |
| Blocks | 163 | 194 |
| Misses | 95 | 109 |
| Ripostes | 65 | 74 |
| Grips | 115 | 128 |
| Longest uninterrupted stretch with both fighters ready | 173 ticks | 190 ticks |
| Full matches reaching a result | 8 of 8 | 8 of 8 |

Time under 10 stamina fell by 37.3% relative to the prior policy. Attack starts rose 5.8% and hits rose 2.5%. The longest stretch with both fighters ready grew by 17 ticks. A ready fighter can still be walking or defending. The sample measures behavior on these seeds and does not establish competitive balance.

An independent comparison stepped each unmarked booking against the separate `33681d3` checkout and each new booking against a fresh match reconstructed from its JSON options. All 96 end states matched in full. A separate regression test plays changed human inputs against a CPU, serializes the booking and input changes, and checks exact state after `resumeAt` for both policies.

## Throw and landing review

The fitted Dockyard Slam test measures Chelsea lifting Wrecking Ball and the reversed weight pairing. The additional pickup dip at tick 31 measured roughly 34 mm and 15 mm respectively. The two boot positions stayed within 1 mm of the reference pose, and both hands stayed within 1 mm of the solved support targets in the tested pickup interval. The normal and reduced-motion traces converge at the landing.

A reversed ringside throw on the far side of the Dome originally let the head enter the apron before the grounded constraint shifted the receiver about 31 cm in a single tick. The front release now blends toward the prone clearance constraint during descent. The camera raises its pitch when the deck would hide a receiver on the far side. Mirrored checks across both seats put the head movement on the landing tick below 2 cm in these fixtures. A separate table fixture still breaks once before the single landing.

These are unedited game frames rendered in headless Chromium with SwiftShader and the original models. The first column captures `f328699` with the previous grip policy. The current column captures `4e37112` with the updated grip policy. Both use Chelsea in seat 2, Wrecking Ball in seat 1, a starting Z of −5.52 m, Grab on tick 1 and Slam on tick 3. The camera is set to Corner. Every intervening half tick was posed for the comparison.

| Simulation tick | First pass | Current |
| --- | --- | --- |
| 46 · loaded | ![First pickup](rendered/kinetic-recovery/first-045.jpg) | ![Current pickup](rendered/kinetic-recovery/current-045.jpg) |
| 68 · descent | ![Apron hides the head](rendered/kinetic-recovery/first-067.jpg) | ![Head clears the apron](rendered/kinetic-recovery/current-067.jpg) |
| 71 · contact | ![First landing](rendered/kinetic-recovery/first-070.jpg) | ![Current landing](rendered/kinetic-recovery/current-070.jpg) |

## Timing and formats

The stock hand-speed check and fight card create unmarked matches. To exercise the fresh local settings too, the same harnesses ran separately with `recovery-v1` and the local policies used by `play()`. No pass threshold, recipe, timing or input changed.

- In the rules 39 hand-speed matrix, both marked and unmarked matches with the same current singles settings completed 1,286 of 1,288 routes. All 46 guarded routes stopped. The 95th percentile was 8 ticks to first Punch contact, 10 for Kick and 15 between linked starts.
- Both exceptions were Young Dale’s six-button routes at a 15-tick cadence, `PPPPPP` and `PPPPPK`. The fifth hit knocked the opponent down and the next press queued a ground action in both policies. No knockdown was suppressed to extend a standing combo.
- All 69 simple-player trials per policy scored a hit within 15 simulated seconds. The median first hit was tick 45 for both.
- A separate four-round exercise with the local settings finished all 28 bookings across standard, two-minute Iron Man, five-minute Iron Man, brawl, tag, battle royal and best of three. Both timed formats reached their specified deadlines. The 4-tick frame samples had finite health, stamina, position and facing.

## Checks and limits

The checks used Linux, Node 26.15.1 and npm 12.2.3. Separate clean worktrees ran the full suite and the targeted checks at `4e37112`.

| Check | Result |
| --- | --- |
| First implementation at `f328699` | All 5,439 Node tests passed and all 252 stock fight-card bookings finished |
| Integrated gameplay at `4e37112` | All 5,457 Node tests passed with zero skips. All 252 stock fight-card bookings finished |
| Focused recovery, fitted bodies, ropes, mounted combat, grip, clearance, rear throws, ringside and table tests | 196 passed, including 16 new tests |
| `npm run test:controls` | 404 passed |
| `npm run test:timing` and `npm run test:contact` | Both passed on the original fixtures |
| `npm run verify:art` and `npm run verify:archive` | Passed for 136 original runtime files, 24 venue assets, 15 responsive images and 6,936 archive entries |
| `npm run test:legacy` and `npm run check:modern` | Both passed |
| `npm run build` | Passed with the existing large-chunk warning |
| `npm run test:rooms` | Local Worker integration passed, including rematch, resume, four-seat and mixed-protocol scenarios |
| `npm run audit:unleashed` | Source inventory passed |
| Keyboard and emulated touch Kick through the entrance, interrupted touch Kick, native impact audio and scheduled mute | Four passed in headless Chromium |

The first browser launch found a stale Vite preview lock. The original PID had exited and the port had no listener. The rerun used the Vite preview lock override in a temporary test configuration with the repository assertions unchanged.

## Active combat and recovery diagnostics

The first extended Quick Match browser run timed out on keyboard input while the Node suite ran concurrently. The isolated run reached 332 additional ticks before the visual audit reported an invalid start. At tick 365 the defender’s Kick press added one of four required escape points. The old observer expected an animation ID for every accepted press, even when a tap only advanced an existing hold’s escape meter.

[The observer repair at a68e588dfc1a2daa1440be9aec3c1b490d7ce637](https://github.com/mbarbine/plathorm-FRWF-2/commit/a68e588dfc1a2daa1440be9aec3c1b490d7ce637) is confined to the visual audit and its tests. Replaying the 12 captured input receipts through both observers preserved all 12 rows and reduced the invalid count from one to zero. The effort still receives zero motion frames. Malformed progress and strikes without valid action IDs still fail. All 46 targeted escape, visual and recovery tests passed.

The unchanged `full-speed-liveness.spec.js` passed on the repaired observer in Chromium 156.0.8078.79 at 960 × 540 with SwiftShader. The test observed 607 advancing ticks over 130.82 wall-clock seconds, 11 articulated strikes after the opening, no invalid visual or gameplay samples and no reported game faults. This is 10.12 simulated seconds at the 1× setting. The rendering environment did not sustain real-time play. The final build, all 406 control checks and the modern boundary check also passed. The full Node suite ran before the observer-only change.

Physical devices and controllers, hardware frame rates, full cross-browser coverage, sustained live-network play, long-session thermal behavior and release certification remain untested in this pass. Keep competitive tuning, production deployment and freeze signoff with the project owner.

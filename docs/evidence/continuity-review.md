# Throw, contact and recovery · review 05

Extract the full folder and open [continuity.html](continuity.html). Start on Riptide at tick 74. Select the boot at tick 66 in the steel barricade recording, then move forward through the collapse. Use the [move index](quality.html) for the seven conditional collision entries and the six existing counter routes.

[Baseline 0b8a645](https://github.com/mbarbine/plathorm-FRWF-2/commit/0b8a645686635cde7896fbf7ccd07b297398ea12) · [Motion and impact e7723f4](https://github.com/mbarbine/plathorm-FRWF-2/commit/e7723f4a01f604c82db95cd7216acc668ce5ca23) · [Rail release ac4f6b9](https://github.com/mbarbine/plathorm-FRWF-2/commit/ac4f6b912b72eb7d24ac55abf919e3eeff970f1e)

## Results

The [current measurements](rendered/continuity/rigs.json) and [prior measurements](rendered/continuity/prior.json) pair the same 400 cases by move, roster order, seat, rig, motion setting and fatigue fixture. The table reports the largest step for each fresh full-rig group. Distances are millimetres and angles are degrees per simulation tick. A large intentional movement and a discontinuity can produce similar numbers. Inspect each sequence before accepting its choreography.

| Route | What to check | Before → current | Judgment |
| --- | --- | --- | --- |
| Riptide | Pelvis rotation, hip and head travel | 34.1° → 24.1°, 324 → 238, 583 → 366 | More of the rotation happens after pickup. The moving boot still travels as much as 520 in one tick. Inspect shoulder overlap from the reverse side. |
| Hook Sweep | Hip and boot travel | 277 → 145, 829 → 202 | Checked runners regain their stance without the second buckle. The worn receiver reels. Its separate peak hip step is 184. |
| Check Hook | Wrist to head joint at contact | 234 → 138 | The taller runner bends into the short counter. The distance measures joint centres. Inspect glove and cheek clearance. |
| Eagle Arch | Boot travel during landing | 120 → 99 | Hip travel still peaks at 263 during the throw. Review the inverted path under a heavier carrier. |
| Prism Arm Drag | Hip at ground contact | 5 → 5 | Stable control case. The far hand and wrist need closer views. |
| Crater Drop | Hip travel and landing boot step | 232 → 225, 114 → 97 | Load settles more gradually. The seven environmental variants below use the same throw. |
| Steel barricade | Boot across flight and landing window | 814 → 288, 176 → 114 | The foot stays on the incoming side through the midline. The collision constraint fades with the collapse. |
| Folding chair | Hip travel | 330 → 191 | Earlier weight transfer reduced the pickup jump. The camera can obscure the chair behind the bodies. |
| Table | Hip at touchdown | 50 → 50 | Board breaks at tick 64. Throw resolves at 69 while the split top is still descending. Keep separate from the floor-only target. |
| Pallet, bin, steps, speaker | Hip at touchdown | ≤5 → ≤5 each | Matched break events and distinct response coefficients. Side angles and debris clearance need broader review. |

For throws, measurement starts on the first thrown sample. For standing counters it starts on the hit. Both run through 20 ticks after impact. The landing window covers the hit and five subsequent ticks. Floor clearance uses estimated head and pelvis radii and fitted ankle heights. No sampled clearance rounded below zero. This does not certify skin, hair, fingers, collision volumes or contact throughout recovery.

## Coverage and limits

- 22 roster pairings in both directions cover all 23 wrestlers. Six counter routes give 264 trials. Examples include 1.69 m Chelsea vs 2.04 m UFO Mark and 73 kg Chelsea vs 181 kg Wrecking Ball. This samples the extremes without enumerating every possible pairing.
- Seven ringside targets × two size pairings × two directions give 28 full-rig trials. An additional 104 runs cover light rigs and reduced motion across all 13 routes. Four runs exercise a worn runner. The observations are deterministic checks of these setups. They do not measure ordinary match hit rates.
- Seed 17, Dome, singles. Each ringside setup positions the pair near existing equipment. Grab at tick 1, empty reserve after the grip, Down + Slam at tick 3. Each throw must resolve with its own break event and both wrestlers must recover. The rail starts 1.7 m away. At the earlier 2.25 m distance Chelsea could miss the rail with Wrecking Ball. The test retains that limitation in its scope.
- Only matched throw and break events drive fixture response. The table can break on descent. A rail blocks the approaching boot until it folds. Material settings are hand tuned for presentation. The articulated rig keeps an authored torso and constrained limbs. Damage, entry cost, clocks, move IDs, historical assets and replay data are unchanged by this batch.
- Chromium WebGL captured 318 current and 102 matched historical images. The 19 Performance and seven Cinema sequences use the real arena and pose graph with scripted local commands. Cinema includes Ringside and Hard Cam at selected ticks. The three silent films contain 221 consecutive frames at 60 ticks/s. Playback speed changes the viewer only. The sampled stills include recovery, while the films stop shortly after impact.
- The rig summaries expose the largest step per measure. Improvements are uneven. For example the light rig on a rail has a larger six-frame landing peak in one pairing, 100 → 122, as it releases the boot after breakage. Full and reduced settings are listed separately. Visible wear is the largest sampled bruise or head injury shader value on the receiver. Crowd response, injury appearance, camera cuts, lighting and shadows remain visual review items.

## Live controls and validation

Node 24.24.0, Playwright 1.66.0, Chromium 158 with software WebGL, local partial checkout. The gameplay captures used the supplied meshes and static assets. The optional fight-lab endpoint was unavailable on the static server. No deployment or live service changes were made.

- Five browser checks passed on the gameplay revision `ac4f6b9`. The app accepted a keyboard grip and one advertised Slam click, a timed keyboard guard and Kick return, the first keyboard Kick with sound persistence and phone Kick both during the intro and after the bell. The simulated phone viewport was 390 × 844. No physical mobile device or hardware GPU was measured.
- The instrumented rerun saved eight actual Overpass poses and five Hook Sweep poses during the draw calls, plus four UI checkpoints. The throw started at tick 399 and landed at 456 for 18.07 HP. The timed guard at 78 led to a sweep at 85 and a hit at 96 for 10.46 HP. The earlier uninstrumented throw selected Quarry Press. The advertised move varies between sessions.
- During capture development a late click on a reused shortcut started a kick after the training grip expired. The test now installs its optional sampler before approaching and locates the live Slam by its label as well as its slot. Both instrumented tests passed on rerun. The 240-tick training grip still expires. This pass did not change that timing.
- The browser rendered separate throw and break events for the table, steps and rail into a stereo offline audio context. Each enabled mix produced a signal. Muting before scheduled playback returned zero on both channels in each case. Perceived volume and room acoustics need listening tests.
- The modern boundary check and all 37 focused motion, exchange, grip and release tests passed. Of 2,693 tests across the 52 available top-level suites, 2,691 passed. Crossfire rules 28, seed 98312 and Yard rules 25, seed 9002 still differ from their historic snapshots. Both actual hashes equal the prior run. No snapshots were changed. Full release qualification remains open.
- The main render set was captured with the first motion change. The rail was captured again with the release follow-up. The report builder checks every recorded route against current simulation output, verifies matching baseline ticks and cameras and checks the measured cohort identities. Changes to the independent round reset did not change these routes.

## Reproduce

Use installed project dependencies, Chromium, ffmpeg and the game's fitted assets. To refresh historical evidence, run the same capture and rig drivers against a separate baseline source tree. Copy only its `before*.js`, `before.json` and `rigs.json` (renamed `prior.json`) into the review directory. Rebuild current data independently.

```sh
# Repository root
node tools/check-modern-boundary.mjs
node --test tests/continuity-review.test.js tests/exchange-review.test.js tests/grip-continuity.test.js tests/release.test.js
node tools/continuity-rigs.mjs
node tools/capture-grips.mjs --continuity
node tools/capture-grips.mjs --continuity-film
node tools/check-continuity-audio.mjs
# Optional refresh of the live captures on a checkout containing the new tests
export FRWF_EVIDENCE_REVISION="$(git rev-parse HEAD)"
FRWF_CAPTURE_CONTINUITY=1 npx playwright test tests/browser/gameplay-evidence.spec.js --grep 'real grapple and advertised slam|timed guard answers with return_sweep_kick' --output test-results/continuity
node tools/continuity-slam.mjs test-results/continuity "$FRWF_EVIDENCE_REVISION"
node tools/build-quality.mjs
node tools/check-continuity.mjs
node tools/check-exchange.mjs
node tools/check-quality.mjs
```

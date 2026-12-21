# Rear releases and interrupted chains

[Open the review](rear.html) · [All moves](quality.html) · [Input matrix](rendered/rear/matrix.json) · [Rig measurements](rendered/rear/rigs.json)

December 21, 2026. The comparison uses the gameplay at 2aab7142 and 1e8e5176. Fresh local singles and royale cards opt into entry-only-v4. Earlier recordings retain the policy on their match card. The test scenes use local singles in the Dome. The keyboard drill follows its own training rules.

## Command and impact results

| Rear release | Throw direction after the switch | Named control | Starts and hits | Flight | Both ready |
| --- | --- | --- | --- | --- | --- |
| [Impact German Suplex](rear.html#german_suplex) | Neutral or back | Smack | 132/132 | 53 ticks | 265 |
| [Titan Full Nelson Slam](rear.html#full_nelson_slam) | Forward | Kung | 132/132 | 49 ticks | 261 |
| [Dome Olympic Slam](rear.html#olympic_slam) | Either side | Slam | 132/132 | 65 ticks | 277 |

The roster matrix uses 22 pairs covering 23 wrestlers, both roles and three command routes. Each starts one metre apart with Grab on tick 1, Dodge on 25 and a release on 30. Reserve is set to zero after entry. The switch completes on 44. Each trial requires one started receipt matching the chosen move, one damaging throw, one fall and both wrestlers ready. These are controlled execution results. Win probability, player timing and live frame rate remain unmeasured.

* [Early Nelson](rear.html#3/Auto/44) used to select a German mid-turn. The three shortcuts now keep their named release across all 19 input ticks. Both roles and tray states passed 36 taps across three touch viewports.
* [Blocked inside hit](rear.html#7/Auto/74) cancels the queued throw. A [new press](rear.html#20/Auto/74) the tick after the block still releases on 74. Three clean inside hits grant one finish credit, including repeated punches followed by a named release.
* [Reversal](rear.html#9/Auto/44) cancels the original owner’s release. The new owner must press again. Reversing at the table caused no damage or break.
* [Rope edge](rear.html#4/Auto/96) now pivots into clear canvas. Maximum impact hip travel fell from 1,813 to 8 mm. Beside the speaker it fell from 631 to 8 mm. Maximum entry wrist travel fell from 372 to 14 mm on Nelson and 153 to 14 mm on Olympic.
* The table split on 89 before the throw landed on 97. Steps, rail, chair, bin, pallet and speaker broke once each on 97. Both slots passed all seven. The [displaced bin](rear.html#16) remained intact and the floor took the impact. The ten scheduled sound checks, including seven rear releases, produced audible signals and zero samples above silence after mute.

## Visual review remains open

Chromium WebGL rendered 476 current stills in 21 scenes, including 11 paired Ringside and Hard cam sequences. Nine previous scenes contain 153 stills. The viewer pairs only the 138 matching Auto ticks. Five continuous clips cover 461 ticks at 60 Hz. Thirteen additional frames came from a keyboard-driven Grab, Dodge, Throw training run. Captures use software rendering, with 400 × 225 arena samples and 480 × 270 live drill samples.

The 44 rig traces compare paired full and reduced rigs over both roles on 11 setups. They record real joint centres. They cannot certify finger placement, clothing penetration or human weight perception. Watch the far wrist on the Nelson, Olympic rotation (15.4° peak hip step), the chair (37 mm hip step at impact), the German’s far boot on the rail (311 mm peak travel), and occlusion when the rope-side pivot points down the camera axis. The turnbuckle and official can hide a shoulder at ringside. Crowd response, visible wear, lighting, shadows, real-time slow motion, hardware performance and every possible object / wrestler pairing still require review.

## Reproduce from the repository root

Use the repository dependencies, Playwright Chromium and ffmpeg. Keep the recorded before files when regenerating the current set.

```sh
# tools/capture-grips.mjs
node --test tests/rear-review.test.js
node tools/rear-matrix.mjs
node tools/rear-rigs.mjs
node tools/capture-grips.mjs --rear
node tools/capture-grips.mjs --rear-film
FRWF_CAPTURE_REAR=1 npx playwright test tests/browser/rear.spec.js --workers=1 --output=test-results/rear
node tools/rear-live.mjs test-results/rear
node tools/verify-grip-pad.mjs
node tools/check-continuity-audio.mjs
node tools/build-quality.mjs
node tools/check-rear.mjs
```

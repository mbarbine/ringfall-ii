# Corner aerials · review 02

Open [aerial.html](aerial.html) in the extracted library. Select a move and a situation. The Film choice has continuous playback, contact and settle jumps, and single-tick stepping. Select a still to zoom and use the arrow keys to compare frames. The [register](quality.html) and [CSV](move-quality.csv) retain 539 move IDs. Filter for Aerial batch to isolate these four. The separate 38 flight-category entries and unrelated combos remain open.

## What changed

The dive holds its sideways chest-first shape through contact. The missile kick carries its leading boot through extension, then recovers onto a bent support leg. An evade used to remove the attack pose as soon as the rules switched to stun. Both straight launches now follow through independently of the fleeing receiver. The elbow leads with the shoulder and retains the elbow point through the final joint solver. The descent to concrete spans the last half of flight. The frog splash keeps its existing approach.

Each successful dive drives a distinct torso fold, shoulder roll, constrained limb impulse, local slow motion and crowd response. The worn-body scenario increases the protective fold. A valid pair of strike and landing events is required for the new receiver pose. The lightweight rig uses authored follow-through. The full rig uses the existing constrained physics. Reduced motion bypasses the added sell and slowdown. Online and training retain normal speed. No new move or change to attack timing, damage, stamina or hit selection.

| Move | Perch input | Standing starts / hits | Standing contact tick | Before → after, mm | Ready, diver / opponent | Local rate | Heat |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Domefall Dive | Jump | 44 / 44 | 59 | 728 → 355 | 139 / 187 | 0.64× | 30 |
| Top-Rope Missile Kick | Kick or Kung kick | 44 / 44 | 65 | 422 → 195 | 129 / 193 | 0.76× | 28 |
| Neon Drop Elbow | Punch or Smack | 44 / 44 | 61 | 638 → 202 | 120 / 189 | 0.57× | 31 |
| Skyline Frog Splash | Grapple or Fly | 44 / 44 | 68 | 291 → 291 | 133 / 196 | 0.51× | 33 |

The timing, heat and before/after distances use Chad vs Dale, seat one, Dome, seed 17. Start is tick 32. The measurements are from the boot joint, elbow or torso to a point 22% from the receiver’s chest toward the pelvis. They are center distances. They cannot establish skin contact or rule out penetration. A straight dive at a downed target crosses the legs, so also check the distance to the nearest thigh or shin segment. The splash’s unchanged distance is intentional. Review its receiver after impact.

## Outcomes and remaining work

- The [matrix](rendered/aerial/matrix.json) covers 22 pairings with each wrestler taking each role, 44 directions and all 23 built-ins. Dome and Turkey Dome and four corners are sampled across pairings. This is not a full cross-product.
- 1,452 runs produced 1,012 hits, 176 guards with chip damage, 176 movement misses with zero defender damage, 44 interrupted perches and 44 safe descents. Both players reached ready in every run. Each move had 44 standing attempts, 44 starts and 44 hits in its undefended fixture. These percentages describe test cases only.
- Standing, down, body injury, guard, evade and ringside apply to each move. Directional Jump selects the splash in the tested direction. Alternate inputs and the other directional routes have command coverage. The receipts distinguish the attack’s HP loss from any additional surface loss. Guards and misses have no new impact wear or slowdown.
- The [rig measurements](rendered/aerial/rigs.json) cover 352 trajectories from tick 25 through impact +32. Every sampled diver head, chest, pelvis and ankle clearance rounds to at least 0 mm. Watch the elbow’s rapid approach on a prone receiver and inspect the shortest boot-to-leg and splash-to-torso distances for overlap. A nonnegative landmark clearance cannot certify the mesh.
- The 298 rendered stills include Auto on Performance and matching Ringside and Hard cam pairs on Cinema. All sampled heads and pelvises project inside the frame. Near ropes obscure part of several Ringside angles. Hard cam is often clearer. Compare skin, garment detail, shadows and injury visibility across presets. Heat and bruise shader values are signals only. Audience timing, sound, actual game-speed pacing, props and physical device feel still need review.
- Four silent 60 Hz clips retain every simulation tick through the diver’s return to ready plus eight ticks. They run at a constant sample rate. Local slow motion returns to normal in eight ticks and is tested independently. Four separate keyboard screenshots show the match screen after recovery. Opening and closing ticks of the screenshot interval are recorded because simulation continues during capture.

## Reproduce

Use the repository assets and dependencies with Playwright Chromium and ffmpeg. Run from the root. Keep the existing eight before images in rendered/aerial/before.js. Only the new samples are regenerated.

```sh
# Repository root
node tools/check-modern-boundary.mjs
node --test tests/aerial-batch.test.js tests/quality-aerial.test.js tests/corner-aerial-receiver-rig.test.js
node tools/aerial-matrix.mjs
node tools/aerial-rigs.mjs
node tools/capture-grips.mjs --aerial
node tools/capture-grips.mjs --aerial-film
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:gameplay-evidence -- --grep 'corner aerial'
node tools/aerial-keyboard.mjs test-results
node tools/build-quality.mjs
node tools/check-aerial.mjs
node tools/check-quality.mjs
node tools/check-roster.mjs
```

## Capture scope

December 21, 2026. The original standing and prone frames use 1c5d328a089a5ed3f636345bbf2fd68b3caa0c41. Updated frames use the aerial worktree, reconciled with main through a11d8ba309f5a3051fc661541176dfd4848a5e32. The four films contain 553 fixed ticks. The keyboard checkpoints include the working revision, training seeds and press and action IDs. Captures used Linux x64, Node 24.24.0, Three 0.187.0, Playwright 1.66.0 and Chromium 158.0.8127.0 with SwiftShader. Arena captures are 400 × 225. Match-screen captures use 960 × 540.

The runner used selected repository sources and assets, a static server with a Three import map and the repository’s gameplay spec with the Playwright test import pointed to the installed runner. The local server did not provide the optional Fight Lab API. Initial default-compositor runs reached recovery but timed out taking screenshots. Software compositing was used for the saved keyboard run. Substantial frame gaps on the software renderer prevent a live performance judgment. No production build, physical GPU, room, touch, gamepad, audio or deployment acceptance is implied.

The original GLBs were loaded from the repository. Chad’s SHA-256 is e7138c119bf8bea5879cba1211772177926cb91e2ad78632a43705a259e131be. Dale’s is c0c3a90a20fd5c8fa7080267a96ea0c2a954d5ec94c8f2b7dc802be1565107c7.

Selected Node run with 3 workers took 64 seconds. 2,616 of 2,618 tests passed with zero skips. The Yard seed 9002 rules 25 and Crossfire standard seed 98312 rules 28 snapshot mismatches reproduced on the unmodified runtime at 9599da681aef12dd69517adc2661341170e263d8. Expected snapshots and archived authorities remain unchanged. See the December 21 notes in the repository’s responsive-controls report for the macOS reference environment. The modern boundary check passed after removing the redundant version comparison from movement tuning in the current-only constructor. The roster grip checks use main’s concurrent rack clearance fix.

All 1,452 scripted runs produced the same serialized match state at the end of the sequence as the unmodified simulation at 9599da681aef12dd69517adc2661341170e263d8. This checks match-state preservation for this batch separately from the older snapshot discrepancies. The keyboard spec passed four of four tests in 3.5 minutes with software compositing. Each recorded press 2, action instance 2, three articulated samples in the initial motion check, one hit and a return to ready. The measured 95th percentile frame intervals ranged from 564 to 1,204 ms on this runner.

| Key | Trigger tick | Hit tick | Recovery screenshot interval | Training seed |
| --- | ---: | ---: | ---: | ---: |
| Space | 271 | 298 | 408–458 | 2812766514 |
| K | 279 | 312 | 416–466 | 1994606253 |
| J | 271 | 300 | 386–436 | 3408216841 |
| L | 263 | 299 | 392–443 | 3872137053 |

The offline viewer checks decoded all images, opened all four clips, sought the contact tick at quarter speed, advanced and rewound by one tick, and exercised the small-screen layout. The roster and ground library checks also passed.

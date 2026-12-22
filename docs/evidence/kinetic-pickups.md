# 0.7 Kinetic · Atlas and Wrecking Ball

[Controls](../controls.md#striking-after-a-dodge) · [Earlier motion review](kinetic-follow-through.md) · [Changed measurements](kinetic-pickups.csv)

The [previous pass](kinetic-follow-through.md#measurements) flagged two cases. Atlas crowded Chelsea during the rear pickup. Wrecking Ball’s front throw left too much of the receiver’s rotation for the last few ticks. The comparison below uses the same inputs and the same camera for each pair.

| Source | Revision |
| --- | --- |
| Main including PR #106 | [6dc6d2fd894ca3dbe535bac206c7b3997a7c9683](https://github.com/mbarbine/plathorm-FRWF-2/commit/6dc6d2fd894ca3dbe535bac206c7b3997a7c9683) |
| Motion and crowd changes | `d02e4e256f1e4c29095b0b1afbf81f94793d5cec` (local) |
| Portrait camera fix | `80a9e3613ba6a86df32e8d404b97cc1f8f7ab720` (local) |
| New main with PRs #105 and #107 | [e851ddd61febfa30aa1b16b210bf2c268e6c064f](https://github.com/mbarbine/plathorm-FRWF-2/commit/e851ddd61febfa30aa1b16b210bf2c268e6c064f) |
| Input integration | `ff9173e644b19799ba1931daf603e56e8f3efafb` (local) |
| Main with the facial animation pass in PR #108 | [54efee32cda566a44bf12b94fda73b206be449d2](https://github.com/mbarbine/plathorm-FRWF-2/commit/54efee32cda566a44bf12b94fda73b206be449d2) |
| Runtime tested with PR #108 | `a3def44ca850ee70f5eeb5175efa2ea8c9cdeb37` (local) |
| Main with research and documentation updates | [059f1e60a6f0ded3d440aea62594501b6fcce53c](https://github.com/mbarbine/plathorm-FRWF-2/commit/059f1e60a6f0ded3d440aea62594501b6fcce53c) |
| Final runtime | [017c87a6a928880cac6fc02eda5441a700b3f575](https://github.com/mbarbine/plathorm-FRWF-2/commit/017c87a6a928880cac6fc02eda5441a700b3f575) |

## Matched frames

Atlas now guides the receiver around his shoulder before turning them upside down. The lift returns to the original centreline before the apex. Wrecking Ball eases the hands off the receiver sooner and spreads rotation across the descent. His rear release and rack holds keep their existing paths. Both changes use the existing `response-v2` policy.

| Scene and tick | 6dc6d2f | d02e4e2 |
| --- | --- | --- |
| Rear pickup from Ringside, 58 | ![Chelsea’s head overlaps Atlas’s face](rendered/kinetic-pickups/atlas-before.jpg) | ![Chelsea passes beside Atlas’s head](rendered/kinetic-pickups/atlas-after.jpg) |
| Same pickup from Crane, 58 | ![Little space between the heads](rendered/kinetic-pickups/crane-before.jpg) | ![Both heads visible from above](rendered/kinetic-pickups/crane-after.jpg) |
| Front release from Ringside, 68 | ![Atlas is still angled up](rendered/kinetic-pickups/release-before.jpg) | ![Atlas has started tipping back](rendered/kinetic-pickups/release-after.jpg) |
| Descent from Ringside, 70 | ![Atlas’s shoulders are still well above his feet](rendered/kinetic-pickups/descent-before.jpg) | ![Atlas is closer to horizontal](rendered/kinetic-pickups/descent-after.jpg) |

The frames use the repository’s Dome and character models in Chromium with Performance graphics and lightweight rigs. Replay `signatureSequence` with seed 17 for Atlas against Chelsea from the rear and Wrecking Ball against Atlas from the front. Use the first player as the owner and sample the half tick between successive poses. The measurements below use full rigs unless indicated.

The initial review covered 96 candidate frames and 20 earlier frames from approach through recovery. The overhead view shows the extra room beside Atlas’s shoulder. By tick 70 of the front release, Atlas’s back is closer to parallel with the mat. The reverse views used reduced motion. The side views still overlap at the shoulder during the lift.

A further 58 frames covered rope-side landings in both directions, a floor exchange, four wrestlers in the ring, reduced motion and a referee counting a cover. A spectator enters the edge of the Apron view on approach. No spectator hid the landing in these samples. This is a visual check of selected angles.

After integrating the new arena code, I reviewed 62 more frames and repeated 18 of them on main for comparison. The sampled landings stayed in view. During the near-rope cover, the referee crouches behind the wrestlers and the counting arm is partly hidden from this angle.

| Four wrestlers in the Dome | Apron view on the floor | Cover near the ropes |
| --- | --- | --- |
| ![Crowd and signage behind a four-person match](rendered/kinetic-pickups/crowded.jpg) | ![Floor landing in front of the apron](rendered/kinetic-pickups/floor.jpg) | ![Referee partly behind the wrestlers](rendered/kinetic-pickups/cover.jpg) |

## Fitted motion

The full rig checks use world-space joint positions and report millimetres rounded to the nearest integer. Each peak is the largest movement from one 60 Hz step to the next. Clearance is the minimum distance between head joints over the measured sequence. These measures do not establish complete mesh clearance.

| Dome, seed 17, both seat orders | Previous | Candidate |
| --- | ---: | ---: |
| Atlas lifting Chelsea from behind, head clearance | 176 | 275 |
| Wrecking Ball throwing Atlas from a front grip, receiver head step | 374 | 309 |
| Same release, receiver hip step | 282 | 218 |
| Same release, owner wrist step | 219 | 203 |
| Same release, receiver hip step during landing | 19 | 17 |

The rear lift still starts on tick 44 and lands on 103. The front throw still starts on 30 and lands on 75. With lightweight rigs and reduced motion, Atlas and Chelsea’s closest head spacing was 269 mm. The tests for both seat orders are in `tests/kinetic-follow-through.test.js`.

Across 460 full-rig traces, 16 changed one or more peak measurements. All lift and event ticks, peak hip heights and grip support measurements matched. Twelve traces improved peak head and hip movement. Seven improved wrist movement. None increased any of those three peaks. Wrecking Ball throwing Chelsea from the front showed 1 mm more hip movement during settling in each seat, from 17 to 18 mm.

The [CSV](kinetic-pickups.csv) lists the changed rows. `low` is head separation, `hand` is owner wrist travel, `settle` is the largest receiver hip step from the event through 18 ticks later and `support` is the gap to the grip target where samples exist. Reproduce with `signatureRig` in `tools/signature-rigs.mjs`, using both seats, both targets for each of 23 owners, and standing, front, rear, reverse and floor starts. The largest remaining head step was 352 mm on Britt’s front release against Wrecking Ball. The smallest separation was 193 mm on Nova’s rear lift of Chelsea.

A separate check compared serialized match state on every tick of 48 sequences, including opposite ringside starts. All 11,900 states matched between e851ddd and ff9173e. I repeated all 460 full-rig traces on a3def44 after the facial updates. The measured results matched the earlier candidate exactly. This comparison covers only the new presentation changes. The [local combat changes](kinetic-response.md) are already in [PR #106](https://github.com/mbarbine/plathorm-FRWF-2/pull/106).

## Portrait camera after a slam

In the 390 × 844 Chromium training check, the throw connected and the drill offered Cover, but the wrestlers almost disappeared. The camera had pulled back to keep the prone wrestler in frame. Fog still used the camera position from before that correction.

The matched frames below show the Eagle Arch landing on tick 479. The camera target is 21.78 m from the final lens. The fog used to become opaque at 18.67 m. It now starts at 22.76 m and keeps the Dome’s 13 m fade. Camera position, fighter positions and impact tick were unchanged. Earlier rules keep their original depth calculation.

| Before, d02e4e2 | After, 80a9e36 |
| --- | --- |
| ![The landing is hidden in the fog](rendered/kinetic-pickups/portrait-before.jpg) | ![Both wrestlers visible at the same tick](rendered/kinetic-pickups/portrait-after.jpg) |

To reproduce the sampled replay, start the Dome throw drill with Chad and Dale on seed 554733115. Press Kick on tick 116, move right on ticks 213–270, press Grab on 351 and Slam on 424. Sample Performance mode with the automatic camera on ticks 455, 479, 499 and 530. The matched captures use a snapped camera. The browser journey uses the live camera and checks that the target stays in front of the fog throughout the sampled sequence. On 80a9e36 the smallest margin was 0.59 m across 81 phone samples and 0.62 m across 60 desktop samples. These live runs drew an underhook suplex and a turntable whirl respectively.

## Crowd rendering

The integration keeps the [arena updates from main](arena-life-2026-12-21.md), including per-fan emotions, compact and reduced-motion responses, signage and referee direction. The renderer uses the spectator’s original seat number for timing and allegiance. It waits for the camera’s final position before calculating gestures, then writes visible spectators directly into the draw buffers. A shirt upload is needed only when a visible slot changes seats or the booking changes. Shadow and multi-view passes keep their original seat order. The arena review reports the instances submitted in the current view. When called without a camera pass, the gallery draws immediately.

In 360 paired samples on e851ddd and a3def44, all visible instance data matched, including transforms, angles, body attributes, shirt data and shadows. The samples varied camera angle, compact mode, reduced motion, seed and the lift cue. The two revisions use the same crowd inputs. The test also covered the path without a camera cut.

For a separate CPU measurement, I used the Dome crowd model and 14 fixed fighter landmarks. A 43° camera orbited at a 12 m radius and height of 2 m. Each block warmed up for 100 frames, then timed 4,000 compact gallery and sightline updates. The order was A, B, B, A, A, B, B, A.

| Build | Four blocks in ms | Median per frame |
| --- | --- | ---: |
| A · e851ddd | 216.55, 221.65, 217.50, 211.53 | 0.0543 ms |
| B · a3def44 | 349.74, 140.15, 150.28, 136.83 | 0.0363 ms |

The median CPU cost fell by 33%, about 0.018 ms per frame in this test. The first candidate block was slower than any baseline block and is included. This check excludes GPU drawing and other game work.

## Verification

Node 26.15.1, npm 12.2.3 and lockfile SHA-256 `533e11750fef72cdca712fa2da4e87a9ec0d47aa3399019d6d1e679e9a1c9d83` were used throughout. Test groups overlap.

The full suite ran on local integration `6ead097db62c0c3e962ed0d8381e666531dc0452` while main picked up PR #106 and release verification updates. Its game source and public assets matched d02e4e2 exactly. The subsequent changes were the portrait fix and main’s held Escape, strike queue and facial animation updates. The table separates the runs.

| Local check | Result |
| --- | --- |
| `npm test` on 6ead097 | 5,606 passed, zero failures or skips. All 252 CPU bookings across seven formats completed |
| `npm run test:controls` on ff9173e and a3def44 | 410 passed, zero skipped |
| Focused tests | 169 passed on d02e4e2 with updated release tests and 205 on ff9173e with input regressions. 212 passed on a3def44, including face, arena, input and Kinetic tests. No skips. |
| `npm run test:timing` and `npm run test:contact` on ff9173e and a3def44 | Passed |
| Production build and `npm run test:rooms` on ff9173e | Passed local Worker checks including four seats, mixed protocols, rematch, resume and forfeit. Vite still warns about large bundles |
| `npm run verify:art` and `npm run verify:archive` on ff9173e and a3def44 | Passed, including 6,936 archive entries |
| `npm run test:legacy`, `npm run check:modern` and `npm run audit:unleashed` on ff9173e and a3def44 | Passed |
| Chromium | Ten passed on 80a9e36, covering the opening Kick, CPU interruption, native sound and mute, keyboard focus, desktop and phone throw drills and referee tracking. The phone drill and held Escape passed on ff9173e. The phone drill and entrance expression handoff to Kick passed on a3def44. |

For replay compatibility, each policy ran 16 sequences of 900 ticks across singles, gauntlet, tag and battle royal, with both starting seats and seeds 17 and 83. The input stream included movement, Dodge, Punch, Kick, Guard, Grab and Slam. The CPU took over from tick 481 through 720 before player input resumed. The comparison serialized the complete match state after each step.

- Unmarked and `recovery-v1` matches matched main at e851ddd on all 28,800 ticks.
- `response-v2` matches reproduced all 14,400 ticks on ff9173e after serializing and reloading the starting options and commands.

The browser checks used the static build, one Playwright worker, a temporary Vite preview config with the lock override, and Chromium 156.0.8078.79 with SwiftShader on a two-CPU host.

The isolated `full-speed-liveness.spec.js` run passed on a3def44. A 960 × 540 Performance Quick Match at 1× advanced 607 ticks in 60.65 seconds. Across 29 samples, the median frame gap was 461.1 ms and the 95th percentile was 568.4 ms. Draw submission took 4.5 ms at the median and 33.5 ms at the 95th percentile. The software renderer managed about 10 ticks per wall second, well below the 60 needed for real-time playback.

After the research update on main, I verified that 017c87a and a3def44 have identical `src`, `public`, `tests`, package and lockfile contents. The 13 motion review tests from the research update also passed on 017c87a.

Physical devices, hardware GPUs, hosted multiplayer, the rest of the browser suite, Node 24 parity and release qualification were not run in this pass. The full suite was not repeated after the camera, input and expression changes. This record covers local validation only.

# 0.7 Kinetic · Signature releases and control cues

[Controls](../controls.md#striking-after-a-dodge) · [Earlier Impact review](impact-review.md) · [Previous Kinetic measurements](kinetic-response.md)

This is an unreleased branch review. It covers the four flagged signature sequences in the Impact review, the feedback players see during recovery and the cost of rendering arena surfaces.

| Revision | Role |
| --- | --- |
| [a13cefe6af26798f60f443dce63e935cdba2734a](https://github.com/mbarbine/plathorm-FRWF-2/commit/a13cefe6af26798f60f443dce63e935cdba2734a) | Fetched main through PR #104 |
| [2eafc1a95f044f4658703ed2c40c4604bd333332](https://github.com/mbarbine/plathorm-FRWF-2/commit/2eafc1a95f044f4658703ed2c40c4604bd333332) | Comparison build after integrating main into the prior Kinetic branch |
| [a877c83abef964ce8e181bf504cd4956634483d1](https://github.com/mbarbine/plathorm-FRWF-2/commit/a877c83abef964ce8e181bf504cd4956634483d1) | First pass on Vex, reversal recovery, control cues, HUD and venue filtering |
| [60e8180a365cf9bd9ef42733c113ccf0149d6f12](https://github.com/mbarbine/plathorm-FRWF-2/commit/60e8180a365cf9bd9ef42733c113ccf0149d6f12) | Tested runtime including Dale’s hand placement |
| [16ebb8ade0f544f4b890ed9c3d1f702504ff86a8](https://github.com/mbarbine/plathorm-FRWF-2/commit/16ebb8ade0f544f4b890ed9c3d1f702504ff86a8) | New main commit for keyboard focus during play |
| [029d20dafc2827fb5104afaad9d903cb07dcb2ca](https://github.com/mbarbine/plathorm-FRWF-2/commit/029d20dafc2827fb5104afaad9d903cb07dcb2ca) | Integrated candidate with the focus change |

## What changed

- In a new local match, **Queue Punch or Kick** appears during the last six ticks of an ordinary Dodge. A queued reply names the strike. Guard or Run cancels it. A timed weave retains its own return. The cue shares the timing and target checks used by the command queue.
- **Guard down** distinguishes holding the button from actually blocking while exhausted. Standing or walking restores reserve. A held Guard returns at four points, without a new parry attempt.
- On `response-v2` cards, Vex releases the supporting hands over a longer part of the turn. The receiver unwinds sooner after the apex and reaches the original landing pose. The rear version keeps the hips supported through the release.
- After a close reversal, both wrestlers can lean away from one another by up to 0.14 radians at the abdomen. The pelvis and boots stay anchored. Dale’s near hand follows the outside of the thigh when the original hold would fold his elbow beyond its limit.
- Performance turns off anisotropic filtering on the venue’s own texture maps. Adaptive and High detail restore the device limit up to 8×. Shared gear and hair keep their settings. The HUD avoids rewriting unchanged stats, clock, crowd and range text or the Guard button’s pressed state.

## Matched replay frames

The captures use original game assets and the game’s WebGL renderer in Chromium with SwiftShader. Both runs use the Dome and seed 17. Frames below use Performance mode at 400 × 225, with half-tick poses between recorded states. The Dale detail uses the same fixed inspection camera on both sides at 640 × 360. It is a diagnostic view.

| Scene and simulation tick | Integrated baseline | Candidate |
| --- | --- | --- |
| Vex from a front grip, 60 | ![Wrecking Ball rotating above Vex](rendered/kinetic-follow-through/vex-front-before.jpg) | ![Wrecking Ball rotating into a flatter descent](rendered/kinetic-follow-through/vex-front-after.jpg) |
| Vex from behind, 73 | ![Vex falling below Chelsea during the release](rendered/kinetic-follow-through/vex-rear-before.jpg) | ![Vex supporting the release from planted feet](rendered/kinetic-follow-through/vex-rear-after.jpg) |
| Wrecking Ball counters John, 76 | ![Heads crowded together after the reversal](rendered/kinetic-follow-through/john-before.jpg) | ![Both wrestlers leaning back with their feet planted](rendered/kinetic-follow-through/john-after.jpg) |
| Same reversal from Crane, 76 | ![Overhead view of the crowded guard](rendered/kinetic-follow-through/john-crane-before.jpg) | ![Overhead view of the corrected guard](rendered/kinetic-follow-through/john-crane-after.jpg) |
| Dale lifts Wrecking Ball, 55 | ![Wrist disappearing behind the thigh](rendered/kinetic-follow-through/dale-before.jpg) | ![Open hand clearly visible on the thigh](rendered/kinetic-follow-through/dale-after.jpg) |

The first three candidate pairs were captured on a877c83. The overhead and Dale captures used the 60e8180 source. The two builds differ only in Dale’s grip correction and its assertions. The rear release now keeps Vex upright. John and Wrecking Ball still look close from Ringside. The overhead view makes the extra clearance easier to see.

## Measurements

Use `node --test tests/kinetic-follow-through.test.js` for the focused checks. The paired tests use `signatureRig` with both seat orders on full rigs and on lightweight rigs with reduced motion. The table uses the full rigs in scenes 32–35 of `tools/signature-sequence.js`. Distances are rounded to millimetres. Travel is the largest distance in one 60 Hz simulation step. The support error is the distance between a hand joint and a fitted target during the loaded interval.

| Measurement | Baseline | Candidate | Event tick |
| --- | ---: | ---: | ---: |
| John reversal, minimum head joint separation | 151 | 274 | 60 |
| Vex front, receiver head travel | 429 | 336 | 68 |
| Vex front, receiver pelvis travel | 294 | 216 | 68 |
| Vex front, owner wrist travel | 217 | 202 | 68 |
| Vex rear, receiver head travel | 275 | 238 | 82 |
| Vex rear, owner wrist travel | 244 | 194 | 82 |
| Dale front, largest support error | 88 | 0 | 83 |
| Dale front, owner wrist travel | 159 | 162 | 83 |

Dale’s support error rounds to zero against the adjusted target. The wrist moves 3 mm farther at its peak. Joint measurements cannot rule out every mesh intersection. The earlier Impact report measured 89 mm for Dale on its own build. The integrated baseline here already includes the prior Kinetic work.

The [460 paired traces](kinetic-signatures.csv) cover 23 owners, two targets, both seats and five routes. To repeat them, run `node tools/signature-rigs.mjs` in separate checkouts at 2eafc1a and 60e8180, then compare `docs/evidence/rendered/signatures/rigs.json` by action, target, seat and route. The tool overwrites that generated file in its checkout. In the CSV, `low` is minimum head separation, `settle` is maximum pelvis travel from the event through 18 subsequent ticks, and `support` is meaningful only when the sample count is positive.

All 460 lift and event ticks matched. The largest head step fell from 429 to 374 mm, the largest hip step from 294 to 282 mm and the largest wrist step from 244 to 233 mm. No trace increased peak head or hip travel. Six increased peak wrist travel by at most 3 mm. The smallest head spacing across the roster rose from 151 to 176 mm. Review Wrecking Ball’s front release against Atlas around ticks 70–71 and Atlas’s rear lift against Chelsea for the remaining extremes.

For the three featured owners against Chelsea and Wrecking Ball, the baseline and candidate produced **17,250 identical serialized match states in 72 sequences**. This comparison used both seats and standing, front, rear, reverse, floor and opposite starts. The tests also assert that posing does not change the simulated match.

An additional 84 frames covered a mirrored throw, a ringside landing, a four-wrestler ring, a change of direction, a jump, a blocked kick, a Dodge reply and reduced motion. Ten further frames followed a cover and the counting official near the ropes. The landings remained visible in these samples. The referee partly overlaps the far wrestler from some angles.

## Counterplay and stamina

`node tools/kinetic-balance.mjs` ran the four roster pairs in both seat orders on three difficulties with seeds 17 and 83. Each policy had 48 openings of 30 seconds, plus eight bookings continued to a result. Opening totals matched the previous Kinetic run. All 24 continued bookings ended on the same ticks and by the same methods as before. These are samples from deterministic CPU play.

| Policy | Attacks | Blocks | Ripostes | Grips | Fighter ticks below ten stamina |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unmarked | 1,216 | 163 | 65 | 115 | 32,117 |
| Recovery v1 | 1,287 | 194 | 74 | 128 | 20,148 |
| Response v2 | 1,218 | 195 | 96 | 141 | 21,305 |

This pass keeps the existing reaction delays, fatigue rates, queuing rules, recorded policy and fixed 60 Hz simulation. The proposed direct-action cancellation change in PR #105 remains separate.

## Verification

The final runtime was tested with Node 26.15.1, npm 12.2.3 and the checked-in lockfile (SHA-256 `533e11750fef72cdca712fa2da4e87a9ec0d47aa3399019d6d1e679e9a1c9d83`). The initial full run on a877c83 was superseded by a fresh run on 60e8180 after Dale’s grip change. The table covers 60e8180. Test groups overlap.

| Check | Result |
| --- | --- |
| `npm test` | 5,553 passed, zero failures or skips. All 252 CPU bookings completed across seven formats |
| `npm run test:controls` | 409 passed, zero skipped |
| `npm run test:timing`, `npm run test:contact` | Both passed |
| `npm run test:rooms` | Passed local Worker tests for four seats, mixed protocols, rematch, resume and forfeit |
| Production build and `npm run audit:unleashed` | Passed. Vite still warns about large bundles |
| `npm run verify:art`, `npm run verify:archive` | Passed, including 6,936 archived entries |
| `npm run check:modern`, `npm run test:legacy` | Both passed |
| Chromium entrance and native audio checks | Four passed, covering the keyboard and emulated touch Kick, a CPU interruption and scheduled sound cancellation on mute |
| Extra local Playwright check | Passed. From Quick Match with entrances off, press Q, wait for the Dodge cue, then press K. The coach displayed and cleared the queued Kick. The browser clock advanced in 17 ms increments for this check |

**After integrating 16ebb8a**, the only additional runtime change stops the hidden match desk accepting focus during play. On 029d20d the static build, 409 control tests, 93 focused tests, art and archive verification, modern boundary, legacy checks and source audit passed. Seven browser checks passed, including the three entrance Kick cases, native audio and three keyboard journeys through live play, sound, pause, the desk and the archive. The full Node, fight-card and local room suites were run on 60e8180 before this two-line navigation change.

Browser checks used the local static build, one worker and a temporary Vite preview configuration with the preview lock override. The normal-speed run below used the real browser clock. Physical phones, hardware GPUs, hosted multiplayer, the remaining browser suite and release qualification were not run. No production deployment or merge to main was performed.

## Rendering under load

On 029d20d the isolated `full-speed-liveness.spec.js` check passed. Chromium 156.0.8078.79 used SwiftShader on a two-CPU host, a 960 × 540 viewport, Performance graphics and 1× speed. Quick Match advanced 603 ticks in 62.99 seconds. No runtime, shader or asset failures were reported.

| Live observation | [Earlier run on ecec10d](kinetic-response.md) | 029d20d |
| --- | ---: | ---: |
| Observed simulation ticks per wall second | 8.00 | 9.57 |
| Sampled frames | 34 | 30 |
| Median frame gap | 578.2 ms | 459.5 ms |
| 95th percentile frame gap | 639.5 ms | 564.1 ms |
| 95th percentile draw submission | 33.4 ms | 37.7 ms |

These are two separate live runs. Input timing and match events varied. The high-end CPU submission time increased even as the observed frame gaps decreased. The host still falls far short of real-time playback. A 60 Hz simulation needs 60 ticks per wall second.

A separate fixed-scene check isolated venue filtering on the same build. Chad and Dale stood in the Dome at tick 30, with a 624 × 351 drawing buffer. The scene and camera stayed fixed for 206 draw calls and 269,381 triangles per frame. Only the 12 venue maps changed. The test alternated 8×, 1×, 1× and 8× in four ten-frame blocks. It discarded the first two frames in each block and synchronized each draw with a one-pixel WebGL readback. Across 16 retained draws per setting, the median fell from **540.5 ms to 434.5 ms** (19.6%). See [individual samples in milliseconds](kinetic-filter-samples.json). The trade-off is softer detail on oblique arena surfaces. Hardware GPU results remain open.

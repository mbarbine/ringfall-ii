# Ground combat review

Start with [quality.html](quality.html) in an extracted copy of the review library. Select **All moves** for the 539 IDs, filter by group or evidence, then select a review category. A sequence search also finds the other moves that share a recorded path. [move-quality.csv](move-quality.csv) contains the same register. The seven mounted events have their own tab and are excluded from the registry total.

## What was exercised

Each of the 23 built-ins appears in both roles across 22 size-mismatched pairings. The 44 directions sample the roster without enumerating every pair. The Dome fixtures use seed 17 and the normal local combat command resolver. They start with a downed opponent and the attacker already in position. Four directional Slam actions and the five-strike mount use Open Rules. No physical button, approach, online session or frame budget is qualified here.

| Situation | Attempts | Expected result |
| --- | ---: | --- |
| Fresh, undefended | 484 | 440 hits and 44 damage-free hair drags |
| Injured, undefended | 484 | Same identities with higher damage on strikes |
| Guard | 440 | 440 blocks and zero damage |
| Escape | 484 | 396 evades and 88 escaped grips with zero damage |
| Both at ringside | 440 | 396 concrete hits without deck events and 44 grips |
| Two mounted combos, bridge, Open Rules, rear switch | 220 | Exact ordered event IDs, side changes and returns to ready |
| Total | 2,552 | All started and both wrestlers returned to ready |

The injured fixture sets 45 HP, 42 poise and 0.62 body wear on both sides. The HP difference includes those starting conditions. A separate side-specific test holds other variables constant. The presentation protects an already sore region. Neither the new motion nor the review tools change combat damage or recovery timing.

The matrix checks event gaps, duplicates, missing loss, damage on a miss, damage on guard and the sum of hit loss against actual HP. The rear slam also has a separate canvas charge. The hit percentage uses only fresh, undefended starts. It cannot estimate competitive accuracy. Table obstruction, three ringless venues and the first late roll are additional regression cases outside the matrix.

## Reading the pictures

The stills use the Arena renderer in Playwright Chromium, with software WebGL at 400 × 225. Performance uses Auto for the baseline. Cinema samples Ringside at contact, then Ringside and Hard Cam five ticks later. The closer receiver can obscure the elbow or torso even with both pelvis and head landmarks inside the viewport. Ropes cross the apron and rear-slam sequences. Use the enlarged frame viewer and compare angles. The clips retain the live camera over consecutive ticks. The 60 Hz encoding has no sound and bypasses local slow motion. The rate column reports the local setting at the event. Live pacing, native GPU, touch, gamepad, audio and replay remain open.

The 484 full-rig probes sample the hit and eight subsequent ticks. Eight actions have a distance to an authored landmark. Boot, knee, elbow, shin, chest and head proxies do not measure garment or skin collision. The largest residual is the leg drop at 80 mm. The knee drop has the largest head excursion at 326 mm. Check both in motion. Mount, hair drag and apron pull still need independent grip or pressure points. On full rigs, one free arm and two legs use fixed-step constrained joint physics. The guarding arm and root stay under paired animation control. Performance uses the cheaper authored response. Reduced motion suppresses the new layer.

A shader value is evidence of the injury signal only. Check clothing and skin across the roster. Heat is the contribution of an individual event. Check the audience reaction against arena noise and the camera cut. Recheck shadows, rope occlusion and highlight clipping at live resolution. Outside the ground batch, the register preserves prior evidence from the roster atlas, standing fixtures, grapple runs and [earlier audit](roster-move-audit.md). A listed recipe or a catalog pose does not establish reachability. No entry has full sign-off.

## Reproduce

Run from the repository root with the project dependencies, character and venue assets, Playwright Chromium and ffmpeg with libx264.

```sh
node tools/ground-matrix.mjs
node tools/ground-rigs.mjs
node tools/capture-grips.mjs --ground
node tools/capture-grips.mjs --ground-film
node tools/build-quality.mjs
node tools/check-quality.mjs
node tools/check-roster.mjs
node --test tests/ground-review.test.js tests/ground-contact-response.test.js tests/grounded-defense-cue.test.js tests/ground-move-catalog.test.js tests/leg-drop-contact.test.js
```

The generator requires the checked-in roster atlas, standing-strike fixtures and grapple data. The matrix, rig rows, frame metadata and embedded media live under `rendered/ground/`. Keep that folder with the HTML.

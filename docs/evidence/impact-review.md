# Aerial landings and signature finishers

[Visual library](index.html) · [Signature finishers](signatures.html) · [Aerial landings](landings.html) · [Move register](quality.html) · [CSV](move-quality.csv)

December 21, 2026 · [Aerial gameplay](https://github.com/mbarbine/plathorm-FRWF-2/commit/7b3a91ff3f9745f2646521e8b185bf31557efc5d) · [Integrated signature gameplay](https://github.com/mbarbine/plathorm-FRWF-2/commit/5a1449ff8065e1fac61de8fda6dc60065bee53fa)

![Holly’s pickup before and after the grip adjustments at the same tick and angle](impact-preview.png)

## Start here

Open the HTML pages in a browser from a checkout with the neighboring `rendered` directory. Each case starts at the lift, takeoff or a flagged inspection tick. Gold borders mark matched earlier frames. **Compare** aligns the same simulation tick and camera, or moves to a tick with an earlier frame. Click an image to enlarge it. Left and right arrows advance one recorded sample. Some consecutive samples are multiple ticks apart.

| Case | Look for | Remaining question |
| --- | --- | --- |
| [Holly Claw](signatures.html#signature_holly_claw) | Compare the approach and the first loaded frame. Across Holly’s 20 traces the largest one-tick wrist displacement fell from 642 to 212 mm. | Does the hand remain planted through the turn at full speed? |
| [Wrecking Ball counters John](signatures.html#signature_john/32) | Wrecking Ball counters John's pickup. Use Crane at 60, then step through the exit. | The head bones reach 151 mm separation in the reversal window. Inspect face and shoulder overlap. |
| [Vex from a front grip](signatures.html#signature_vex/33) | Step through ticks 60–63 as the receiver uncoils. | The head moves 429 mm in one tick. Check the arc and apparent speed, including the preceding load. |
| [Dale's hand placement](signatures.html#signature_dale/34) | Inspect both hands at 55. | Worst measured distance to a support target is 89 mm. Check wrist contact with the actual mesh. |
| [Vex from behind](signatures.html#signature_vex/35) | Inspect the lead wrist at 66. | This is the largest remaining owner wrist step at 244 mm. |
| [Britt over Wrecking Ball](landings.html#frog_splash/24) | Advance through 94–98 on concrete. | Closest sampled head bones are 199 mm apart. The overhead overlap still needs another angle. |
| [Atlas diving on Chelsea](landings.html#aerial_elbow/25) | Watch the elbow and the planted leg through 64–68. | The near-side silhouette obscures the contact point. Peak wrist step is 329 mm. |

## Review queue

The ledger contains 539 unique move IDs. A measured row has a recorded start and impact result in prepared trials. Earlier roster selections, CPU observations, staged images and isolated pose tests remain useful evidence. They do not independently qualify a move. The four dives already had measured rows. The 23 signature rows bring the total from 94 to **117**, leaving **422** awaiting measurement. All 539 retain an open visual or release check.

| Unmeasured primary category | IDs | Next check |
| --- | ---: | --- |
| Heavy strikes | 158 | Separate high, low, guarded and interrupted kicks. Check recovery before a follow-up. |
| Grapples | 100 | Trace the actual input into slam, suplex, piledriver, takedown and powerbomb first. Distinguish shared animations from separate IDs. |
| Quick strikes | 83 | Count presses, admitted attacks, visible contacts, misses and recovery during mixed chains. |
| Object actions | 71 | Preserve object identity, pickup, placement, release, break and custody. |
| Utility | 6 | Record the intended non-damage event where applicable. |
| Ground | 3 | Establish current reachability for ground_head_bop, ground and ground_punch. |
| Finisher | 1 | Resolve the generic finisher entry independently of the 23 named routes. |

Use **All moves → Awaiting measurement** to inspect these IDs. The register keeps overlapping situations in the groups column. A registered ID can be contextual, shared or unreachable. The count does not imply 422 separate missing animations.

## Signature evidence

[Trial data](rendered/signatures/matrix.json) · [Current joints](rendered/signatures/rigs.json) · [Earlier joints](rendered/signatures/before-rigs.json)

Each owner faces two targets in both player slots across 13 situations. The usual targets are Chelsea and Wrecking Ball, with Gil or Atlas substituted to avoid mirror matches. The 1,196 trials used seed 17, the Dome and the regular command and simulation path. The harness stages positions, hype, reserves and defender inputs. It empties stamina after a successful grip. All 184 exhausted front and rear requests reached the owner's named release. The rear test switches at tick 25, queues Action at 30 and starts at 44. The pursuit case tests a second Action during approach and preserves the first press.

| Result | Trials | Evidence |
| --- | ---: | --- |
| Unopposed finishes | 552 | 368 canvas, 92 concrete and 92 single rail breaks across standing, front, rear, pursuit and two floor orientations |
| Guards | 92 | Chip damage without an extra signature landing |
| Run-outs | 92 | Short approach, no damage |
| Lift reversals | 92 | One reversal, no phantom landing |
| Punch interruptions | 92 | Original attacker takes the hit |
| Denied requests | 276 | 74 hype, zero standing stamina or 2.35 m separation, no start or damage |

This gives 920 eligible starts and 552/552 prepared unopposed finishes. The scenario distribution is chosen deliberately. It cannot estimate a player's competitive hit rate. A secured tie bypasses the standing stamina requirement. An earned power release retains priority. The counter cue accounts for age advancing on the next simulation step.

At 60 Hz, 460 paired joint windows track standing, front, rear, reversal and floor through 18 ticks after the result. Across those matched windows the largest owner wrist step dropped from 642 to 244 mm. The largest distance to a support goal dropped from 253 to 89 mm. This covers 5,688 individual hand samples during supported front loads at 32–49% of the throw. Rear and early reversal windows have no front support score. Minimum head-bone separation rose from 114 to 151 mm across all windows and reached at least 237 mm on standing attempts. The largest receiver hip step from landing through settle was 19 mm on completed finishes. The throw itself can move much faster. The Atlas rear pickup still reaches 176 mm head separation.

## Aerial evidence

[Trial data](rendered/landings/matrix.json) · [Roster joints](rendered/landings/rigs.json) · [Matched earlier probes](rendered/landings/before-rigs.json) · [Matched current probes](rendered/landings/after-rigs.json)

Crossbody, dive kick, elbow and frog splash each ran across 22 selected pairs spanning all 23 wrestlers, two slots and nine situations. The 1,584 attempts produced 1,056 uncontested hits, 176 blocks, 176 evades and 176 midair counters. Evades preserved defender health. Counters had no subsequent dive impact. Each of the 528 chair, rail and pallet attempts broke its target. Of 176 table setups, 139 broke the table and 37 resolved on concrete. Those 37 deserve spacing and aim review before calling the table route reliable.

The 880 roster joint traces include clean, guard, evade, counter and concrete through three ticks beyond diver readiness. A separate 80-window comparison uses identical Chad/Dale and Chelsea/Wrecking Ball cases in both slots on both revisions. The lowest estimated sole position moved from −341 to 0 mm and the lowest knee from −97 to 65 mm. The largest one-tick wrist step fell from 652 to 293 mm in the matched set. Across the wider roster the wrist maximum was 329 mm. Positions are relative to the actor's floor and use fitted bones and ankle offsets. These checks cannot exclude skin, cloth, face or finger clipping.

## Scope and provenance

The signature captures use the gameplay changes in `5a1449ff8065e1fac61de8fda6dc60065bee53fa` against `7b3a91ff3f9745f2646521e8b185bf31557efc5d`. The aerial captures compare the latter against `fdd966296f20374b096f912f8bc01abb3d286564`. Initial captures were made in the working tree. A concurrent controls update at `855ce794d195fda569a6264f4fb543f6f1cf3252` was integrated before rerunning both matrices and the phone journeys. Six additional inspection windows use the integrated gameplay. The builder checks each current capture's recorded run against the current simulation and compares matching earlier run data exactly.

Playwright rendered 709 signature and 660 aerial stills with the game's Arena renderer in Chromium using ANGLE SwiftShader, Performance preset, 480 × 270. There are 70 signature and 183 aerial matched earlier frames. Camera sampling uses Auto, Hard cam and Crane with a fresh camera snap at capture. Projected head and pelvis centers stayed in frame. These stills do not measure camera damping, continuous playback, frame rate or input latency. The joint probes test that posing leaves match state unchanged. They do not qualify a full ragdoll, visual injury persistence, crowd timing, audio, hardware lighting or shadows.

Seven browser journeys passed at 390 × 844 on Chromium 158.0.8127.0 with keyboard movement and actual touch controls. The landing viewer includes the four direct shortcuts, held Guard + flip splash and sliding Guard + flip elbow, each with a screenshot and compact receipt. The seventh check exercised chair placement with both sliding and focused controls. The phone receipts retain the working-tree revision marker. The local mirror used the Playwright test import from the installed package, an explicit parent SHA for provenance and a local static server with a Three.js import map. No production deployment or physical-device acceptance is implied.

## Reproduction

Use the repository's browser setup and local game server. The following commands regenerate current measurements and galleries. Keep the archived baseline files intact for normal runs. For a comparison against an earlier revision, run the same capture tools in a separate checkout with the corresponding earlier runtime, add `--baseline` to the capture command and keep those earlier rig outputs as `before-rigs.json`. Use the two-pair probe for aerial comparisons. Basis changes require explicit re-review.

```sh
# tools/impact-report.mjs and companion generators, from the repository root
node --test tests/landing-review.test.js tests/signature-review.test.js
node tools/landing-matrix.mjs
node tools/landing-rigs.mjs --roster
node tools/landing-rigs.mjs
cp docs/evidence/rendered/landings/probe.json docs/evidence/rendered/landings/after-rigs.json
node tools/signature-matrix.mjs
node tools/signature-rigs.mjs
node tools/capture-grips.mjs --landings
node tools/capture-grips.mjs --signatures
node tools/build-review.mjs
node tools/build-quality.mjs
node tools/check-impact-review.mjs --preview
```

To refresh phone evidence, run the aerial shortcut and held Guard tests in `tests/browser/arena-context-actions.spec.js` and both journeys in `tests/browser/context-follow-through.spec.js` in one Playwright output directory. Run `node tools/impact-phones.mjs PATH_TO_RESULTS` before rebuilding. The offline browser check decodes every image, checks exact before/after alignment, mobile layout, keyboard navigation, case links and register filters.

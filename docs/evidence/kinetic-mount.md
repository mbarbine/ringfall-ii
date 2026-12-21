# Kinetic and Impact · Local mounted combat

## Scope and baseline

The first gameplay commit is [a64e17e5cfca0717b3cbc315ad07b13d24819baf](https://github.com/mbarbine/plathorm-FRWF-2/commit/a64e17e5cfca0717b3cbc315ad07b13d24819baf). Its parent is [main at 8695e26a3808e190dfb6e7eed5cb40e128768198](https://github.com/mbarbine/plathorm-FRWF-2/commit/8695e26a3808e190dfb6e7eed5cb40e128768198). That update changed CI and documentation during the pass. It was included before committing and running acceptance.

The [combined runtime at 3b143ccd8091546b667ada1e01c1502b427fccf9](https://github.com/mbarbine/plathorm-FRWF-2/commit/3b143ccd8091546b667ada1e01c1502b427fccf9) also includes the timing readout change and [main at 1e8e5176187b0f56b1d74c5eba3a9a0bce62546d](https://github.com/mbarbine/plathorm-FRWF-2/commit/1e8e5176187b0f56b1d74c5eba3a9a0bce62546d). The latter added rear throws and collision corrections. The shared call panel keeps both rear control and mounted budget imports.

The [subsequent main update](https://github.com/mbarbine/plathorm-FRWF-2/commit/97a15bcea5ba7d194c1db5eeb0f4d39a413bf1ca) is included at `eba6479afdadcc643b0dd0b39ab4fc9ab9345687`. It added rear-release footage and review tools. The diff from `3b143cc` is empty for the runtime, tests, public assets and package files.

Only local Open Mat Practice and Open Rules opt in to the free mount. The ordinary three-beat mount, fixed 60 Hz clock, saved tapes, network rules and assets retain their existing contracts. No new move IDs, models, motion capture or experimental AI are enabled. See the [controls](../controls.md#open-mat-practice-and-local-open-rules).

## What changed

- Open Rules accepted a pounce burst into the ordinary queue, then switched controllers at landing without consuming the queue. The local controller now carries the original press IDs through contact or cancellation. A blocked follow-up clears the remainder. A fresh eligible command can replace the waiting taps.
- Spending the last stamina could eject the rider before a paid strike landed. An uninterrupted strike now completes contact and recovery. An uninterrupted paid hold can reach its first pressure tick. Defenders still get their escape before the drain. The calls, labels and defense windows use the same next-tick checks as combat.
- Both arms start from a fitted support pose. The torso follows the measured upper-arm reach into the elbow. A block loads the forearm and feeds a small recoil back to the rider. Reduced motion omits the extra recoil. Releasing a hold eases both hands out over nine ticks while leaving input available.
- The existing local CPU uses its seeded technique check to attempt an early escape when a block would leave too little stamina. It waits for four ticks of a visible elbow or headbutt gather. A defender with six stamina can try to leave a hold on tick 16, before pressure on tick 18. Better-rested defenders retain the tick 20 decision.
- On a slow renderer the optional frame display stayed blank until 30 frames accumulated. It now refreshes when a local strike is measured or when 30 frames or 500 ms of samples accumulate. Timing still ends at rendering submission. No code infers a pose from an input or hit.

## Measurements

The [catalog rig test](../../tests/open-mat-catalog-rigs.test.js) uses the original Atlas and Nova GLBs in both orders, guarded and unguarded, full and reduced motion. Reproduce the candidate with `OPEN_MAT_RIG_REPORT=1 node --test tests/open-mat-catalog-rigs.test.js`. A detached checkout of main at `1e8e517` ran the identical sequence as a measurement probe. The candidate is `3b143cc`. Values are worst observed distances in millimetres, rounded to the nearest millimetre. Joint centres approximate contact. Mesh penetration and garment clearance require separate inspection.

| Measurement | Main | Candidate |
| --- | ---: | ---: |
| Wrist travel in one tick at a command change, from tick 35 onward | 526 | 32 |
| Wrist travel in any tick from 35 through 150 | 526 | 268 |
| Elbow to chest centre on a clean elbow | 603 | 146 |
| Elbow to guarding forearm on a block | 596 | 70 |

The drill starts at index 0. The five impacts occur at indices 43, 56, 69, 86 and 109 on both revisions. The test checks that posing each frame leaves the serialized match unchanged. The larger wrist travel during the actual swing remains a separate review item. The eight rig reports matched the corresponding results from before the integration.

Additional local probes on the combined runtime used the following conditions.

- All 23 built-ins in the 22 height-contrast pairs from `tools/ground-matrix.mjs`, both orders, guarded and clean, full motion. All 88 practice runs reached five contacts. The largest elbow gaps were 146 mm clean and 70 mm guarded. Minimum rider wrist and knee heights relative to the root were 90 and 125 mm. A separate 44 Open Rules freestyle runs passed the existing route checker.
- Atlas and Nova, Dome, seeds 1–32, both rider seats, defender stamina 6 and 10. A staged pounce handed the defender to the real Open Rules CPU at the mounted input. The 512 trials repeated with the same outcomes. At six stamina the defender escaped 68 of 128 heavy wind-ups and 42 of 64 holds. No Punch triggered that early dodge. This small fixture checks behavior and reproducibility. It does not establish competitive balance.
- The ordinary mount in both seats across combo, bridge, body, clean, ringside, guard, lastRoll, lateRoll, escape and worn scenarios matched main at all 2,858 serialized ticks. Ordinary CPU singles also matched for the first 1,800 ticks each with Atlas and Nova in both orders at seeds 17, 629, 3831, 9002 and 98312.
- On the first gameplay commit, reviewed 59 selected WebGL frames at 400 × 225 using the Performance preset in headless Chromium. The local drill showed Atlas over Nova from Ringside and Nova over Atlas from Hard cam. The ordinary Chad and Dale samples used Auto at ringside and through a bridge, with the official and spectators present. The near apron partly masks the lower body in the ringside view. The opt-in drills were rerun directly from input. They have no saved replay path. This is frame inspection only.

## Local acceptance

Linux x64, Node 26.15.1, npm 12.2.3. Lockfile SHA-256 `533e11750fef72cdca712fa2da4e87a9ec0d47aa3399019d6d1e679e9a1c9d83`. Full suite runs started from clean commits with the checkout lock held. The table covers the combined runtime at `3b143cc` unless specified. A separate detached checkout used `npm ci` for the other gates. The focused pre-commit run passed 476 tests. Historical assertions use the platform-specific checks already on main at [f8787c7](https://github.com/mbarbine/plathorm-FRWF-2/commit/f8787c7d697d82963fb308678cdab609b823bfd4). This branch changed no snapshots.

| Command | Result |
| --- | --- |
| `npm test` | Passed on `3b143cc` with 5,350 Node tests, zero skipped and all 252 CPU matches. The first run on `a64e17e` also passed 5,339 tests and 252 matches. Each card used seeds 101–136 across seven formats |
| `npm run check:modern`, `npm run test:controls` | Passed, 9 entrypoints and 391 controls tests |
| `npm run verify:art` | Passed, 136 original runtime files, 24 venue assets and 15 responsive venue images |
| `npm run verify:archive` | Passed, 6,936 tree entries. Private heritage submodule contents were outside this check |
| `npm run test:legacy` | Passed both historical paths and ten additional scenarios against the rules 38 archive |
| `npm run build` | Passed with large chunk warnings |
| `npm run test:timing`, `npm run test:contact` | Passed. Rules 39 p95 Punch 8 ticks, Kick 10 ticks, links 15 ticks. All 46 guarded trials blocked |
| `npm run test:rooms` | Passed local Worker tests including mixed protocols, rematch, four seats and resume |
| `npm run audit:unleashed` on `eba6479` | Passed with a clean tree, 528 runtime moves, 23 fighters, 5 venues and no invalid move entries. This is a source inventory |
| Rear review on `eba6479` | The default file URL was blocked by the browser. The same assertions over a local HTTP server with system Chromium passed for 476 frames, 138 matched ticks, five films and three move links |
| Focused rerun on `eba6479` | 32 passed, zero skipped across mounted combat, call shortcuts, ground defense, timing readout, catalog rigs and rear throws |

## Browser evidence and retries

System Chromium 156.0.8078.79 used Playwright with SwiftShader, software compositing and a static Vite preview. The runs used one worker per checkout. The local browser and multiple Node suites shared two CPU cores. Keep the individual results separate from full browser acceptance.

- The first batch on `a64e17e` passed 4 of 9. Keyboard Kick, the touch CPU interruption, mobile pounce with a separate Punch and native Web Audio passed. Touch Kick changed the opponent's HP but the 30-frame readout was still blank after 60 seconds. The body hook, repeated contacts, defense and roster reset scenarios exceeded time limits. A separate first draft of the shortcut test at 960 × 540 also ran past 180 seconds.
- On `3b143cc`, a 960 × 540 rerun with device scale factor 0.5, tracing off and a 300 s outer limit passed body hook and roster reset. Both other practice cases still timed out. The repeat-contact, hold and dismount scenario then passed with the Performance setting, 560 × 315 and scale factor 0.5. The first defense test still timed out waiting for the strike cue. Smaller rendering alone did not resolve that case.
- On `eba6479`, all four selected checks passed with tracing off and the standard 180 s limit. Keyboard and emulated touch Kick through the entrance both produced a press-to-pose reading and reduced the opponent's HP. [The shortcut test](../../tests/browser/kinetic-mount.spec.js) used 640 × 360 and Performance. A single press of 3 landed Elbow, the hold hid the shortcuts, release restored them, a single press of 4 landed Headbutt and Dodge dismounted. Native Web Audio distinguished impacts and canceled a scheduled cue on mute.
- A separate Chad and Dale simulation produced a guarded pounce at match tick 26, the strike cue at 46, a guarded Punch at 52 and an escape at 53 with no HP loss. The old browser assertion could reuse the pounce's block status. [The updated test](../../tests/browser/open-mat-practice.spec.js) checks both guarded labels and the escape. The test file committed as `4a4ff2de2fcead0db5c6828ae4545051637e22a2` passed against the combined runtime at quarter speed in 49 seconds with Performance, 560 × 315, scale factor 0.5, tracing off and the standard outer limit. It first waits for the pounce, then retains the 12-second wait for the strike cue.

## Remaining qualification

This is a local candidate. The full browser matrix at standard settings, native GPU and physical devices, real input-to-display latency, WAN play, extended freeze and soak testing, independent play review, Fight Lab qualification, capture and creative signoff remain open. No production verification, merge into main or deployment was performed. Hosted Actions and Node 24 parity were not verified for this branch. The branch keeps the existing 0.5.1 freeze and does not claim either milestone complete.

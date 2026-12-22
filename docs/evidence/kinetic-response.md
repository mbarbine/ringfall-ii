# 0.7 Kinetic candidate · dodge replies and landing continuity

[Player controls](../controls.md#striking-after-a-dodge) · [Earlier recovery measurements](kinetic-recovery.md) · [Roadmap](../../ROADMAP.md)

The branch started on [fdd966296f20374b096f912f8bc01abb3d286564](https://github.com/mbarbine/plathorm-FRWF-2/commit/fdd966296f20374b096f912f8bc01abb3d286564), including PR #103. It advanced to [7b3a91ff3f9745f2646521e8b185bf31557efc5d](https://github.com/mbarbine/plathorm-FRWF-2/commit/7b3a91ff3f9745f2646521e8b185bf31557efc5d) before integration testing. That revision includes the four aerial landing repairs.

The first tested runtime is [25876e41fafcbe268d5905fb83ae5d29b595dc3c](https://github.com/mbarbine/plathorm-FRWF-2/commit/25876e41fafcbe268d5905fb83ae5d29b595dc3c). [b96a6be3549d81c4d0eb4a3f95a1fbab6fc7b52e](https://github.com/mbarbine/plathorm-FRWF-2/commit/b96a6be3549d81c4d0eb4a3f95a1fbab6fc7b52e) adds three fitted presentation tests. The package stays at 0.5.1 with rules 39 and a 60 Hz simulation clock.

The integrated candidate [ecec10d500cbb49b3196180d40f5830b3d9d27c1](https://github.com/mbarbine/plathorm-FRWF-2/commit/ecec10d500cbb49b3196180d40f5830b3d9d27c1) includes [855ce794d195fda569a6264f4fb543f6f1cf3252](https://github.com/mbarbine/plathorm-FRWF-2/commit/855ce794d195fda569a6264f4fb543f6f1cf3252), which updated the input system and object and climb controls during validation. The integration changed no simulation, rig, CPU or render-budget code from 25876e4.

## What a player can verify

- Start a fresh local singles, gauntlet, tag or battle royal match. A plain Punch or Kick in the final six ticks of a backward dodge keeps its press ID and starts at the legal exit. In the regression sequence, tick 13 queues the strike and tick 18 starts it. Duplicate delivery on tick 18 still starts only one strike. A defensive change or lost target cancels it. A lateral weave has its own return.
- Hold Guard at 0.7 stamina for 150 ticks. The prior policy switched Guard on or off 33 times. This one switches three times. It requires four stamina to raise Guard and drops it at one. Holding the button through recharge grants no extra parry edge. Below four, quiet recovery adds up to three points per second, fading to zero at four. Normal standing, walking and grounded recovery stay at 18, 13 and 10 respectively.
- A CPU opponent can defend against an incoming standing strike after its reaction delay. A seeded decision keyed to the visible attack start avoids a fresh roll on every tick. In close range, a delayed block or miss can favor a compact Punch when a strike is already being proposed. No damage, difficulty, move-duration or outcome randomness changes are needed.
- Only fresh local cards select `response-v2`. Online and training matches keep their previous policies. Unmarked and `recovery-v1` matches retain their simulation paths, including replay and takeover.

## Paired motion

In the Dome, place Chelsea at x = 3.6 and Wrecking Ball at x = 4.6 with both on z = 0. Use Grab on tick 1 and Slam on tick 3. The prone silhouette previously crossed the ropes and snapped back at impact. The new descent eases toward the final clearance constraint from 57% through 89% of the throw. Both seats now start flight and landing at age zero. The receiver gets no extra recovery on the landing tick. No launch, table, breakfall or hit event was added.

| World-space measurement | Recovery v1 | Response v2 |
| --- | ---: | ---: |
| Receiver head travel from tick 70 to 71, attacker in seat 1 | 1.250 m | 0.007 m |
| Same throw with the seats reversed | 1.245 m | 0.007 m |
| Right hand travel at the first frame of a close dodge into Right Hook | 0.101 m | 0.041 m |
| Standing jump pelvis height two ticks after landing | 1.088 m | 1.076 m |
| Left boot joint height at that same landing sample | 0.089 m | 0.089 m |

These are samples on fitted GLB rigs. The close reply and jump use Chad against Dale, seed 17. The hook test starts 0.68 m apart. The prior version receives the Punch on the exit tick and the new version receives it five ticks earlier. Both start on the same tick. The jump applies the load after blending the outgoing air pose so the return to idle cannot mask the compression.

These matched frames use the Ringside camera, the same starting coordinates and the same input sequence. The camera follows the changing position of the pair. Tick numbers start at 1.

| Simulation tick | Main at 7b3a91f | Candidate at 25876e4 |
| --- | --- | --- |
| 66 · descent | ![Old descent beyond the near ropes](rendered/kinetic-response/before-065.jpg) | ![New descent inside the ropes](rendered/kinetic-response/after-065.jpg) |
| 70 · last airborne sample | ![Old head position beyond the canvas](rendered/kinetic-response/before-069.jpg) | ![New head position over the canvas](rendered/kinetic-response/after-069.jpg) |
| 71 · contact | ![Old impact after the position correction](rendered/kinetic-response/before-070.jpg) | ![New impact continuing the descent](rendered/kinetic-response/after-070.jpg) |

Visual review used the game's WebGL renderer and recorded simulation states with intermediate half-tick pose samples. The 84 candidate frames at 400 × 225 covered a rope-side throw, a reversed ringside throw by the apron, a direction change into a jump, a block and return, a four-person battle royal, a dodge into a hook and a mirrored throw with reduced motion. Another ten samples covered a Ringside pin through two counts and the near fall. The audience stayed clear of the landing in these views. The referee remained visible, though the wrestlers partly hid the counting hand at this angle. These are sampled visual checks, with no claim of exhaustive camera or garment clearance.

## Matched CPU observations

Run `node tools/kinetic-balance.mjs` for the opening comparison and eight normal-tier finishes per policy. The runs use Chad and Dale, Sonny and Atlas, Chelsea and Wrecking Ball, and Vex and Mondo in both seat orders, with three difficulties and seeds 17 and 83. Each column covers 48 openings of 1,800 ticks.

| First 30 simulation seconds | Unmarked | Recovery v1 | Response v2 |
| --- | ---: | ---: | ---: |
| Fighter ticks below 10 stamina out of 172,800 | 32,117 (18.6%) | 20,148 (11.7%) | 21,305 (12.3%) |
| Attack starts | 1,216 | 1,287 | 1,218 |
| Hits | 881 | 903 | 859 |
| Blocks | 163 | 194 | 195 |
| Misses | 95 | 109 | 105 |
| Ripostes | 65 | 74 | 96 |
| Grips | 115 | 128 | 141 |
| Longest stretch with both ready, ticks | 173 | 190 | 190 |

Compared with recovery v1, these openings had 22 more ripostes, 13 more grips and 69 fewer attack starts. Time under 10 stamina rose by 0.67 percentage points. The exhaustion bonus is deliberately limited to the bottom four points. These observations do not establish balance across the roster.

The [extended balance tool at 4861f663737002ea44d32406af9cf0ab87bc5dc9](https://github.com/mbarbine/plathorm-FRWF-2/commit/4861f663737002ea44d32406af9cf0ab87bc5dc9) runs the same bookings to completion with `node tools/kinetic-balance.mjs --full`. All 144 finished.

| Complete bouts | Unmarked | Recovery v1 | Response v2 |
| --- | ---: | ---: | ---: |
| Median duration in simulation seconds | 70.78 | 66.75 | 64.66 |
| Submissions | 24 | 29 | 29 |
| Pinfalls | 22 | 19 | 17 |
| Knockouts | 2 | 0 | 2 |
| First seat wins out of 48 | 26 | 23 | 21 |

A separate comparison replayed the 48 bookings per policy on the same fixture. Complete match states at tick 1,800 matched the updated main checkout for all 96 unmarked and recovery-v1 runs. All 48 response-v2 states matched reruns constructed from JSON-serialized match options.

## Rendering under load

Only the final unshadowed, single-camera pass discards spectator instances outside a conservative viewing volume. After animation it copies each visible spectator's transform, shirt and pose together. Full seat order returns before the next camera evaluation. A test renders the seat data for opposite camera positions, turns back, and compares every visible instance attribute with the uncropped gallery.

Performance mode starts at a maximum pixel ratio of 1 with shadows off. Four consecutive frames over 58 ms reduce the cap to 0.9, or 0.65 for severe stalls of at least 100 ms. The existing moving average and gradual recovery path restore resolution when load subsides. A stopped replay can use the original cap. This changes canvas resolution, leaving input, HUD and the simulation scheduler alone.

In matching 960 × 540 Chad versus Dale Dome samples, the ninth frame submitted 373,246 triangles on 7b3a91f and 272,057 on 25876e4, a 27.1% reduction at the same resolution. Both issued 207 draw calls. The first eight frames used 1/60 s as the presentation interval. On the fourth consecutive simulated 120 ms interval, the candidate canvas dropped to 624 × 351 and the baseline stayed at 960 × 540. These measurements describe the renderer’s workload and response to a controlled input.

## Validation

The following checks ran on the runtime at 25876e41fafcbe268d5905fb83ae5d29b595dc3c with Node 26.15.1 and npm 12.2.3 unless a later test-only revision is identified.

| Check | Result |
| --- | --- |
| `npm test` | 5,471 Node tests passed with no skips. All 252 stock fight-card bookings completed across seven formats |
| `npm run test:controls` | 406 passed |
| `npm run test:timing` and `npm run test:contact` | Both passed |
| `npm run test:rooms` | Local Worker tests passed, including rematch, resume, four seats and mixed protocols |
| `npm run build` and `npm run audit:unleashed` | Production build and source inventory passed. The existing bundle size warning remains |
| `npm run verify:art` and `npm run verify:archive` | Both passed, including 6,936 archived file entries |
| `npm run check:modern` and `npm run test:legacy` | Both passed |
| Focused Kinetic, presentation, aerial landing and renderer tests on 4861f66 | 46 passed, including all ten new cases |
| First Kick on keyboard and emulated touch, interrupted touch Kick, native Web Audio and scheduled mute | Four passed in headless Chromium with software rendering |

The browser tests used the local static build with the Vite preview lock override in a temporary Playwright configuration. Browser source and assertions stayed unchanged.

The isolated `full-speed-liveness.spec.js` check passed on Chromium 156.0.8078.79, 960 × 540, SwiftShader, Performance graphics and 1× selected. Quick Match advanced 614 ticks over 91.12 seconds with 40 observations and no recorded page, shader or asset errors. The [previous run](kinetic-recovery.md#active-combat-and-recovery-diagnostics) used the same software-rendering setup.

| Observation | Earlier run | Candidate |
| --- | ---: | ---: |
| Simulation ticks per wall second | 4.64 | 6.74 |
| Sampled median frame gap | 907.2 ms | 610.4 ms |
| Sampled p95 frame gap | 1,122.1 ms | 687.2 ms |
| Sampled p95 draw submission | 9.2 ms | 22.0 ms |

These are single runs with live input and different match histories. Draw submission includes CPU work and can exclude GPU completion. Its p95 rose even as observed frame gaps improved. The software renderer remains far below real time. The run confirms continued control and advancement on this host. Physical devices, hardware frame rates, long thermal runs, cross-browser play and public network testing remain open. No release or deployment is implied.

## Checks after integrating 855ce79

On ecec10d500cbb49b3196180d40f5830b3d9d27c1 the production build, 128 focused Kinetic and input cases, all 102 cases in the incoming context-control check, and 406 control tests passed. These groups overlap. Art and archive verification, modern and legacy checks and the source audit passed again. The full suite, stock fight card, room integration, contact checks, CPU comparisons and frame captures above ran before this final input and HUD merge.

The five Playwright checks passed on the integrated static build. These covered keyboard and touch entrance Kicks, an interrupted touch Kick, active Quick Match and native audio with scheduled mute. The same Chromium and SwiftShader setup advanced 603 ticks in 75.38 seconds, or 8.00 ticks per wall second. The 34 samples had a median frame gap of 578.2 ms, p95 frame gap of 639.5 ms and p95 draw submission of 33.4 ms. Software rendering remains a real-time limitation. The broader context browser journey and physical hardware tests were not run in this pass.

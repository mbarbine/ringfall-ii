# Strike geometry, paired falls and climbing

This pass builds on [d4dc1e60](https://github.com/mbarbine/plathorm-FRWF-2/commit/d4dc1e60f1c2290281c44da2c20155bcfcbe9439). [Controls](../controls.md) · [Earlier mesh review](mesh-physics.md) · [How to run the sweeps](../TESTING.md#strike-identity-and-full-geometry-sweeps)

## Routes to try

| Venue | Setup | What to look for |
| --- | --- | --- |
| Yard | Approach the cases on the left with empty hands. Climb the lower lid, walk right, then choose **Hop Pallet**. | The lids are 650 and 865 mm high. The wrestler changes footing before jumping. |
| Turkey Dome | Go outside the ring on the near side. Climb the lighting tower and choose **Hop Rail**. | The clipped corners have no footing. The deck stays visible during the transfer, including in reverse angles. |
| Yard, two players | Put one wrestler on the table and one on the rail. Jump from the table toward the unbraced defender. | The broken rail carries the challenger forward. Both wrestlers turn into the fall and their limbs can deflect each other. Guard early on the rail to counter the check. |

The stage crew's paired cases and lighting tower are fixed supports in all five venues. The portable road case still uses held-object controls. The shared triangles define the top plates, edge normals, ascent, movement and transfers. The solid footprint keeps standing bodies clear. The tower's cross braces and handles on the cases are decorative. The 60 Hz match owns routes, breakage, damage and recovery time. Fresh local, training and room cards use `climb-v4`. Older recordings including `climb-v3` keep their original support list and fall routes. Ship client and room worker together.

## Strike geometry

Both runs passed. The 23 wrestlers produce 506 ordered, distinct pairings. A second run with two workers revalidated the original eight-worker checkpoints and reproduced the [same summary and checksums](paired-strike-geometry.json).

| Separation | Strikes per pairing | Contacts | 95th percentile | Maximum | Widest contact |
| --- | ---: | ---: | ---: | ---: | --- |
| 0.74 m | 39 | 19,734 | 157.4 mm | 220.9 mm | Chelsea vs Atlas, pendulum high kick |
| 1.10 m | 252 | 127,512 | 160.0 mm | 242.0 mm | Beer Bandit Ted vs Justin, headbutt |

The largest non-headbutt gap at 1.10 m was 223.8 mm for Wrecking Ball’s diving forearm against Josh. A distance here is the spacing between two skeletal landmarks. It includes glove, boot, pad and body clearance. A passing measurement does not establish that every move looks right.

The source digest records the sweep checkout with the strike fit from d4dc1e60 and the new traversal policy. Subsequent edits to garment projection and [error reporting](https://github.com/mbarbine/plathorm-FRWF-2/commit/b94da5cff124ea67cf76ab7ca2d0499cd65389b9) change the source digest. The bone-only runner executes neither path. The full-gear comparison and runtime tests were repeated after integrating both changes.

The audit measures joint-to-target spacing in metres, including the knee for a knee drive. Each ordered pair uses the same ten setup ticks and every simulation and fitted pose tick through contact. The joint limits and upper-to-tip length checks stay active. The parallel run omits the final garment update, which reads the posed skeleton and writes clothing buffers. The [parity test](../../tests/rig-geometry.test.js) compares the transform of every named bone on the fully dressed and measurement rigs at every sampled tick for seven strikes in three ordered pairings. It also exercises seven reach regressions in full gear. Both the parity check and sweep runner request the equipment policy, then assert that the card accepted the live traversal policy.

The earlier 1.10 m run found gaps above the 225 mm limit. Dale’s flying knee against Atlas reached 235.4 mm. Holly Claw’s running uppercut against John reached 233.8 mm. John’s diving forearm against Mondo reached 230.1 mm. Britt’s jumping knee and Gil’s high punch against Justin also exceeded 225 mm. The integrated run uses the [contact fit from main](https://github.com/mbarbine/plathorm-FRWF-2/commit/d4dc1e60f1c2290281c44da2c20155bcfcbe9439). It carries the airborne hip, uses the measured limb radius in tight quarters and turns the shoulder for taller opponents. The original reach bounds still apply. Headbutts have their own 180–255 mm interval. The spear uses a separate torso test.

## Paired falls

The [solver](../../src/rigid-solver.js) rebuilds each wrestler's own response window up to 330 ms before the display sample. A later fall joins the solve only when its window starts. A release between two substeps splits the interval for both bodies so that position correction cannot add momentum to the pair. Capsules on the same floor project against both skeletons at 120 Hz. Contact velocities include spin, restitution and friction. Joint limits, floor contact, per-wrestler mass and recovery weights still apply. A paused or reduced-motion wrestler contributes no extra impact. Pins, held poses and authored recoveries retain control. Physical reactions cannot create another scored hit.

The [barricade check](../../tests/paired-ragdoll.test.js) tests both attacking slots at both quality levels, including actual contacts between the two sets of 16 bodies. It also verifies identical simulation players and events after command replay. The earlier table break remains useful for checking two falls and a simultaneous get-up, but the wrestlers usually separate too quickly there to establish that a collision occurred.

## Cloth between poses

For the subsequent cross-wrestler solver, deep folds and turning lifts, see [garment contact during lifts and turns](garment-pairs.md). The measurements below describe the original self-contact pass.

The [continuous solver](../../src/cloth-sweep.js) works on exterior triangles in a frame moving with the pelvis. This avoids sweeping every point through the torso when the wrestler turns. Bounds at both ends of an interval prune pairs that cannot share a time of contact. For each remaining vertex/face or edge/edge candidate the signed volume is a cubic in time. The solver brackets roots between stationary points, checks the feature coordinates there and cancels relative travel through the surface. Coplanar motion uses moving point/edge tests.

Corrections share displacement across the contacting features, then the existing static solver checks the final drape. Motion history resets on rewind, on jumps of more than six ticks and in reduced motion. Two quiet, separated ready poses skip the sweep but retain the final surface check. A local correction can move a triangle into another grid cell, so the solver rechecks the grid before accepting local convergence. The solve excludes sewn neighbours and inward linings. It uses linear trajectories between displayed samples and at most three passes with a 30 mm per-vertex correction bound. It does not guarantee separation in arbitrary deep folds, continuous inter-wrestler garment collision or rigid-body collision with every decorative mesh.

The independent triangle check found zero self, waistband or opponent crossings across 762 poses in standard graphics and the same 762 in performance graphics, including the half-tick between successive match poses. Four additional table-break sequences covered 189 poses apiece through recovery, with both players taking the lead in both modes. The [synthetic tests](../../tests/cloth-sweep.test.js) include a sleeve that passes through a panel with both endpoints clear, two thin strips, a coplanar pass, two roots within one interval, a common half turn and discontinuous seeks.

## Browser observations

In Playwright Chromium, the Yard rail break ran in performance graphics for both attacking slots. Each run sampled 12 poses from tick 101 to 191. Both rigs registered contact in the reconstructed windows for ticks 128, 131, 135, 140, 144 and 152. The other six samples in each run registered none. The continuous garment solver applied corrections during the sequence. All 24 displayed poses had zero measured self, waist and opponent crossings. The projected head, pelvis and both boots remained in frame for both wrestlers. These samples check geometry and framing. They cannot establish frame rate or input latency on a physical device.

In the Yard and Turkey Dome, the standard graphics pass covered 28 samples across the case-to-pallet and tower-to-rail transfers in both slots. A first pass revealed a folded shirt on the idle opponent and a sleeve crossing on the climber. After restoring the final check on the waiting wrestler and rechecking the spatial grid, the same samples showed zero intersections. The automatic camera now rises over the far edge of the tower on approach. The live views use the gameplay camera. Diagnostic side views keep the support visible. An out-of-order sample in the first tower review was moved before takeoff for the chronological performance run.

The 390 × 844 touch test walked Chad to the Yard cases, tapped **Climb cases**, checked **Hop Pallet**, landed on the pallet once and climbed down. The match recorded a single transfer and no unintended attack launch. This was browser emulation on software graphics.

The final performance graphics run covered all 64 samples in order, with 20 on the cases, 20 on the tower and 24 in the paired rail fall. All 64 passed the framing, immutable match state and independent cloth checks. The separate training test started with a kick, then a grapple and slam on desktop (960 × 600) and phone (390 × 844). Neither Chromium run reported a page error, failed model load or gameplay fault.

The focused Node suite passed 356 tests. Follow-up checks included 58 physics, fabric and stage tests with the extended table sequence enabled, 26 integration and parity tests, and 27 stage checks after the sampling change. These sets overlap. This review does not certify the entire repository suite or live room timing.

## Reproduce

```sh
node --test tests/rig-geometry.test.js
FRWF_SWEEP_WORKERS=4 node tools/rig-sweeps.mjs
node --test tests/paired-ragdoll.test.js tests/rigid-ragdoll.test.js tests/stage-platforms.test.js tests/mesh-climb.test.js
FRWF_CLOTH_SWEEP=1 node --test tests/stage-cloth.test.js tests/cloth-sweep.test.js tests/cloth-shell.test.js tests/board-footing.test.js
node tools/audit-cloth-contact.mjs --shell --subframes
node tools/audit-cloth-contact.mjs --shell --subframes --performance
SCENE='^(railFall|cases|tower)' FRWF_CAPTURE_QUALITY=performance FRWF_PHYSICS=1 FRWF_MEASURE_CLOTH=1 FRWF_CAPTURE_DIR=test-results/paired node tools/capture-climbs.mjs
SCENE='^(cases|tower)' FRAME='^(cases|tower)-(0|2|4|5|6|7|9)$' FRWF_PHYSICS=1 FRWF_MEASURE_CLOTH=1 FRWF_CAPTURE_DIR=test-results/stage node tools/capture-climbs.mjs
npx playwright test tests/browser/object-context-actions.spec.js -g 'touring cases' --output=test-results/stage-touch
npx playwright test tests/browser/arena-life.spec.js --output=test-results/arena-play
```

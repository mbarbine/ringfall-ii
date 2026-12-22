# Climbing and impact physics

December 22, 2026 · [Source baseline](https://github.com/mbarbine/plathorm-FRWF-2/commit/b3baa70c92f1f9b075a1f1a4adce601f5dbe4616) · [Input map](../controls.md) · [Previous transfer checks](free-climb.md)

## Try these routes

| Where | Inputs | Expected result |
| --- | --- | --- |
| Yard, back of the table | Climb the table. Choose **Hop Ramp**, then move along the slope. | The receiver can stand at different heights on the same prop. The missing corner gives no footing. |
| Yard, low end of the ramp | Climb, pause with Guard, move across, then jump to the pallet and the table. Use Punch when an opponent is in range. | Two transfer events precede a single dive. |
| Turkey Dome, outside the ropes | Approach the metal stairs from the aisle. Climb and move toward the apron. Use Action to descend. | The three treads support different foot heights. The exit stays outside the canvas. |
| Any venue, speaker stack | Approach the exposed side. Climb with empty hands. | The approach follows the tilted cabinet. A broken cabinet releases the climber. |
| Centre of the ring | Grab and Slam, or Grab, Gear and Punch for the powerbomb. | The receiver stays constrained through the lift, rotates through release and settles against the mat. |

## What runs where

Fresh local, training and room cards use `climb-v3` with the hands-full equipment policy. The room still resolves inputs, reach, landings, health, collisions with breakable props and event order at 60 Hz. Old cards keep their original policy. Deploy the client and room worker from the same revision. No external physics service, credentials, data migration or client geometry upload is needed.

### Surface geometry

[The offline importer](../../tools/bake-climb-mesh.mjs) converts transformed indexed or plain triangle meshes to metres. It uses the same placement as the venue and discards small ornamental faces for the fitted stairs and stacks. Run `node tools/bake-climb-mesh.mjs` after changing those assets. Review and commit the regenerated [data](../../src/climb-data.js) with the models. The new loading deck uses shared indexed geometry for rendering and simulation.

[The surface compiler](../../src/mesh-surface.js) welds millimetre coordinates, bins projected faces, rejects unwalkable slopes, removes internal edges and samples the triangle at each foothold. Entry uses a rim normal, headroom and an inset landing. Traversal checks support around the destination. The ring apron, attacker state, stamina, intercepts and destroyed supports still restrict transfers. The recording carries the selected surface key and contact information. Mesh arrays stay out of input packets.

A new climbable prop needs trusted geometry, placement, occupancy and breakage rules. The baker accepts arbitrary triangle topology. Decorative scenery does not automatically become climbable. The wall, cage, oak, rail, pallet and table retain their previous supports. Overhang climbing and traversal across ceilings are outside this contract.

### Full-body response

[The fitter](../../src/rigid-ragdoll.js) uses each wrestler's posed skeleton and mass. Sixteen rigid bodies cover pelvis, abdomen, chest, head and three segments of each limb. [The solver](../../src/rigid-solver.js) advances translation and quaternion rotation with inertia, joint anchors, angular limits, limb hinges, capsule separation, gravity, floor friction and restitution. Surface coefficients come from the recorded landing. The body can rotate and translate within the recovery envelope. The solver reconstructs up to 330 ms of response at 120 Hz from the current fitted pose. This keeps the impulse independent of display cadence. The authored motion retains control during the grip, pin, roll and recovery. Reduced motion leaves this layer off.

The solver affects presentation. Ragdoll limbs cannot score independent hits or move the authoritative ring coordinates. Independent dynamic collisions between two complete ragdolls and continuous collision against arbitrary scenery remain open.

### Cloth measurements

The [original garment audit](cloth-contact.md) was rerun using the same four command sequences and the same independent skinned-triangle measurement. Each count is a pair of intersecting triangles at one simulation tick. A persistent intersection counts again on each tick.

| Sequence | Poses | Within a garment, before → after | Waist, before → after | Between wrestlers, after |
| --- | ---: | ---: | ---: | ---: |
| Thomas and Bill, rear hold | 93 | 32 → 0 | 0 → 0 | 0 |
| Thomas and Bill, slam | 90 | 33 → 0 | 0 → 0 | 0 |
| Chelsea and Chad, powerbomb | 129 | 109 → 0 | 9 → 0 | 0 |
| Mondo and Vex, slam | 71 | 8 → 0 | 0 → 0 | 0 |
| **Total** | **383** | **182 → 0** | **9 → 0** | **0** |

The detailed pass tests posed exterior triangles after body and partner projection. It resolves edge crossings and face contacts, propagates corrections around persistent folds and reconciles tiny UV seam differences. The spatial hash is built on demand, revisits affected triangles and stops early when contacts clear. Standard and performance rigs both returned zero in each category at the specified ticks. Both use the detailed solver during contact. Relaxed, separated poses skip it. This adds CPU work to the performance setting during contact. Hardware frame budgets remain unverified. The measurement excludes the sewn lining, coplanar touches, skin and hair. It cannot detect collisions that begin and end between sampled poses.

## Reproduce

- Run `node --test tests/mesh-climb.test.js tests/rigid-ragdoll.test.js tests/cloth-shell.test.js tests/cloth-contact.test.js tests/free-climb.test.js`.
- Compare `node tools/audit-cloth-contact.mjs --all` with `node tools/audit-cloth-contact.mjs --all --shell`. Add `--performance` to use the light rig. The two shell runs write to separate folders and fail on any measured crossing.
- Run `npx playwright test tests/browser/object-context-actions.spec.js -g 'Yard table'` to check live touch and keyboard transitions.
- Run `FRWF_PHYSICS=1 FRWF_CAPTURE_DIR=test-results/physics node tools/capture-climbs.mjs` to render both player slots from arranged openings with the ordinary command translator. The side camera is for review. Intermediate half ticks use the broadcast sampler.

## Strike sweep review

The earlier five-distance check covered 252 strikes and three size pairings. It measured 2,725 contacts with a 201 mm 95th percentile gap and a 238 mm maximum. The test allows 255 mm for the headbutt and 225 mm for other strike tips. The moving hook test checked 52,900 attempts and 43,670 contacts with a minimum head-joint separation of 262 mm. These results describe the existing strike baseline.

The separate exhaustive logs available during review showed 1,170 contacts across 30 of 506 ordered pairings at 0.74 m and 252 contacts across one of 506 pairings at 1.10 m. Neither log contained a successful exit and the expected 19,734 or 127,512 contacts. The exhaustive 0.74 m and 1.10 m strike checks have independent completion criteria in [Testing](../TESTING.md). Their partial logs do not qualify either sweep. The garment measurements and movement captures do not count toward strike coverage.

# Turkey Dome · equipment and recovery

December 22, 2026. Compared with e6a4db53. The gameplay fixture uses `turkey_dome`, seed 17, two human inputs and rules 39. The chair drill starts at ringside. The mobile check starts in the Yard training drill, where it can exercise pickup and placement repeatedly.

## Controls on fresh match cards

| Intent | Default keys | Conditions |
| --- | --- | --- |
| Swing | J | Hold Guard for an overhead swing. |
| Throw | K or Y | Release along the aim direction. |
| Shove | H | Both wrestlers must be on the same side of the ropes. |
| Seat and break | H behind a standing opponent | A clean chair shove in a two-wrestler match needs space and time for the fall. |
| Escape | Q | Dodge within the first 18 ticks of the chair hold. |
| Release | E or F | Hold Guard to place the object. Drop it before grappling. |
| Roll clear | Q, optionally steer | Dodge early while prone under a dive. The landing still tests distance. |

Nine portable items use the same command filter before context selection, at pickup and at dispatch. Holding an item blocks grapples, pins, slams, jumps and other unarmed actions. The attack button can change to **Seat & break** before windup. Contact rechecks the actual angle. A rear sweep rotates the defender. A rear drive sends them forward. Guard, a miss or an early escape prevents the chair finish. The initial thrust accounts for the damage, with no second damage award for the chair breaking.

Fresh local matches and new rooms opt into `hands-full-v1`. Replays and existing rooms without that setting retain the previous command behavior. The torso and head respond through damped angular motors over the animated pose and existing limb response. Floor support, chair fitting and nearby spectator movement run in presentation. They cannot change a recorded hit. Reduced motion retains the game outcome.

## Replay checks

| Checkpoint | Holly Claw attacking | Wrecking Ball attacking |
| --- | ---: | ---: |
| Uppercut | 172 | 161 |
| Grip / hoist / lift | 201 / 224 / 286 | 190 / 213 / 258 |
| Table breaks / powerslam resolves | 318 / 331 | 290 / 303 |
| Climb / takeoff | 379 / 414 | 355 / 390 |
| Defender rolls / attacker lands on the floor | 420 / 441 | 396 / 417 |
| Both ready by | 540 | 540 |

Both runs start at the bell with no position edits. A late roll and a stationary defender both take the dive. The chair fixture reverses Thomas and Beer Bandit Bill. Pickup completes on tick 16, rejected Grab and Slam arrive on 19 and 20, Shove starts on 22, rear contact occurs on 37, seating completes on 60, the shoulder drive lands on 81 and the chair breaks on 105. A successful escape leaves a usable chair.

## Clothing cost and limits

The matched benchmark alternates two source checkouts on identical Thomas and Bill poses with one warmup pass and three measured passes. It measures CPU time for both fitted actors in the existing Arena benchmark. It does not measure draw time or frame rate. The pose solver reuses support coefficients and welded vertices. It skips compressed-fold searches only for separated, settled guards. Movement, grapples and falls retain the full contact path.

| Standard quality | Samples per checkout | Baseline median | New median | Baseline p95 | New p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sparring | 300 | 10.01 ms | 5.74 ms | 18.08 ms | 15.51 ms |
| Rear grapple | 279 | 11.10 ms | 10.83 ms | 20.90 ms | 21.51 ms |

A second run under concurrent browser load measured 9.86 → 5.57 ms for sparring and 10.78 → 10.73 ms for grappling. Grapple p95 rose from 23.93 to 39.40 ms on that run. Tail latency needs separate hardware profiling. The [383-pose audit](cloth-contact.md) matched the previous totals on both checkouts. It found 182 triangle crossings within garments, nine between shirt and tights and zero between wrestlers. Deep self-collision remains open.

## Reproduce

Run from the project root with dependencies, fitted models and Chromium available. The benchmark also requires a second installed checkout of the baseline. Set `FRWF_CHROMIUM` to select a system Chromium.

```sh
node --test tests/turkey-dome.test.js tests/ringside-routes.test.js tests/flight-hinge.test.js
node tools/capture-turkey-dome.mjs
npx playwright test tests/browser/object-context-actions.spec.js --grep "chair sweep"
node tools/audit-cloth-contact.mjs --all
node tools/benchmark-ringwear.mjs ../baseline
```

The capture script writes JPEG frames and a JSON manifest in `test-results/turkey-dome`. Broadcast frames use the game's camera. Alternate review views use explicit camera positions and the game renderer, including fractional replay samples. The script checks unchanged match state, garment visibility, occupied chair visibility and spectator retreat. These are local checks. Physical-device and live-room qualification remain separate.

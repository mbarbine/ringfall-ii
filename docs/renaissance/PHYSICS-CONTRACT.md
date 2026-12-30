# Physics study and contact integrity

The [stance planner](../../tools/dockyard/retarget.js) can include a short heel strike immediately before a planted interval when neither sole otherwise reaches the plane. It solves the stance over the whole interval. For a heavy partner the planner also considers a narrower step, bounded by each leg’s fitted reach, the two available swings and their speeds. The selected leg adapts through its fitted joints. The loaded interval and the partner remain locked to the original action. The signed margin measures a projected torso proxy inside a convex footprint. Moving that proxy inside the stance gives no measurement of ground reaction force.

## What is authoritative

The existing 60 Hz simulation owns attack eligibility, active windows, strikes, pair ownership, counters, fall times, contact outcomes and return of control. Existing rule versions and recordings stay on their original path. Both studies below are independent observers. They do not replace a hit, grant damage, unlock a move, infer a real force, drive a room or change an outcome.

[The fitted body builder](../../src/rigid-ragdoll.js) and [joint solver](../../src/rigid-solver.js) already provide the current rig-specific shapes, masses, constraints, impulses, damping and floor response. Dockyard applies the original contact targets, checks dominant skin triangles, and retains before/after gap and crossing evidence. Capsule overlap, wrist confidence, skin crossing, visible contact and the authority event answer different questions. A successful replay identity check establishes only the unchanged result.

## Landing comparison

[The landing study](../../tools/dockyard/landing-study.js) fits both bodies from the same action, restores the original pose after the study and compares two fixed substeps with a bounded two-to-eight substep policy. Travel relative to radius informs the extra integration work. A swept-sphere calculation also counts possible through-passes between endpoints. It models linear centre travel. A rotating limb, compliant flesh or the exact extent of a glove requires inspection against fitted geometry.

The replay window starts up to eight ticks before impact and ends up to 32 ticks later, before the receiver's recovery. The lifter's contribution fades to zero at the lifter's own return of control. The tracking drive follows the fitted pose. The solver uses the original fictional surface response, five constraint passes and 9.81 m/s². The diagnostic pose blends in and out over the same timeline and restores link lengths. The lavender overlay in Motion Lab is a comparison. Movement of that overlay does not demonstrate an improvement.

Run both `motion:compare` commands in [the motion guide](MOTION-PIPELINE.md). Read total steps, ground, self and pair contacts, through warnings, peak constraint gap, pose response and link error for the same pairing. Inspect individual grip windows and the defender's original counter ages. A new carry intersection, excessive carry gap, boot penetration or missing transferred motion holds practice. Residual intersections, discontinuous handoffs and unresolved existing contact concerns keep the broader qualification open.

## Isolated Rapier check

[The optional adapter](../../tools/renaissance/physics/measure.mjs) lives outside the shipping application and Worker dependencies. Its separate lock pins `@dimforge/rapier3d-compat` 0.21.0. The runner checks the module digest before evaluating it in a private Playwright page with an allowlisted import. No external model, remote service or application bundle is needed. Run this from the exact clean checkout.

```sh
npm --prefix tools/renaissance/physics ci --ignore-scripts --no-fund
npm run renaissance:physics -- --out "$PRIVATE/physics" --gate
```

The study replays two fitted original pairs, both roles and both outcomes. Each interval compares a browser shape cast to the analytic swept-sphere entry, separately measuring fitted capsule penetration. A prop experiment tests a small fast body against a thin floor with and without continuous collision detection, then repeats the integrated result. Read `physics.json` for package and engine version, initialization and transfer timing, overlap, first disagreements and repeated state. Round trip includes Playwright transfer. It is unsuitable as a per-frame native-solver timing.

A passing comparison requires every evaluated query to meet the existing tolerance, the continuous run to contact the floor without passing through and the repeated run to agree. A disagreement stays visible even if the prop test passes. Cross-machine floating-point equivalence, authoritative replacement, rollback cost, multiplayer bandwidth and improved motion quality require separate evidence. Preserve the original JS path if the optional package, device or measurements are unavailable.

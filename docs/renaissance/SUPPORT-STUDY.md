# Two-hand support on the Dockyard Powerslam

The standard [motion comparison](MOTION-PIPELINE.md) charges each hand against its recorded target. In a carry the hand can lie entirely inside the other wrestler and still have a small unsigned distance to a nearby surface. The optional study tests a different placement against the whole fitted body. It runs locally on new synthetic takes only. It never changes the transfer, a practice decision, the command recording or a learned policy.

## Run both directions

Use the same clean source, Node, private parent and dependencies as the [offline compile](MOTION-PIPELINE.md#reproduce-the-offline-path). Keep the source and results together until review or their shared deadline, whichever is sooner. Each output must be new.

```sh
npm run motion:compile -- --demo --stereo --out "$PRIVATE/left"
npm run motion:compile -- --demo --stereo --seat 1 --out "$PRIVATE/right"
for side in left right
do
  npm run motion:compare -- --support --gate --take "$PRIVATE/$side/take.frwm" --out "$PRIVATE/study-$side"
  npm run motion:compare -- --gate --take "$PRIVATE/$side/take.frwm" --out "$PRIVATE/transfer-$side"
done
```

A held comparison returns 1 and retains `pairs.json`. Inspect every row for `failed` and `reason` before interpreting the geometry. For a completed comparison, compare each same-named `.frwk` between the two outputs byte for byte. Apply the [normal withdrawal procedure](MOTION-PIPELINE.md#retention-and-withdrawal) to every input and derived job. A successful study supplies no publication or training permission.

## What to inspect

1. The source and receiving pair use the same action, seat, approach and non-reversed outcome. The solver requires a single uninterrupted load with both hands and a free approach and release interval. It works in the current local shoulder and wrist frames. It leaves both roots, the other wrestler, the event stream and the action duration intact.
2. Inspect `candidates` and `rejected` for each hand. An arm can clear the intended patch while striking another part of the receiving wrestler. A search along each support direction therefore checks the indexed contact patch, the complete hand and forearm separately including seams, and the wrist and palm winding against the full fitted skin. Boundary and ambiguous winding fail the loaded check. An empty layer rejects the path. The finite search does not establish impossibility.
3. `paths` requires a connected chain for each hand over all loaded ticks. The cost tracks wrist and palm movement, joint deviation and frame-to-frame changes. During entry, `entryCandidates` records the connected arc choices for the lower arm. Fresh hand or forearm intersections and fresh buried landmarks disqualify a transition. Existing overlap remains visible in `unresolvedTransitions`. The study includes eight ticks before and fourteen after the load. A failed entry may still have a diagnostic fallback curve with `applied` false.
4. `changes` compares observations after replaying local bone rotations. Check `peakM`, `peakStepM`, `peakTurn`, `peakGoalM`, `problems` and `holds`. `applied` means the proposal passed the geometric comparisons in this detached experiment. It never substitutes the new wrist position for the old goal. `playback` records a separate cold reverse seek when a candidate exists.
5. The search uses a 0.6–4 mm patch clearance, at most 250 mm of wrist displacement, 60 mm of correction change per tick and 0.72 radians of upper arm, lower arm or hand rotation change. Wrist aiming is capped at 0.62 radians. Loaded paths and the lower-hand entry constrain consecutive changes in local correction to 0.32 radians. These are exploration limits. Reauthoring a grip this far from its commanded target requires a new review of contact, balance, load, approach, fall, recovery and both seats.

The measurement samples the CPU-skinned indexed body at native ticks. It cannot rule out inter-frame crossings, garment or shader collisions, pressure, slipping, or unsupported weight. No corrected motion file is exported. Every replacement path retains a goal-displacement hold. A missing path also holds the comparison.

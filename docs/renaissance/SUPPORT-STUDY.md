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
5. The search uses a 0.6–4 mm patch clearance, at most 250 mm of wrist displacement, 60 mm of correction change per tick and 0.72 radians of upper arm, lower arm or hand rotation change. Wrist aiming is capped at 0.62 radians. Loaded paths, both approaches and both releases constrain consecutive changes in local correction to 0.32 radians. These are exploration limits. Reauthoring a grip this far from its commanded target requires a new review of contact, balance, load, approach, fall, recovery and both seats.

The measurement samples the CPU-skinned indexed body at native ticks and three intermediate poses. It cannot rule out crossings at other times, garment or shader collisions, pressure, slipping, or unsupported weight. No corrected motion file is exported. Every replacement path retains a goal-displacement hold. A missing path also holds the comparison.

## Between the ticks

A hand with positive clearance on consecutive ticks can still cross the skin during a turn. The [path search](../../tools/dockyard/support-path.mjs) scores the original candidate layers, then checks the winning connections at ¼, ½ and ¾ of the interval. A failing connection removes just that pair of endpoints at that time. Either endpoint can still connect elsewhere. The search makes at most eight passes per graph. `attempts`, `probes` and `misses` describe the retained path search. The lowest miss count remains inspectable if the search runs out of choices. A missing graph or an untested interval cannot supply a passing result.

The wrist search aims for 2.5 mm of clearance within the original limits. `extended` identifies a hand that needed a second search. These additional routes use elbow swivel and a longer target ray, up to 340 mm, to find an exterior patch. Actual wrist travel still has to meet the 250 mm bound. A blocked approach can require a different first anchor and a new search through the complete load. Both releases and the upper approach try the direct correction first. When it fails, the solver searches local arcs and can rejoin the unedited animation early, subject to the same step limits. A hand may never select the other side or move the recorded world goal.

If contact still fails between ticks, the lower hand follows an additional set of wrist directions and elbow rotations through the first third of the load. The upper hand can retry the outside approach. The lower and upper searches aim for 3.3 and 3.45 mm of clearance, respectively, within the existing 0.6–4 mm interval. The starting point can return to the original layer when no additional point is viable. Later layers retain the earlier candidates. Each retried hand gets at most 64 path attempts. The trial replaces an earlier solution only if it reduces the number of failing links.

The upper approach and both releases first try a direct path. If it still crosses the other wrestler, the solver checks arcs in the holder’s shoulder frame, including a deeper rearward sweep into the upper grip. Each entry in `transitions` retains the `initial` measurement. For a connected path with no new overlap, `overlaps.native` and `overlaps.between` count remaining occupied hand or forearm samples on the native ticks and at quarter intervals. A different valid path must reduce one count without increasing the other. The independent replay sweep still checks both arms together.

The first continuous approach or release can still inherit an overlap from the original pose. The offline search ranks alternatives by occupied native ticks plus already observed intermediate overlaps. Unmeasured connections have a lower bound of zero. The original shortest-path cost breaks ties. Each proposed path must pass its own quarter-step checks. An alternative must strictly reduce at least one count without increasing either count or adding an intersection at a previously clear sample. A path that changed fewer ticks at the cost of more intermediate overlaps is rejected.

The search stops after eight path attempts per ramp, when no lower bound can improve the sum, or when every sample is clear. This is a bounded comparison. Read `initialOverlaps` for the first feasible path on that graph, `overlaps` for the retained one and `linkOverlaps` for its per-interval counts, starting at the loaded wrist and moving outwards. The independent sweep replays both arms together in chronological order.

The `retried` array records the hand, number of candidate nodes in each layer, paths attempted, links probed and failures before and after the trial. The directions come from synthetic calibration pairs. Both seats use exactly the same choices regardless of identity. These are calibration results on the same rigs, with no generalization claim.

The [independent sample check](../../tools/dockyard/support-sweep.mjs) reads the serialized rotations again after applying both arms. It uses the shortest local quaternion arc, linearly interpolated root and pivot translations and interpolated morph weights, then updates the skinned body and measures the complete hands and forearms. Sampling the edited endpoints directly avoids interpolating corrections separately from a moving base. The seven-tick load gives 36 intermediate hand observations. The surrounding transitions and two joins give another 144.

- `applied` describes the native ticks only. Check `sweep.loadedFailures` and `sweep.addedOverlaps` separately. `noNewSampledOverlap` requires both to be zero and all native checks to pass.
- `unresolvedTransitions` and `sweep.transitionOverlaps` count all remaining native and intermediate overlap observations, including inherited ones. Each count can keep an otherwise improved pair on hold.
- `sweep.problems` records the exact sample time and arm for every failed loaded sample and added transition overlap. The original authored-target hold persists even when that list is empty. Neither sampling nor the reverse seek is a visual assessment of clothing or pressure.

## Where the original grip lands

Inspect `supportStudy.targets` before choosing a replacement grip. For both hands on each loaded tick, the study restores the unedited transfer and refits the receiving skin. It compares the recorded wrist target with the posed wrist and checks that the original residual agrees. It also measures the distance from the shoulder to the target with the current elbow angle limits.

- `depthOver` counts targets classified inside the complete fitted body whose nearest indexed triangle lies farther away than the transfer's peak grip error plus 1 mm. This is the existing wrist comparison allowance. A target can pass the original wrist residual and still lie inside the other wrestler.
- `reachOver` counts targets outside the same allowance after enforcing elbow angle limits at the recorded shoulder. This estimate does not include wrist orientation or obstacles. A target can appear in both counts.
- `rows` retains the original target, nearest surface point, winding, pose error, shoulder span and limited reach, in metres where applicable. Uncertain windings and boundary samples have a null depth. Seams, garments and body deformation limit the interpretation. A nearby triangle need not belong to the desired carry patch.

These observations describe the existing goals. They do not move a target, increase the permitted error, or count as a passed fit. The study remains detached even if all the observed targets are exterior and reachable.

## Inspect five more approach frames

Add `--early-entry` to `motion:compare -- --support` to try a longer approach on a fresh synthetic job. The usual comparison and the regular support study keep their timing. This option requires a connected short approach on each arm. Its initial grip, loaded interval and release stay locked. The five earlier frames must be free of other commanded grips. The pose on the preceding tick stays fixed.

The observer extends the short approach with the unchanged recording, measures all thirteen free frames plus three intermediate poses on each of fourteen connections and retains those observations as the reference. The [entry solver](../../tools/dockyard/support-entry.mjs) can move the elbow around the wrist, preserve hand orientation, follow an earlier clear patch or sample the surrounding directions in the shoulder frame. It checks solved offsets and turns against the original limits. The graph keeps the short path. A new hand or forearm intersection, a newly buried wrist or palm, or a newly ambiguous point fails against either the transfer or the short route at that time. Each hand gets at most 24 attempts in this additional search.

Inspect `entryLinks.early` and the negative-direction entry in `transitions`. Compare `early.before` with `overlaps` over the same window. `early.shortOverlaps` omits the earlier frames and cannot serve as that baseline. `early.beforeLinks` and `linkOverlaps` start at first load and run backwards. `sweep.occupied` lists exact intermediate transition times, sides, point tests and hand and arm distances. The independent replay of both edited arms must give the same counts. The two-hand sweep has 174 intermediate transition checks instead of 144. The original targets and all holds remain in force.

## Checking a proposed path

The local optimizer needs a yes or no answer for incidental hand and forearm crossings. It can skip disjoint bounding boxes, retaining a one-nanometre margin for roundoff. It still tests finite edges against both triangle faces. Only exact zero distance counts as a crossing. A strictly positive gap can still hide a buried hand. Each wrist and palm must also pass the independent winding check. Original goal residuals, loaded patch clearances, the final whole-frame audit and all three intermediate measurements still use the full distance queries. Do not reuse an optimizer flag as a clearance measurement.

The [edge probe](../../tools/segment-triangle-distance.mjs) owns reusable work vectors. Copy a witness before using the probe again. Its ordinary single-query entry point returns an independent pair. Compare the full serialized pose and audit records on the same command tape after any change to this kernel. Include [crossings](../../tests/dockyard/support-crossings.test.mjs), [degenerate geometry](../../tests/segment-triangle-distance.test.js) and the entire Dockyard suite.

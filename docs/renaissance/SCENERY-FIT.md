# Driven scenery contacts

This opt-in offline study covers the 20 **Slam Into** and **Leap Strike** consequences in both seats. It starts with the [native scenery routes](SCENERY.md). The opening, controls, rules 39, 60 Hz authority, player pair, contact serials, fixture placement, mesh assets and ordinary audit stay unchanged. Throw, carry and break receipts have different semantics and remain in the native audit.

## Why a valid receipt can still show a gap

The [authority](../../src/scenery-impact.js) checks the receiver against a gameplay footprint. A portable article can enter a pending brace before the second event. [Loose-prop clearance](../../src/prop-clearance.js) can then move the article a little. The drawn seat, back rail and feet need not coincide with the footprint. Each retained frame includes the resulting root and article coordinates, post-step footprint gap, fitted back and boot distances and any measured triangle crossings.

For the ordinary chair Slam Into regression in seat 0, Side Kick lands at tick 140 and the scenery receipt fires at 142. The global nearest point is on the left boot, about 312 mm away. The rear body patch is about 414 mm away. A two-tick jump of that size falls outside the candidate's motion limits. This case stays held. The gap divided by the recorded strike-to-receipt time is reported as `gapRateMps`. This is a scale diagnostic for the observed gap. It is neither a measured body velocity nor a proof that every possible approach must fail.

## Reproduce independently

Run from a clean checkout with the repository dependencies installed. Each new job needs its own new, private directory outside every checkout. Begin with both seats of a single goal, recover the remaining work, then regenerate and compare every recording and measurement.

```sh
node tools/renaissance/scenery-recoil-job.mjs --out /private/tmp/frwf-back-fit --pick env_chair_slam
node tools/renaissance/scenery-recoil-job.mjs --resume /private/tmp/frwf-back-fit --pick env_door_leap
node tools/renaissance/scenery-recoil-job.mjs --resume /private/tmp/frwf-back-fit
node tools/renaissance/scenery-recoil-job.mjs --resume /private/tmp/frwf-back-fit --verify
```

The optional second job compares [alternate walking paths](../../tools/renaissance/scenery-lines.mjs) around the chair and road case. The same two local controllers walk to the normal starting lane, circle the article, settle and use the original Right + Kick or Right + Fly command. An oblique approach avoids the local forward step-in assist where a straight rightward kick would pick another move. These are separate recordings. They never replace a reference row. The exact path ID must match the card, both controller histories and the search schedule.

The `env_case_leap-left-edge` regression demonstrates why a single frame can mislead. In seat 0 the receiver's posterior pelvis is about 4.5 mm from the road case at tick 398. The boot cuts through the fixture on ticks 395 through 397. The job reports the earlier crossings and holds the route even though the global gap is only about 3.3 mm at the receipt.

```sh
node tools/renaissance/scenery-recoil-job.mjs --angles --out /private/tmp/frwf-back-lanes --line env_chair_slam-right-post
node tools/renaissance/scenery-recoil-job.mjs --angles --resume /private/tmp/frwf-back-lanes --pick env_chair_slam
node tools/renaissance/scenery-recoil-job.mjs --angles --resume /private/tmp/frwf-back-lanes
node tools/renaissance/scenery-recoil-job.mjs --angles --resume /private/tmp/frwf-back-lanes --verify
```

The default schedule has 40 seat rows. Each optional path also runs in both seats. Use one writer per job. Choose one selector at a time. For example, `--shard 1/4` takes one quarter of the ordered seat pairs. Omit the selector to finish the schedule and write its summary. A subsequent `--summary` reads saved rows only. A whole-job `--verify` also requires the existing summary. Repeat `--angles` on every command for the second job.

Each checkpoint binds its controller tapes and fitted measurements to the card, optional approach ID, revision, Node version, schedule and numeric limits. Files are immutable, owner-only and individually capped at 1 MiB. Verification rebuilds both controllers from the opening before comparing data. No player recording, shared room, external geometry or user-supplied callback is used as authority.

## How to read the results

* `candidate` records a new receiver-only fitted pose over the measured recoil window. Each changed sample includes the local pivot position, thigh, shin and boot quaternions and a digest of all world-space bone matrices. These are observations. Verification regenerates the pose from its controls. The unmodified reference and guard remain separately identified by digests, source skin points and joint measurements. `beforeM` and `afterM` measure the rear body patch at the same event. `nearestM`, `nearestJoint`, `bootM` and `bootCatches` describe the original skin independently. The latter lists observed ticks in the window from one sample before the kick to one after the fixture receipt.
* `existing` records a qualifying original body sample with no presentation override. `held` reports a missing receipt, unsupported source, timing limit, geometric constraint or failed motion check. A held row does not include a pose to apply. `bestObserved` ranks paths by their worse original body gap across the two seats, even if the best measured route is still held.
* The [replay observer](../../tools/renaissance/scenery-recoil.mjs) checks the original source and guarded fork through recovery and a fresh Punch. The matched scenery event must name the same move, receiver, article and body zone. Side Kick uses the active boot. Split Decision requires both boots. The ordinary 100 mm skin and 450 mm joint inspection limits for strike contacts stay in force. The standard scenery report and its flags remain untouched.
* The [body measurement](../../tools/renaissance/scenery-recoil-geometry.mjs) uses the actual weighted primary skin. A vertex needs a majority of its weight on pelvis, abdomen and chest combined, a dominant bone in that set and at least 20 mm of depth both behind that bone and along the recorded drive. Distances use the visible fixture triangles. A boot, hand, lower leg or fragment cannot qualify the body patch.
* The [solver](../../tools/renaissance/scenery-recoil-solve.mjs) retains every pose through the kick. Split Decision also retains the first withdrawal sample. Only the remaining stunned receiver can move, along the recorded drive and optionally downward. The solver searches a bounded set of rays and remeasures the deformed skin. Smooth interpolation ends before the reaction expires. The extra shift is capped at 190 mm overall, 145 mm down and 64 mm per tick. A qualifying posterior sample must be within 1 mm on the recorded tick. No contact timestamp is moved.
* [Leg fitting](../../tools/renaissance/scenery-recoil-rig.mjs) uses the existing joint limits and segment lengths. The original ankle position and rotation are checked to 1 mm and 0.001 radian, segment lengths to 0.01 mm and both sole patches to 2 mm. Extra knee displacement is capped at 170 mm overall and 80 mm per tick. Each changed sample checks the partner and fixture meshes, opposing legs and leg-to-body crossings by triangle identity. Candidate skin may not cross the selected article or introduce new tested crossing pairs. The study also screens nearby equipment using conservative floor bounds. Each temporary pose is restored before the next authority tick.

These are sampled, offline measurements. Vertex-to-triangle distances bound the closest surface separation from above. The crossing tests cover resolved edge-to-face intersections at sampled instants. They do not certify continuous collision, coplanar or enclosed geometry, every anatomical seam, cloth, hair, camera visibility or subjective motion quality. The future fixture receipt is known during this study. A live implementation would require a separately validated causal approach. No row changes the move book, authorizes runtime rollout or grants F, owner or release acceptance.

```sh
node --test --test-concurrency=1 tests/renaissance-scenery-lines.test.js tests/renaissance-scenery-recoil.test.js
```

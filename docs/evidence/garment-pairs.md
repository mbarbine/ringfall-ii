# Garment contact during lifts and turns

The earlier pair solver is in [787b9d55](https://github.com/mbarbine/plathorm-FRWF-2/commit/787b9d55f5b6959c6f80db474b09f1160f946715). The earlier baseline used [c3fa6ee4](https://github.com/mbarbine/plathorm-FRWF-2/commit/c3fa6ee43fb2f8d8f9f1b62ef8689be8235b8a05).

## What to look for

| Sequence | Check |
| --- | --- |
| Wrecking Ball lifting Chelsea | At pickup the knees should clear the carrier's shirt. From behind, watch the receiver's sleeve as the arm comes across the chest. |
| Britt lifting Justin and Vex lifting Gil | The load should travel around with the shoulders. Watch the supporting boot alternate as the hips turn. Check both wrists from the reverse angle. |
| Holly Claw switching behind Chad | Watch the shirt clear the waist as the receiver turns over the shoulder. |
| Chad driving Holly Claw down | Check for a thigh disappearing into the carrier's chest, especially through the release. |
| Chelsea against Mondo | Inspect the front of the raised thigh and the shirt hem during the knee strike. |

## What changed

The [pair solver](../../src/cloth-sweep.js) uses the two fitted triangle hierarchies in world space. Each wrestler keeps their own weld indices. The interval bounds include both displayed endpoints, so garments can collide and end up apart again within a single display interval. Moving vertex/face and edge/edge tests share the response between the outfits. A second fit spreads the compression, checks the nearest body supports and resolves new folds before recording the resulting surfaces. Self-contact still uses a frame moving with the pelvis. Neither pass assigns damage or changes the 60 Hz match state.

The [shell solver](../../src/cloth-shell.js) restores the original fit between failed attempts. Later attempts re-seat the garment on the limb and temporarily relax tight bands. The correction limit is 30 mm for the early fits and 50 mm relative to each deeper fit. Total travel is bounded below 180 mm from the original drape. The [render path](../../src/cloth-contact.js) still fits each vertex using the original rig weights. It streams the solved outer layer through a single rigid coordinate frame, so a twisted shoulder cannot undo the correction through a nearly singular skin matrix. The covered skin receives its compression after skinning.

[Carry clearance](../../src/carry-clearance.js) addresses cases where the skeleton itself left no space for the fabric. Free limbs clear the torso, the turning load follows a curved path, and the carrier alternates the planted boot during full spins. Wrist and ankle positions are preserved when swivelling the elbow or knee. This changes presentation only on current traversal cards.

## Coverage added on December 22

The move catalog has 528 entries across quick, ground, heavy, grapple, aerial, flight, clinch, prop, finisher and utility categories. `audit-cloth-pairs.mjs` currently exercises 13 representative grapple and throw sequences across 10 wrestler pairings. That is a stress suite for shared carry, turn, fall and release behavior. It does not simulate all 528 named entries. Catalog consistency checks are separate from visual contact coverage.

The coarse standard sweep found four self-intersections across three poses for Holly Claw versus Mondo during `Rear hold` when sampled every three ticks. Replaying that same sequence every tick cleared the intersection at all 120 poses. This indicates a temporal sampling gap in the coarse audit. It does not establish that a player cannot see clipping between rendered poses. Browser close-ups also exposed residual hand, forearm and hair overlap during extreme compression. The new surface fitting pass projects skinned meshes around opponent joint samples and arena support boxes. It is a bounded rendering correction, not continuous triangle-level rigid collision for the body, hair or objects.

## Measured results

| Workload | Poses | Own garment or waistband crossings, affected poses | Between outfits, affected poses |
| --- | ---: | ---: | ---: |
| Original stress run, standard | 1,600 | 141 | 62 |
| Same stress run, standard | 1,600 | 0 | 0 |
| Same stress run, performance | 1,600 | 0 | 0 |
| Every tick, cases 0, 18, 27, 35, 36 and 39, standard | 720 | 0 | 0 |
| Half-tick samples, standard | 762 | 0 | 0 |
| Half-tick samples, performance | 762 | 0 | 0 |

The baseline had 191 distinct affected poses. Twelve had both kinds of crossing. The new cross-body sweep applied corrections on 52 sampled poses in standard graphics and 48 in performance graphics. The largest displacement from the original drape was 177.1 mm in the three-tick runs.

The two turns exercised 64 wrist targets over the load. The [tests](../../tests/cloth-pairs.test.js) require less than 60 mm of target error, more than 158 mm of clearance from the carrier's spine segment and at least one planted boot at those samples. A wrist target is a proxy for hand support. It does not prove finger contact.

Chromium with SwiftShader completed the Turkey Dome opening kick, grapple and slam on desktop and emulated phone viewports. The focused Node run passed 253 tests. The broader regression suite started before the last seam-copy fix. After that change, the geometry audits above passed, as did all 29 cloth and stage tests and 28 additional timing, climbing and sound tests. The final Playwright close-up run checked 26 fitted poses across six sequences and captured 52 front and reverse views. The independent check found no garment crossings in those poses. Device performance and visual acceptance of every match remain open.

## Reproduce

Run from the repository root with the game assets and Chromium available.

```sh
node tools/audit-cloth-pairs.mjs --strict
node tools/audit-cloth-pairs.mjs --strict --all
node tools/audit-cloth-pairs.mjs --strict --performance
node tools/audit-cloth-contact.mjs --shell --subframes
node tools/audit-cloth-contact.mjs --shell --subframes --performance
FRWF_CLOTH_SWEEP=1 node --test tests/cloth-*.test.js tests/stage-cloth.test.js
node tools/capture-cloth-contact.mjs --pairs
npx playwright test tests/browser/arena-life.spec.js
```

The stress audit uses ten pairings, four inputs per pairing and 40 displayed poses per input. It deliberately skips two simulation ticks between samples. Run with `--all` for all 120 ticks in each sequence. To isolate one case set `SHARDS=40` and `SHARD` to the zero-based index in the JSON output. The separate half-tick audit checks a different set of continuous display histories. The [independent measurement](../../tools/cloth-intersections.mjs) counts intersections of the skinned exterior triangles. One folded panel can generate hundreds of triangle intersections. Count affected poses separately.

## Limits

Collision detection follows straight vertex paths between displayed samples. The solver uses bounded corrections and does not guarantee separation under arbitrary compression. A rewind, a cut longer than six ticks, mismatched history or reduced motion skips the temporal response. The current-pose fit still runs. The independent triangle measurement excludes inward seam returns, hair, fingers, boots, uncovered skin and arena props. Joint based render correction now covers some of those surfaces, but does not measure or continuously collide their triangles. Props are represented by support boxes. Passing representative sequences cannot establish that all 528 catalog moves or every match is free of clipping, or that frame time is acceptable on physical phones.


## Combat stabilization follow-up

Tightening the final seam copy threshold from 0.5 mm to 0.05 mm preserves small separations after fitting. The repeated standard pair sweep reported zero affected poses across 40 sequences and 1,600 sampled poses. This measures the exterior cloth before the final shader adjustments.

[Catalog results](surface-catalog.csv) cover 528 league entries and 11 mat actions. Run `node tools/audit-surface-catalog.mjs` with the shipped assets. Each line records a staged Holly Claw and Mondo pairing at three ages around estimated contact, with finite bone transforms checked and exterior garment intersections counted. Throw timing uses 55% of duration. The prop rows use a staged attack without a held object. Only 112 IDs have a matching reference in the selected input probes. Neither a reference nor a staged pose establishes that a move is reachable through controls.

The first pass flagged 209 of 1,617 poses. A second pass with `--kicks` sampled the 169 kick bindings after reducing limb twist. Those rows went from 100 flagged poses to 66. Replacing just those rows gives 175 affected poses across 128 IDs. Sample history can differ between runs. Treat the CSV as a review queue. In particular, switch_high_kick, scythe_sweep and runway_kick each flagged one additional sample. The three-sample test cannot rule out clipping between samples.

The new vertex sweeps use previous joint transforms and fitted garment positions. They test moving opponent supports and selected nearby arena triangles or boxes with bounded corrections. Hair deformation, edge crossings and moving props still need independent mesh measurements. The Playwright Chad and Dale evade showed no garment crossing at tick 10 after the knee tuck change, but a self-crossing remained at tick 34 during recovery.

## Remaining combat checks

1. Replay flagged moves individually from fresh matches in both seats. Compare actual hand, foot and weapon contact to event distance at close range, at the reach limit and just outside it. Check misses, blocks and clean hits separately.
2. Record guard onset, blocked recoil, guard breaks, injury by side, blood settings and recovery on desktop and phone. Reproduce the reported colored rectangles during arena lighting changes.
3. Verify contact during interrupted aerials, carries and compressed releases with different body sizes. Measure GPU frame time on physical phones before increasing solver work.

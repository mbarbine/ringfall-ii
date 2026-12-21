# Running and flight · review 03

Open [flight.html](flight.html) from the extracted folder. Start with [Falling Star](flight.html#falling_cross), select Contact, and compare the chest line. Choose Cinema for matching Ringside and Hard cam angles. Select either frame to enlarge it. The four continuous films support quarter speed and individual ticks. The [move register](quality.html) and [CSV](move-quality.csv) retain all 539 entries.

Gameplay source [90ff905676de3548e8d76138035f43a705e603a6](https://github.com/mbarbine/plathorm-FRWF-2/commit/90ff905676de3548e8d76138035f43a705e603a6) builds on [1e287a2cc2a1c18d9daf7736e2bb67cd60833e4f](https://github.com/mbarbine/plathorm-FRWF-2/commit/1e287a2cc2a1c18d9daf7736e2bb67cd60833e4f). The before frames used the previous gameplay source and the new input harness. Keep those eight comparisons frozen. The match clock remains 60 Hz. No moves, balance changes, room commands or archival edits were added.

## What changed on screen

| Reference pair in the Dome | Before | Current |
|---|---:|---:|
| Freight Express chest centre distance | 634 mm | 355 mm |
| Falling Star chest centre distance | 982 mm | 304 mm |
| Rockslide chest centre distance | 631 mm | 315 mm |
| Canyon Press chest centre distance | 1030 mm | 304 mm |
| Runway Dropkick second ankle to chest | 648 mm | 171 mm |
| Grass Cutter minimum sampled clearance | −185 mm | 0 mm |
| Get-up Scissor minimum sampled clearance | −279 mm | 0 mm |

The attacker now descends into a crossbody. The fitted correction stays on the launch axis. Both dropkick boots extend to the receiver, and low counters bend the supporting leg above the surface. Springboard Uppercut and Get-up Scissor rise around the pelvis. For Chad against Dale the worst one-tick pelvis change on those two moves fell from 461 and 457 mm to 185 and 181 mm. The highest remaining step across the full rig sample is 236 mm on Canyon Press. Inspect the jump transition at quarter speed.

Thunderclap, Screaming Hawk and Meteor Punch start descending sooner when a taller wrestler strikes a smaller one. The largest wrist-to-head distance across those three moves was 431 mm before the height correction and 208 mm afterward. Other high strikes still need attention, including Sunset Smash at 235 mm for Atlas against Chelsea.

Raising the aim before the camera retreats keeps jumping attacks larger. Foreground ropes are checked after the final camera move. Loaded ropes stay visible. The automatic view, two fixed views and the referee can still disagree on the best sightline. Review the silhouette of the smaller wrestler, the referee behind a flying attacker and the speed of recovery.

## How to interpret the results

- [Command matrix](rendered/flight/matrix.json) covers 38 flight actions and the running clothesline, knee, forearm, uppercut and spear. All 23 wrestlers appear on each side of 22 selected pairs with the roles exchanged. This samples 44 directions per case. It does not exhaust all possible pairs.
- 12,188 attempts include six scenarios for every move, eight assisted Punch or Kick paths, eight early or late jump paths and three alternate flying-clinch finishes. All started as requested, resolved once and returned both participants to ready. The reference running uppercut starts with a prior clothesline in history. Canyon Press starts automatically 16 ticks after Jump. The runway and close-knee fixtures use a light forward analogue input to leave the native command intact.
- 1,892 of 1,892 clean trials landed. The same number landed against worn opponents and at ringside. Held guard registered 1,892 blocks. Late guard registered 1,584 parries within 1,892 blocks. The other seven routes blocked normally. Dodge took no damage in 1,892 trials, with 44 short clotheslines and 1,848 evades. These are controlled outcomes, not live player success probabilities. Blocks may cost HP. A guarded flying clinch costs the receiver zero and never enters the lift.
- [Fitted rigs](rendered/flight/rigs.json) cover 1,892 clean sequences. The sampled attack window begins at the input, ending at the earlier of ready +2 or contact +35. The flying-clinch measurement covers the catch. The throw is reviewed separately in the stills. The floor metric uses head, chest, pelvis and ankle landmarks in world space. All sampled clearances were at least 0 mm rounded. Mesh, hair, toe and hand clipping still need visual inspection. A landmark distance measures centres, not a visible air gap.
- Five reaction families use receiver, tick, side, impulse and local injury. The full rig changes limb impulse on qualifying falls. The reduced-motion path skips that emphasis. The two running get-up counters remain distinct from mounted actions. The four 75-hype rush finishers and spear briefly slow local presentation on confirmed hits. Ordinary attacks keep their normal rate. Flying clinch retains the throw camera and timing. No local slowdown applies to training, online or reduced motion.
- The [89 recordings](rendered/flight/index.json) contain 692 current frames, including both directions of six Atlas and Chelsea matchups and 11 Cinema comparisons. Another 64 matched frames show the previous build. Auto stills reset the lens at the selected tick. The four 400 × 225 films preserve camera motion over 286 consecutive fixed-tick frames in total. The films have no sound and play at a uniform rate. Gameplay used the repository's original meshes, renderer and movement logic.
- The separate match-screen checks use the real training controls. Shift + D with J, K and L produced the running clothesline, jumping knee and spear. Space then J, K and L produced Vaulting Cross, Air Switch and the neutral flying clinch into Bell Cutter. The additional sprint sequence checks distinct button presses even when they miss. Checkpoint screenshots may trail impact. The viewer shows the event, tick, capture interval and frame timing independently.

## Reproduce

Run in the repository with the game assets, Playwright Chromium and ffmpeg installed. Keep the existing before files. The baseline switch is only for the pre-change source.

```sh
# Repository root
node tools/check-modern-boundary.mjs
node --test tests/flight-review.test.js tests/breakneck.test.js tests/breakaway.test.js
node tools/flight-matrix.mjs
node tools/flight-rigs.mjs
node tools/capture-grips.mjs --flight
node tools/capture-grips.mjs --flight-film
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:gameplay-evidence -- --grep 'close sprint|jump into|deliberate sprint'
node tools/flight-keyboard.mjs test-results
node tools/build-quality.mjs
node tools/check-flight.mjs
node tools/check-quality.mjs
```

## Limits and next checks

The local runner used Node 24, Chromium with SwiftShader, a static server with the Three import map, selected repository assets and the Playwright spec with its test import redirected to the installed runner. The optional fight-lab endpoint was unavailable. All seven keyboard tests passed on the gameplay revision. Across the nine checkpoints the reported p95 frame times ranged from 509 to 2,351 ms. This is too slow to assess responsiveness. The broader local run passed 2,640 of 2,642 tests. The two historical snapshots in pursuit and second-wind reproduced the existing rules 28 and 25 failures. Expected snapshots were preserved. This is an engineering review. Neither device performance nor production signoff follows from the software renderer.

Prioritize moving defense, rope rebounds, mixed combos and return strikes next. Verify wrist and head overlap on the extreme pairs and the falling camera against a live opponent. Native GPU lighting, touch, gamepad, crowd and impact sound, reduced-motion playback, rooms, crowded matches and deployment checks remain open.

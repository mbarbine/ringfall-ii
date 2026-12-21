# Inside the grip · review 06

Open [the comparison viewer](clinch.html) from the extracted review folder. The [move index](quality.html) and [CSV](move-quality.csv) contain a row for each of the 539 registered moves. Filter for **Clinch batch** to get the 13 standing grip strikes. Flying Clinch is an aerial entry with its own evidence.

[Baseline 00c895d](https://github.com/mbarbine/plathorm-FRWF-2/commit/00c895d18347199f8eb1ca01beddbb5f0f1a6bc7) · [Grip and strike changes 0136163](https://github.com/mbarbine/plathorm-FRWF-2/commit/0136163f5e4a5e3009ef76c3a3537fb7f88346a3) · [Knee clearance and camera c68af94](https://github.com/mbarbine/plathorm-FRWF-2/commit/c68af94de80b90b3d47e835b4f530d2c35e212d5)

## Start here

1. Open [Clinch Knee at tick 41](clinch.html#tie_knee/35/4) with Thomas attacking Chelsea. The knee joint was 47 mm from the torso axis. It now sits 168 mm away. Thomas hides part of the knee even in the wider views. Compare [five angles at contact](clinch.html#tie_knee/36/0) with [Chelsea’s bend four ticks later](clinch.html#tie_knee/36/5). The outline of the knee at impact still needs work.
2. Open [Collar Slap](clinch.html#collar_slap). Compare the backswing and contact at tick 32. Choose [Block → Escape at tick 40](clinch.html#collar_slap/14/8) to check the foreground rope. A separate running test checks that an actual rebound still shows the loaded ropes.
3. Choose [Inside Hook](clinch.html#short_hook) and [Three hits → Slam](clinch.html#short_hook/26/4). Step through Punch → Kick → Headbutt, then the powerslam release. The keyboard recording below uses the Inside three training drill and a different sequence. It shows the hook, piston knee, uppercut and press slam.
4. Compare a [headbutt](clinch.html#tie_headbutt) with its block. The clean motion aims at the head. The guarded motion stops at the near wrist. Compare the receiver’s reaction at four ticks after contact.

## What passed

The [command matrix](rendered/clinch/matrix.json) uses real singles controls, Dome, seed 17 and a prepared one-metre separation. A normal Grab establishes control. The owner’s reserve is then set to zero. Strike direction is relative to a wrestler facing right. No move ID or damage event is injected.

- All 23 wrestlers appear in both roles. Eleven opening inputs across 22 size-biased pairs in both directions produced 484 clean hits. Each led to one neutral Slam, a Dockyard Powerslam, then both wrestlers recovered. These are prepared, undefended trials. They do not estimate live hit probability or success against an active CPU.
- The 104 additional cases cover each ID in both seats. For each seat there is one early queued press, one settled strike, one guarded reversal on the first eligible tick and one guarded breakaway on the last eligible tick. All 52 clean cases released into a slam. All 52 blocks prevented HP loss. Contact plus 17 is too late for an immediate counter.
- An additional 536 paired rig measurements per build cover the 484 roster calls and four reference samples per move. Each reference uses the full rig or a light rig with reduced motion, with and without a block. These runs return from the strike to the grip for the reset measurement. They share the setup with the command tests and should not be counted as independent player trials.
- The visual library includes 405 current frames in 45 sets, 152 baseline frames in 13 matched sets, three silent 60 Hz clips and 21 live keyboard samples. Auto uses Performance. Seventeen Cinema sets include Ringside and Hard cam views for all 13 strikes. The Thomas pairing adds Corner, Apron and Crane. Use “Open this frame in a new tab” to bookmark the move, outcome and exact sample. An early stance jump, a slap backswing and a foreground rope were visible across separate checks.

## Move results

The two timing numbers are ticks from start to contact and to the next eligible strike or release at 60 Hz. The two reaction numbers are head travel in mm through six ticks after contact in the first reference pairing, clean and guarded. Each row also has four controlled block cases across both seats. All 13 still need human review of the indicated detail.

| Strike | Grip input | Roster hits | Timing | Hit / guard | Watch |
| --- | --- | ---: | ---: | ---: | --- |
| [Collar-lock Headbutt](clinch.html#tie_headbutt) | Headbutt | 44/44 | 9 / 22 | 136 / 39 | Forehead versus guard |
| [Collar Slap](clinch.html#collar_slap) | Smack | 44/44 | 7 / 18 | 99 / 26 | Backswing and breakaway |
| [Rising Switch Knee](clinch.html#clinching_knee) | Kung | 44/44 | 10 / 22 | 197 / 70 | Planted boot |
| [Inside Hook](clinch.html#short_hook) | Punch | 44/44 | 12 / 25 | 121 / 42 | Hand return and chain |
| [Clinch Knee](clinch.html#tie_knee) | Kick | 44/44 | 16 / 31 | 165 / 60 | Short receiver |
| [Open Gate Palm](clinch.html#gate_palm) | Forward Punch | 24/24 | 10 / 23 | 89 / 23 | Far collar hand |
| [Lotus Rise](clinch.html#lotus_knee) | Forward Kick | 24/24 | 14 / 29 | 175 / 57 | Inward knee path |
| [Volta Hook](clinch.html#volta_hook) | Side Punch | 44/44 | 15 / 29 | 141 / 76 | Head turn |
| [Meia Volta](clinch.html#meia_knee) | Side Kick | 44/44 | 17 / 32 | 198 / 74 | Near-arm occlusion |
| [Frame Cross](clinch.html#frame_cross) | Back Punch | 44/44 | 13 / 26 | 141 / 48 | Waist fold |
| [Anchor Knee](clinch.html#anchor_knee) | Back Kick | 44/44 | 12 / 26 | 146 / 52 | Low chamber |
| [Yard Uppercut](clinch.html#yard_upper) | Forward Punch | 20/20 | 16 / 32 | 161 / 92 | Guard clearance |
| [Piston Knee](clinch.html#piston_knee) | Forward Kick | 20/20 | 15 / 30 | 173 / 53 | Short receiver’s waist |

Forward controls depend on style. Chelsea opened with Open Gate Palm or Lotus Rise. Wrecking Ball opened with Yard Uppercut or Piston Knee. Neutral follow-ups can also select a different strike. Each run is credited to the ID that actually started.

## Continuity and limits

Compare the [previous measurements](rendered/clinch/previous.json) with the [current set](rendered/clinch/rigs.json). Peak receiver head travel on the entry tick fell from 253 to 5 mm. Maximum hip movement per tick fell from 223 to 74 mm. Maximum wrist movement fell from 465 to 192 mm. These are maxima across the set. The Chelsea slap against Atlas changed from 465 to 97 mm. The 429 mm intermediate reading was taken after the stance change and before shortening the backswing.

For unblocked knees, measure the distance from the lower leg joint to the segment between the receiver’s pelvis and chest. All 232 current knee samples fell between 162 and 191 mm. Hand strikes use the wrist and headbutts use the head joint. Blocks measure distance to the defending wrist. Joint spacing is a proxy for contact. Skin, gear and hair can still intersect. Head movement includes torso motion. No independent ragdoll fall should trigger while the pair remains in a controlled standing tie.

The automatic close view can crop the boots. The available wide samples help inspect foot placement. Review on physical devices, alternate venues, rear grips, crowded ropes, lighting, visible injury accumulation, crowd and audio response, and controller timing remains open. The live drill has a slower teaching pace. Full-speed feel needs a normal match.

## Regression checks

All 304 focused tests passed. The wider run passed 2,715 of the 2,717 available tests. Crossfire rules 28 and the older rules 25 replay still differ from their recorded full states. Both failures have the same actual and expected digests as the previous batch. The reference snapshots remain unchanged.

## Reproduce

Use the project dependencies, Playwright Chromium, the fitted assets and ffmpeg. From the project root run the following commands.

```sh
# tools/clinch-matrix.mjs
node --test tests/clinch-review.test.js tests/control-guidance.test.js tests/grip-sequence.test.js
node tools/clinch-matrix.mjs
node tools/clinch-rigs.mjs
node tools/verify-grip-pad.mjs
node tools/capture-grips.mjs --clinch
node tools/capture-grips.mjs --clinch-film
FRWF_CAPTURE_CLINCH=1 npx playwright test tests/browser/clinch.spec.js --workers=1 --output=test-results/inside
node tools/clinch-live.mjs test-results/inside
node tools/build-quality.mjs
node tools/check-clinch.mjs
node tools/check-quality.mjs
```

Use the saved baseline for routine comparisons. To reconstruct it, run this batch’s drivers against the baseline source with the same assets. Use --clinch --baseline for the historical frames, and keep the historical rigs.json as previous.json. The builder verifies pair order, move IDs, event timings and matching camera ticks before writing the review. The old entry-only grip policies keep their recorded behavior. Fresh v3 cards reset the chain on a fourth strike or an expired link. A timely release after three clean hits earns the finish.

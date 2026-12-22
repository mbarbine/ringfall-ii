# Cloth contact in deep holds

At the peak of the rear hold, Bill used to pass through Thomas's chest. Check the green shirt and the position of Bill’s shoulders in both views. The turn also shows how the reaching wrist clears Thomas's shirt.

| Moment | Before | After |
| --- | --- | --- |
| Rear switch, tick 9 | ![Wrist inside the shirt](rendered/cloth-contact/rear-turn-before.webp) | ![Wrist outside the chest](rendered/cloth-contact/rear-turn-after.webp) |
| Rear hold, tick 48 | ![Torso crossing at peak load](rendered/cloth-contact/rear-peak-before.webp) | ![Separate shirt silhouettes under load](rendered/cloth-contact/rear-peak-after.webp) |
| Same hold, reverse angle | ![Obscured head and upper body](rendered/cloth-contact/rear-peak-back-before.webp) | ![Visible shoulders and wrist catch](rendered/cloth-contact/rear-peak-back-after.webp) |
| Powerbomb, tick 33 | ![Leg passing through the carrier's shirt](rendered/cloth-contact/power-contact-back-before.webp) | ![Leg at the shirt with residual folds near the waist](rendered/cloth-contact/power-contact-back-after.webp) |

## Measured crossings

The [tick log](rendered/cloth-contact/crossings.csv) covers every simulation tick from the first grab through the end of each sample. Each cell below shows the number of intersecting triangle pairs summed over the sequence, before → after. One visible fold may involve many triangles. The same contact counts again if it persists into another tick.

| Sequence | Ticks | Within one garment | Shirt against tights | Between wrestlers | Poses clear after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Thomas and Bill, rear hold | 93 | 26,764 → 32 | 6,235 → 0 | 23,783 → 0 | 92 |
| Thomas and Bill, slam | 90 | 23,138 → 33 | 5,585 → 0 | 4,576 → 0 | 88 |
| Chelsea and Chad, powerbomb | 129 | 17,046 → 109 | 3,803 → 9 | 1,509 → 0 | 76 |
| Mondo and Vex, slam | 71 | 17,376 → 8 | 2,653 → 0 | 1,846 → 0 | 69 |
| **Total** | **383** | **84,324 → 182** | **18,276 → 9** | **31,714 → 0** | **325** |

The powerbomb pickup is the hardest remaining case. Tick 33 has seven crossings within a garment and nine between the carrier’s shirt and tights. Tick 90 of the rear hold has 32 within a garment. Both should be included in any further collision work.

An independent offline sweep uses Three.js skinned positions from the fitted actors. It checks both sets of triangle edges against the opposing face and requires an intersection segment longer than 0.01 mm. It excludes triangles sharing a vertex, coplanar touches and the sewn inward returns. These counts include hidden surfaces. They do not measure pixel coverage, skin exposure, bare limbs, hair, or possible interpenetration between sampled ticks.

## How contact works

The [existing FRWF1-derived cuts](ringwear.md) still define the garment edges and prints. The rear switch now guides the wrist around the chest, and the rear hold bends from the hips. After both skeletons are posed, shoulder, torso, seat and leg supports separate deeply interlocked panels in world space. The same supports account for the other wrestler’s size. Nearby folds use a spatial hash and point-to-triangle constraints with a 4 mm target gap. The contact displacement is shared between each point and the three face vertices. Seam duplicates and the opaque lining follow the outer fabric.

The solve starts from the current pose, without accumulating motion across frames or writing to match state. Performance mode retains panel and partner separation with fewer smoothing passes and skips detailed fold checks. Older rules hide the outer garment and clear compression. There are no new draw calls in the matched captures. The detailed solve adds CPU work. Hardware frame budgets, physical phones, other matchups and continuous collision detection between ticks remain unverified.

## Reproduce

The reference build is [0057f902](https://github.com/mbarbine/plathorm-FRWF-2/commit/0057f902b73b819b942e69f26d2becb7ae4443e3). The comparison uses seed 17, the normal grip input sequences in Turkey Dome, full rigs, and one pose update per tick. Playwright 1.66.1 and Chromium 158 with SwiftShader rendered 35 moments from two angles per build under fixed review lighting. Camera placement follows the pair. The close shots deliberately crop the extremities. The raw game tests exercise the normal arena separately.

```sh
# Repository root
node --test tests/cloth-contact.test.js tests/ringwear.test.js
node tools/audit-cloth-contact.mjs --all
node tools/capture-cloth-contact.mjs
```

Outputs go to `test-results/cloth-contact/`. The full audit writes `all.json`. The shorter `audit.json` matches the named image pairs, and `run.json` records draw calls and triangle counts. Set `FRWF_CHROMIUM` to use an installed Chromium executable. To regenerate the baseline, copy the same four review tools (`cloth-scenes.mjs`, `cloth-intersections.mjs`, `audit-cloth-contact.mjs` and `capture-cloth-contact.mjs`) into the reference checkout’s `tools/` directory and repeat the last two commands.

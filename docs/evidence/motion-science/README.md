# Inverted lift · motion methods and evidence

[Open the synthetic comparison](https://plathorm-frwf-2.phear.workers.dev/motion-lab?example=lift) · [Regenerate the private fixture](../../../tests/dockyard/fixtures/README.md) · [Lab commands](../../../tools/dockyard/README.md)

Two different inputs exercise the same fitted-rig solver. The public example uses original authored poses on Chad and Dale. The separate private study uses manually marked image locations. The game continues to use the scripted move. Neither candidate supplies training data or changes a recorded bout.

![Scripted lift on the left and synthetic inverted lift on the right at tick 72](example-72.png)

[Loading phase, tick 30](example-30.png) · [Landing, tick 95](example-95.png)

These Chrome screenshots show the production build locally at 1420 × 875. They contain only original game assets. The numerical results below refer to the **private study**, not these images.

## What the fit measures

The initial complaint was orientation during the lift. The scripted opponent was seated while the image showed feet above the pelvis. Matching the impact time alone left that error intact. We recorded the lifted wrestler's visible torso and limb locations in a cropped image. Manual anatomical assignment, camera scale and depth remain uncertain. The carrier's hidden arms require estimates.

The [ASCII input](../../../tests/dockyard/fixtures/inverted-lift.asc) holds 176 points on 17 frames. Of these, 111 are visible image proxies, 37 are uncertain estimates and 28 are authored. Every depth value is authored. A camera change starts at relative frame 50. The continuation beyond it is authored in the previous coordinate system. The retained replay uses nominal 30 Hz, while the verified intake path uses decoded timestamps.

1. [Movement sampling](../../../tools/dockyard/movement.py) uses shape-preserving cubic interpolation on each coordinate followed by Gaussian smoothing. It retains input anchors, flags and basis separately from filtered goals. The 125 outputs cover 2.067 seconds at 60 Hz. No new observations are created.
2. [Rig fitting](../../../tools/dockyard/shot.js) aligns a torso axis with a facing prior, solves native two-link chains, smooths quaternion orientations with consistent signs, then uses skin geometry to ground boots and refine grip. The carrier's planted stance is an assumption. Fixed bone lengths are checked on every pose.
3. [Scoring](../../../tests/dockyard/retained.py) compares the resulting forward kinematics with four withheld sets of manual screen proxies. The same impact cue aligns the scripted baseline. The camera model is weak perspective. Removing pelvis translation gives a second check that is less sensitive to staging.

| Relative frame | Scripted error, px | Fitted error, px |
|---|---:|---:|
| 12 · pickup | 186.39 | 18.60 |
| 20 · load | 210.48 | 12.99 |
| 32 · turn | 251.88 | 13.68 |
| 44 · inversion | 204.77 | 25.28 |
| Equal-frame mean | 213.38 | 17.64 |
| Pelvis-relative mean | 168.33 | 22.37 |

This is a single annotated clip with four development holdouts. They were excluded from the solver input but examined during development. These errors do not establish independent generalization, force, exact performer pose or measured 3D.

| Diagnostic | Scripted | Fitted |
|---|---:|---:|
| Component RMS jerk over 83 windows, m/s³ | 6098.24 | 761.89 |
| Mean absolute carrier sole distance, mm | 7.41 | <0.01 |
| Carry surface mean gap, mm | 0.30 | 0.82 |
| Carry crossings out of 14 | 8 | 0 |
| Sleeve crossings out of 14 | 14 | 10 |
| Collar surface mean gap, mm | 0.00 | 199.14 |

**Hold the gameplay replacement.** The scripted collar target is missed by about 20 cm. The baseline's zero collar gap includes 14 crossings. Neither gap nor intersection alone proves weight transfer. The timing of actual grips needs separate annotations and qualification. The scripted move stays available unchanged. Require a new contact policy, unseen clips and owner review before promotion.

[FRWF Arena results](dome-score.json) · [Backyard Fight Pit results](yard-score.json) · [Fitted joint positions and contacts](../../../tests/dockyard/fixtures/lift-audit.json)

Both venue configurations produced identical numeric rows in the review stage. The stage uses ring and floor settings. Full arena scenery, physics, input response, other move families and all-device performance were not qualified. The solver currently assumes an upright carrier, opposed receiver and the standard Slam baseline.

## Reproduction and cost

The original 30,182-frame intake took 285 s on the Mac. Reusing it for the annotated solve took 8.37 s. After the temporary workspace expired, we recovered the ASCII notes, removed the original media binding, regenerated the nominal-clock fixture and measured about 1.2 s to fit after rig loading in each arena. These timings exclude source selection, manual landmark work and cold page startup. Manual time was not measured. Another clip needs new shot boundaries, scale, role and side choices, visible and hidden point labels, holdouts and contact review. There is no automatic pose detector in this path.

The optional scientific Python stack was unavailable in the refreshed workspace. The original source was not fetched again. The portable path reconstructs from the retained proxy coordinates. It uses a standard-library implementation of the same interpolation family. The independent SciPy parity check remains pending.

Run the built preview and capture synthetic screenshots with the following command. Use an installed local Chromium through FRWF_CHROMIUM if needed.

```sh
node tests/dockyard/showcase.mjs 'http://127.0.0.1:4206/motion-lab?example=lift' /tmp/motion-check
```

The checksums cover the three browser captures and the machine-readable summaries. Private annotations and audits live outside the public asset tree. The synthetic route can be removed independently of the scripted game and recorded-bout route.

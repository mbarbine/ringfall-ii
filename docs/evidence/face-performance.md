# Expression review from the bell to the finish

Both wrestlers greet the room. Look for raised cheeks, warmth around the lower lids, open lips and a slight difference between the corners. As the exchange starts, attention shifts to the opponent. At the finish, an exhausted winner can barely manage a smile. A fresh winner can let out a roar.

| Wrestler | Original opening | New opening | Staged win at 55 seconds |
| --- | --- | --- | --- |
| Thomas “Double H” Morse | ![Original Thomas](rendered/faces/thomas-before.webp) | ![Thomas opening](rendered/faces/thomas-bell.webp) | ![Thomas after a hard win](rendered/faces/thomas-pin.webp) |
| Beer Bandit Bill | ![Original Bill](rendered/faces/beer_bandit_bill-before.webp) | ![Bill opening](rendered/faces/beer_bandit_bill-bell.webp) | ![Bill after a hard win](rendered/faces/beer_bandit_bill-pin.webp) |

The portrait camera uses each roster model in seat 0 with fixed light and angle. The last column is a controlled pose with low reserve and head damage. Each row is an independent fixture. The source assets are the game's existing roster and original procedural geometry. No personal images or new performer data are bundled.

## The 1,000 studies

[Face selection](../../src/face-performance.js) defines 25 families. Each has five intensities, four deliveries (steady, bright eyes, one-sided, exhale) and two leading sides. These are reproducible combinations of six controls. Related studies can look quite similar at match distance. The renderer computes only the current controls and never loads the study sheets.

| Phase | Families | Studies |
| --- | --- | ---: |
| Opening | Welcome, delighted, playful, beaming, confident | 200 |
| Live | Resolve, exertion, flinch, winded, challenge | 200 |
| Win | Triumph, relief, pride, disbelief, roar, exhausted, defiance | 280 |
| Loss | Stunned, frustration, rueful, aching, spent, dazed | 240 |
| Draw | Uncertain, resigned | 80 |

- Walk-ins, immediate starts and held openings use the strongest two intensities. Seats rotate through different smiles. An early strike or guard eases out the welcome in six simulation ticks. Contact takes priority. A quiet opening settles by tick 96.
- At the finish the method, result, team, duration, reserve, health and head injury narrow the choices. The match seed, identity, seat and finish tick vary the selection, delivery and timing. Rematches can revisit a family. Replays of the same booking reproduce its performance. Reduced motion skips the result ramp.
- [The fitted mesh](../../src/face-rig.js) measures the lip seam on each compatible body, moves cheeks, brows, eyelids and lips before skinning, and attaches one curved upper dental arch to the head. The original gaze, blink, effort and damage layers still participate. Unknown meshes fall back to the old rig. Masks and facial hair keep their coverage.
- No simulation writes, new events, protocol fields, clock changes or gameplay RNG draws. Historical rules through 38, training and free exploration keep the earlier expression path.

## FRWF1 material worth retaining

The [pinned heritage source](https://github.com/mbarbine/platphorm-frwf/tree/7b11c651b4d881f51f0581bfc4b0b412e327d2b7) preserves these useful references.

| Source | What carries forward |
| --- | --- |
| [Face motion](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/animation/faceMotion.ts) and [skinned face](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/skinnedFace.ts) | Opponent gaze, blink timing, impact reactions, a jaw pivot and lid and brow movement. |
| [Model audit](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/docs/assets/character-expression-audit.json) and [CC0 jaw bindings](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/generated/facial-bindings.json) | The 19 audited GLBs report no facial morph targets or eye bones. The old 653 jaw weights reference a 14,517-vertex base. FRWF2's fitted stream has 16,489 vertices. Direct index reuse would be unsafe. |
| [Coverage shell](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/garmentShell.ts), [garment fit](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/fittedGarment.ts) and [Chad's draped garment](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/public/characters/draped-garment-assets.json) | References for the next wardrobe review, including a draped shirt and underlayer coverage. |

**Wardrobe direction, deferred.** Check how fabric hangs from shoulders, clears the chest, folds at armholes and compresses at the waist. Stretch should follow load. Loose hems need thickness, gravity and a small visible gap from the body. Retain close compression fits where intentional. Review raised arms, leaning, grappling, sitting and prone poses across physiques and rear angles for clipping and lost coverage. Require current binding compatibility, asset provenance and owner review before importing any garment.

## Reproduce the review

Use the repository dependencies and Playwright Chromium. Set `FRWF_CHROMIUM` to the executable when using an existing installation. The capture script writes curated candidates and the offline viewer under ignored `test-results/expressions/`. Keep the developer server on loopback.

```sh
# tools/capture-expressions.mjs
node --test tests/face-performance.test.js
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/expressions.spec.js --output=test-results/facial-input
node tools/capture-expressions.mjs --roster --bout --bank
node tools/build-face-review.mjs
node tools/check-face-review.mjs
```

For a matched comparison, run the capture script without flags in a clean baseline checkout with only the capture harness added. Use that checkout's `test-results/expressions` directory and the full commit SHA as the two arguments to `tools/build-face-review.mjs`. Without a baseline the viewer compares the walk-in and bell. All 1,000 tiles use Thomas in one fixed pose. The rematch view uses five chosen seeds that span the healthy pinfall families. Each row holds the method and tick fixed as condition and outcome change.

## Evidence and boundaries

- Original portraits from `16ebb8ade0f544f4b890ed9c3d1f702504ff86a8`. Integrated source base `6dc6d2fd894ca3dbe535bac206c7b3997a7c9683`. The 25 sheets were rendered with the original base plus this rig and the same fixed recipes, independent of match selection. The roster, rematch and arena captures use the integrated base. WebGL in Chromium with SwiftShader.
- In a separate seed 17 Turkey Dome CPU match, Bill opened beaming and Thomas confident. Thomas won by pinfall at tick 5,206 (86.77 s). His exhausted finish and Bill's aching finish were preserved with blood disabled and reduced motion enabled. This simulation is independent of the 55-second portraits.
- Holding Thomas's healthy pinfall win in seat 1 at tick 3,300 for seeds 1–160 yielded 112 base choices across five families and 160 distinct six-control vectors to four decimal places. This measures control variation. Perceptual uniqueness and non-repetition across unlimited matches are not guaranteed.
- Reconciled with main at `e851ddd61febfa30aa1b16b210bf2c268e6c064f` after the strike queue and Escape key updates. 109 focused Node tests passed, including replay, roster fit, CPU rewind, guard and strike selection. The archive index reconstructs the original tree from 6,936 entries. The art checks verified 136 runtime files, 24 venue assets and 15 venue images. The offline viewer decoded all roster views, 15 rematch portraits, 1,000 study tiles and four arena stills with network access disabled.
- A complete release sweep, physical mobile and GPU qualification, and deployment remain outside this review. The production merge gate stays in place.

# Ringwear in motion

The new shirt and tights sit over the existing kit. Watch the hem on the side where the arm rises. The shoulder takes up slack, the opposite side gathers and the cloth settles as the arm comes down. The waistband remains covered throughout.

| Matched pose | Before | Fitted |
| --- | --- | --- |
| Thomas in guard | ![Original fitted torso](rendered/ringwear/thomas-ready-before.webp) | ![New collar, folds and clearance at the waist](rendered/ringwear/thomas-ready-after.webp) |
| Chad raises one arm | ![Original sleeveless shirt](rendered/ringwear/chad-salute-before.webp) | ![Sleeve opening and asymmetric pull on the hem](rendered/ringwear/chad-salute-after.webp) |
| Bill lifts his knee | ![Original shirt and tights](rendered/ringwear/beer_bandit_bill-kick-before.webp) | ![Fabric gathering above the raised thigh](rendered/ringwear/beer_bandit_bill-kick-after.webp) |
| Chelsea loads a slam | ![Original grapple from the reverse angle](rendered/ringwear/chelsea-load-reverse-before.webp) | ![Shirt compressed during a two-body hold](rendered/ringwear/chelsea-load-reverse-after.webp) |

## What came forward from FRWF1

The [archived coverage masks](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/generated/garment-coverage.json) describe cotton and denim on a common 16,489-vertex template. The [shell](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/game/presentation/garmentShell.ts) shares bone weights and UVs with the original body. The [draped asset](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/public/characters/draped-garment-assets.json) was made for Chad alone.

The audit verified ten distinct mask digests, original Chad's GLB and the matching raw index and UV streams on the current roster. Fifteen populated entries supply reference forearm and thigh coverage ratios. Three younger variants inherit those cuts. Thomas, Atlas, Vex, Nova and Brick have empty entries and use individually specified stretch cuts. The ratios guide sleeve length, ease and thigh slack. Partial masks are unsuitable as literal boundaries around the boots, fingers and pad edges. No old binary, photo, texture or recording was added to the game.

## Fit and limits

- Cut panels on the fitted clone, interpolate each cut edge's UVs, muscle target and four strongest joint weights, then turn the edges in. The printed art stays in the original pattern coordinates. One additional skinned draw per visible fighter in the isolated colour pass costs 5,451–6,180 triangles on this roster. Shadow and post-processing costs are separate.
- After both final poses, measure four chest-to-pelvis spans, both shoulder elevations and hip flexion. Use local gravity, opponent hand and chest proximity, mat orientation, dampness and recent impacts to distribute clearance and folds. The opaque lining stays in place. Reduced motion and light rigs omit secondary flutter.
- Recompute from the posed skeleton and recorded state. No solver history, camera time, random draws or changes to authority. Rules through 38 hide the outer layer. The unsupported-rig fallback keeps the original kit.
- This is a pose-based approximation for sportswear. The hands, chest and floor provide local pressure estimates. Full cloth self-collision, loose coats, hardware GPU timing, physical mobile devices, production deployment and exhaustive move-by-costume review remain untested or outside this change. Deep holds can still interpenetrate. The owner can review the matched frames before merging.

## Evidence

Matched captures use the renderer and assets from `ef60d34ea5fe3e10d6af6a5c626b7a4f4e71f917` with and without these garment changes. Playwright 1.66.1 used headless Chromium 158 with SwiftShader. The close views deliberately crop extremities to show the cloth. The arena views use the game camera.

| Check | Result |
| --- | --- |
| Roster | 23 wrestlers × 4 views, 92 pairs. Front, back, entrance and kick. |
| Motion | 4 wrestlers × 20 frames, 80 pairs. Ticks 1–39 every other tick, viewable at quarter speed. |
| Contact | 4 bookings × 7 stages × 2 angles, 56 pairs. Live input simulation, tie-up through recovery. The hit is asserted at tick 71. |
| Arena | 4 pairs at Turkey Dome. Both seeded matches ended with Thomas winning by pinfall at tick 5,206. |
| Offline viewer | 232 pairs decoded in Playwright. Playback and 390-pixel layout passed. |
| Local regression checks | 167 targeted Node tests passed across 27 files against `7f012184773ce5db787ba3832cb221af29629162` plus the patch. Includes poses, both touring builds, shared resource ownership, replay, compatibility and contact. |
| Browser | Seven checks passed on both the capture revision and `7f012184773ce5db787ba3832cb221af29629162` with this patch. Desktop and phone kick, grapple and slam, visible official, entrance, keyboard and touch first kick, and muted scheduled audio. |
| Integrity | Production build, archive verification (6,936 entries), and art verification (136 originals, 24 venue files, 15 responsive images) passed. Existing large bundle warning. Full release suite and external device qualification not run. |

## Reproduce

Use the locked project dependencies and a Playwright Chromium installation. `FRWF_CHROMIUM` can point to an existing executable. The optional audit takes a local FRWF1 checkout at the commit linked above. The ordinary build needs no checkout of FRWF1.

```sh
# Run from the PR checkout
node tools/measure-ringwear.mjs heritage
node --test --test-concurrency=2 tests/{presentation-lifecycle,articulated-contact,breakfall-contact,mat-rig,cinema-lens,rules30-compatibility,locomotion,garment,ringwear,body-clearance,face-performance,continuation-receipts,strike-chain-queue,fight-night,first-bell,athletic-motion,rhythm25,prop-clearance,impact-accent,condition-rubble,archive-revisions,archive-authority-boundary,front-row,kinetic-presentation,referee-direction,kinetic-response,kinetic-follow-through}.test.js
npm run verify:archive && npm run verify:art && npm run build
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:browser -- \
  tests/browser/{expressions,first-bell,arena-life,arena-referee,venue-audio}.spec.js \
  --grep 'the entrance smiles|one (keyboard|touch) Kick through the entrance connects|first Kick, real grapple|visible official|native Web Audio' \
  --output=test-results/gar-ui --trace=off
```

For the paired review, use a clean base checkout with dependencies installed alongside the PR checkout. Copy only the capture harness into the base. Run these commands in Bash. The generated HTML stays under `test-results`.

```sh
# The base checkout is at ef60d34ea5fe3e10d6af6a5c626b7a4f4e71f917
base=../ringwear-base
cp tools/capture-ringwear.mjs "$base/tools/"
(
  cd "$base" || exit 1
  node tools/capture-ringwear.mjs --before --roster --motion --contact
  node tools/capture-expressions.mjs --bout thomas
  cp test-results/expressions/bout* test-results/ringwear/before/
)
mkdir -p test-results/ringwear
cp -R "$base/test-results/ringwear/before" test-results/ringwear/
node tools/capture-ringwear.mjs --roster --motion --contact
node tools/capture-expressions.mjs --bout thomas
cp test-results/expressions/bout* test-results/ringwear/after/
node tools/build-ringwear-review.mjs
```

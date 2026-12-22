# Strike distance, guard response and garment recheck

December 22, 2026 · [Per-move results](contact-recheck.csv) · [Original queue](surface-catalog.csv)

The comparison starts from 89c4601c0a1a31bf65de1cc54429198124edbb31. The final integration also includes the rolling escape changes from 1d8b6c73522c6595758cb3245d207a05f602c923. The simulation still owns reach, guard eligibility, damage and recovery timing.

## Replaying the 128 flags

Both columns use fresh Holly Claw and Mondo rigs for every ID. This isolates previous move history while retaining the three samples within each move. The old queue shared rigs across moves. Two old flags, tornado_heel_kick and shutout_axe_kick, did not reproduce on the isolated baseline.

| Measurement | Isolated baseline | Revised |
| --- | ---: | ---: |
| IDs with any exterior crossing | 126 | 36 |
| Poses with any exterior crossing | 183 / 384 | 47 / 384 |
| Poses with same-panel crossings | 74 | 31 |
| Poses with shirt and waist crossings | 53 | 3 |
| Poses with crossings between outfits | 113 | 25 |

A pose may occur in multiple rows. The CSV records individual triangle crossings separately from affected poses. No ID gained affected poses. The remaining staged flags span 13 heavy attacks, 9 flight moves, 9 prop sweeps, 4 grapples and one clinch. Prioritize tie_headbutt, the three gutwrench variants and butterfly_suplex for paired motion review.

The staging tool assigns an action directly and samples three poses around estimated contact. A prop attack in this test has no equipped object. The separate ringside check uses actual commands after positioning both wrestlers. It checks acquisition where needed and follows the recorded impact in each seat. The door slam and leap missed from the original wall-side setup, so both use the open side. All 48 object IDs resolved once in each seat. All 288 exterior checks at three ticks before, on and three ticks after those events were clear, including the nine sweeps. This check does not measure weapon geometry, finger contact or the whole motion between samples.

## Distance and reactions

The distance check uses 21 standing input routes, five opening distances, both seats and an open or held guard. All 420 attempts resolved once. At each route's reference distance all 42 open attempts hit and all 42 guarded attempts blocked. At 2.8 m all 84 attempts fell short. Range selection may change the actual move. At 1.85 m the successful approaches used meteor_high_punch or switch_air_kick. The initial gap is distinct from the distance at impact.

Playwright captured high and body blocks, a duck, a shin check, a high kick and an uppercut. The separate left hook comparison used five frames each for hit, block, exhausted guard and short. The exhausted take sets stamina to five just before contact. The input checks exercise keyboard, touch and virtual gamepad. These are software-rendered checks. Physical phone performance and every possible pairing remain unverified.

## Repeat locally

Run with the game assets and Chromium available. Compare results by ID, since sharded output order varies.

```sh
# Repository root
queue=docs/evidence/surface-catalog.csv
node tools/audit-surface-catalog.mjs $(awk -F, '$6+0>0 {print $1}' "$queue")
node tools/audit-ringside-surfaces.mjs $(awk -F, '$6+0>0 && $2=="prop" {print $1}' "$queue")
node tools/review-distance.mjs
FRWF_QUICK=1 FRWF_GUARD_CASES=0,2,4,5,6,7,13 node tools/capture-guard.mjs test-results/guard
FRWF_COMPARE=1 node tools/capture-guard.mjs test-results/contrast
node --test tests/strike-approach.test.js tests/chamber-support.test.js tests/impact-spray.test.js
```

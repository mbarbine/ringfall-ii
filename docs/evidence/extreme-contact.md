# Extreme kicks and compressed grapples

December 22, 2026 · [36 move results](extreme-contact.csv) · [Previous audit](contact-recheck.md)

The baseline is 71cc44281bb8537fdfce81eafd519ac389e7a4ed. This pass also incorporates the clutch control changes in b79f0a41481a967b692b8277ba6668006b2216ec. Combat rules, hit timing, reach, damage and the independent triangle test are unchanged.

## What changed

- The striking knee opens outward around the hip-to-ankle axis as it rises. A braced block or resolved knee strike keeps its fitted bend.
- A low bridge and a waist grip need extra room to rotate the receiver past the carrier's shoulder. The correction follows the existing lift and release curve before the palm fit. Higher bridge grips retain the original spacing.
- Against a standing opponent, excess forward travel is absorbed before hand contact. The correction cannot take back more than the pelvis advanced. Planted feet are solved again. Held equipment and body dives keep their dedicated contact paths.

## Acceptance checks

| Check | Scope | Poses with exterior crossings |
| --- | --- | ---: |
| Original three samples, previous revision | 128 moves, 384 poses | 47 |
| Original three samples, revised | 128 moves, 384 poses | 0 |
| Consecutive ticks around estimated contact | 36 moves, 252 poses | 0 |
| Actual prop sweeps, both player slots | 9 objects, 54 poses | 0 |

The staged samples use fresh Holly Claw and Mondo rigs in Turkey Dome with seed 17. Each move retains its own pose history. The consecutive run samples every tick from three ticks before estimated contact through three ticks after it. It is a separate playback, so it also checks the effect of advancing one tick at a time. During development it exposed seven affected poses missed by the three-sample pass across Shining Wizard, Butterfly Suplex and the Rolling, Jade and Thread Gutwrenches.

The geometry check measures outward garment triangles, including seams. A clean result does not establish continuous clearance of skin, hair, hands or every roster pairing. The throw midpoint is a staging estimate. A staged defender does not simulate an actual hit reaction. Staged prop sweeps share the same unarmed fallback. The separate ringside check uses pickups, real commands and the recorded impact tick in both seats. The 420 standing distance and guard outcomes matched the previous run byte for byte.

Playwright review used a single front oblique view of the staged moves and consecutive captures for the five pressure cases. The separate folding chair replay showed approach, contact and recoil from front and reverse views. These isolated renders omit the arena. They cannot verify all hand placements or rule out occlusion from gameplay cameras.

The focused Node run passed 113 tests, including the 12 consecutive contact regressions. The clutch timing suite passed all 11 tests after the main branch sync.

## Reproduce

```bash
# Repository root
all=$(awk -F, '$6+0>0 {print $1}' docs/evidence/surface-catalog.csv)
remaining=$(awk -F, '$5+0>0 {print $1}' docs/evidence/contact-recheck.csv)
props=$(awk -F, '$5+0>0 && $2=="prop" {print $1}' docs/evidence/contact-recheck.csv)
node tools/audit-surface-catalog.mjs $all
node tools/audit-surface-catalog.mjs --dense $remaining
node tools/audit-ringside-surfaces.mjs $props
node tools/review-distance.mjs
node --test --test-concurrency=3 tests/{extreme-contact,chamber-support,cloth-*,guard-motion,standing-strike-detail,stage-cloth,impact-spray,paired-posture,ground-roll-fit,surface-contact,strike-approach,rack-clearance,grip-continuity,paired-pose,level-kick*,kick-*,strike-continuity,headbutt-contact,standing-contact,guard-response,guard-ownership}.test.js
node --test tests/lock-timing-receipts.test.js
FRWF_QUICK=1 node tools/capture-cloth-contact.mjs --catalog $remaining
FRWF_QUICK=1 node tools/capture-cloth-contact.mjs --catalog --dense shining_wizard_kick butterfly_suplex rolling_gutwrench thread_gutwrench jade_gutwrench
FRWF_CAPTURE_CASES=chair:hit:normal node tools/capture-portable-contact.mjs
```

Quick captures use a single 400 × 300 view. Omit FRWF_QUICK for two angles at 768 × 558. Set FRWF_CHROMIUM to use an installed executable. Browser frames and logs remain local.

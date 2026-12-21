# Rope exchanges and mounted combat

[Irish whips and splashes](ropes.html) · [Mounts](ride.html) · [Move ledger](quality.html) · [Rope results](rendered/ropes/matrix.json) · [Mounted results](rendered/ride/matrix.json) · [Joint measurements](rendered/ride/rigs.json)

December 21, 2026 · [Gameplay 73e85768](https://github.com/mbarbine/plathorm-FRWF-2/commit/73e85768ad00c5c8e05dc2c5b45449cd1895e2cb)

Start with **Corner • slip** and advance from tick 175 through the pad crash. At impact, select Crane to see the open rope. Then compare **Pressure and release** with **Guarded hold** at ticks 46 and 49. Each page has the original inputs, selected cameras, recovery tick and side-by-side captures when the same tick and angle exist. The elapsed time between samples varies.

## Local singles

Fresh singles cards use entry-only-v5. The thrower has already paid to engage. The returning wrestler pays for their own new attack. Replay cards keep their saved policy. A separate change slows outbound travel to 0.42× in the Whip training drill so the player sees the throw before the result screen opens.

The 352 runs cover 22 height-contrast pairs, both player slots, all 23 built-ins and eight outcomes. Each uses a fresh local strike-contact policy in the Dome. These rates describe controlled setups against known inputs. They do not predict a win rate against a moving opponent.

| Situation | Results | Observable behavior |
| --- | --- | --- |
| Front grip → Irish whip | 176/176 rope contacts | Hold Guard for the first shortcut or use Run + Grab. The roster fixture reaches the long rope at tick 82 in both slots. |
| Return Kick | 44/44 hit | Press 121, launch 129, hit 140, both ready 175. Damage 1.527–1.698 HP. |
| Return into Guard | 44/44 blocked | 0.299–0.332 HP chip. |
| Cancel or exhaust | 44/44 each | No attack or damage. The canceled input retains its original press ID. An exhausted return produces no rally announcement. |
| Corner whip | 176/176 charges | Use the guarded second shortcut, then Punch or Kick. |
| Splash | 44/44 per control | 1.805–2.007 HP. Contact at 188, attacker can cover on recovery, both ready 371. |
| Stop short | 44/44 misses | Dodge at 144, stop on the mat at 156, neither wrestler takes damage. |
| Slip | 44/44 evades | Dodge at 175, attacker hits the pads at 188 and loses 4 HP. Defender takes no damage. |

The return buffer accepts a single Punch or Kick within 2.25 m for up to ten ticks and launches at 1.47 m. A guard edge, interrupted state, lost target or expired distance cancels it. In the long splash setup, the attacker can check at ticks 119–165 and the receiver can slip at 166–185. Tests exercise both edges and the immediately adjacent invalid inputs. Short-side returns and rear entries have separate samples. Changing the starting distance changes those times.

The older early Kick launched on 121 and missed. During a successful slip, the old diagonal motion brought the two player origins within about 2 cm. The defender now travels along the unoccupied rope. On clean hits the attacker recoils away from the landing. The long-side slip fixture at 175 retains 65 cm of separation. Both roles and four corner directions cleared 48 cm in the sampled regression cases. The very last legal slip still leaves little time to see the dodge.

## Open Rules and Open Mat

The 528 mounted runs cover twelve scripts in the same 44 wrestler orders. The pounce starts from a staged downed opponent. The matrix records 968 follow-up contacts including 352 blocks, excluding the initial pounce. These controls are scoped to the freestyle mount. The standard mount retains its existing cadence.

| Situation | Expected and verified per 44 orders |
| --- | --- |
| Five clean or five guarded strikes | Head, body, smack, elbow and headbutt at 34, 47, 60, 77 and 100. All five contacts resolve for each script. |
| Hold and release | Pressure at 46 and 64. Guard reduces both debits from two stamina to one. Release at 71 and elbow at 93. |
| Escape on a pressure beat | Escape wins before the debit. A simultaneous elbow is rejected as escaped. |
| Reversal | Block 34, Guard + Grab 41. The simultaneous follow-up is rejected as reversed. |
| Interrupt an elbow | Escape at 33 cancels the elbow. At 34 escape is late and the elbow connects at 38. |
| Cancel a headbutt | Dodge at 39 ends the ride before contact. |
| Early pounce combo | Body, opposite hand, body. Blocking the first hit cancels the remaining two. |
| Recovery link | A clean contact opens the final four recovery ticks to one follow-up. Inputs at 37, 50 and 71 produce contacts at 47, 64 and 87. Guard, escape, replacement and dismount have separate tests. |

## Physical and visual evidence

The roster rig check evaluates 176 full-skeleton sequences at every tick through the selected windows. It verifies that posing leaves match state unchanged. The three-pair tuning probe also included similarly sized Chad and Dale, where leading straight in reduced the head-joint gap to 89 mm. A shoulder-led approach raised that probe minimum to 301 mm. Joint centers are proxies. Clothing, fingers, hair and surface contact still need visual review.

| 44 orders per row | Minimum head separation | Max one-tick wrist travel | Rider chest travel over three ticks |
| --- | ---: | ---: | ---: |
| Splash | 321 mm | 326 mm | — |
| Slip | 339 mm | 280 mm | — |
| Hold | 595 mm | 93 mm | 80–98 mm |
| Guarded hold | 595 mm | 57 mm | 40–49 mm |

Chromium captured 256 rope and 268 mounted views at 400 × 225 on the Performance preset. The rope comparison uses 83 earlier views from the rear-release revision 97a15bce. The mounted comparison uses 80 views with the incoming kinetic mount behavior at 3cf20dfd. The viewer only displays comparison pairs at identical ticks and angles. It checks 55 rope and 80 mounted matches. The controlled rope captures keep the original comparison strike settings. Their exact damage can differ slightly from the roster matrix. The matrix uses the current floor-strike policy.

A separate live 390 × 844 phone-layout test used keyboard movement, Guard and real touch shortcuts. It captured the running wrestler before the overlay, seven distinct poses, 2.97 m of pelvis travel and one rope event. The earlier failure sampled just two poses. The software renderer recorded a peak frame interval of 1.67 s in the saved run. This verifies the interaction and flight visibility only. Hardware frame pacing, real phone heat, alternate arena lighting, crowd response, injury detail and slow-motion direction remain open. The corner post can hide arms on Auto, and 326 mm of wrist movement in one tick still merits inspection.

## Reproduction

Run from the repository root with the catalog assets, installed dependencies and Playwright Chromium. Preserve the previous captures when refreshing current views. The baseline flag belongs on the earlier checkout with the corresponding capture harness.

```sh
# tools/rope-report.mjs and related checks
node --test tests/rope-review.test.js tests/ride-review.test.js tests/kinetic-mount.test.js tests/open-mat-catalog-rigs.test.js
node tools/rope-matrix.mjs
node tools/ride-matrix.mjs
node tools/rope-ride-rigs.mjs --roster
node tools/verify-grip-pad.mjs
node tools/capture-grips.mjs --ropes
node tools/capture-grips.mjs --ride
npx playwright test tests/browser/arena-context-actions.spec.js --grep 'Irish whip'
# Pass the test output directory containing 05-flight.png and 05-irish-whip.json.
node tools/whip-evidence.mjs test-results/arena-context-actions-*ropes-from-a-touch-shortcut
node tools/build-review.mjs
node tools/build-quality.mjs
node tools/check-ropes.mjs
```

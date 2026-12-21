# Running exchanges and reversals · review 04

Open [exchange.html](exchange.html) after extracting the complete folder. Use the route selector and the recording selector. Select any thumbnail to step through samples, then select the large image to zoom. The three continuous films have half speed, quarter speed, a contact jump and single-tick controls. The [move register](quality.html) and [CSV](move-quality.csv) retain all 539 moves.

Gameplay revision [439bbece47b71b6d43802fc430d00d0fee8fcd2c](https://github.com/mbarbine/plathorm-FRWF-2/commit/439bbece47b71b6d43802fc430d00d0fee8fcd2c). Node 24, a partial checkout, Playwright Chromium and software WebGL. The sequences use the game simulation, poses, GLB fighters and Arena. They do not use prerecorded attack outcomes. A fixed starting distance, two scripted controllers and seed 17 make these repeatable inspections. The visual samples use the Dome. No production deployment or native GPU certification.

## Start with three comparisons

- [Reverse Crescent](exchange.html#wheel_kick). Select Atlas vs Chelsea. At tick 73 Chelsea returns a high kick. The ankle-to-head distance on the fitted rig fell from 369 to 195 mm. The taller runner now bends into the brace during the windup. The angle and height change before the existing pose blend and foot constraints. Check the heel and near cheek at full zoom. These distances are between joints, not skin surfaces.
- [Punch into Kick](exchange.html#punchKick). The rope loads at tick 22. Inspect the drive at 27, the first strike at 71 and the follow-up at 93. Compare the old foreground rope with the current contact. The loaded span remains visible. Guard cancels the return in a separate route.
- [Step-in Boot](exchange.html#step_kick). The return kick had been hidden by the near rope. Compare tick 71. The normal recording includes a film. The second recording starts with a weave. Compare [Eagle Arch](exchange.html#eagle_suplex) for a paid catch and the change from thrown to down.

Before frames preserve the development comparisons. The first three precede the framing and reaction changes. The size comparison isolates the height adjustment. The [index](rendered/exchange/index.json) includes 50 current recordings and 526 sampled frames. There are 49 earlier frames. Performance uses Auto. Six Cinema recordings compare Ringside and Hard cam at impact and five ticks later. Projected head and pelvis centers stay within 83.1% of the viewport half-extent. Feet, hands, silhouette overlap and occlusion still need visual judgment. The muted films draw every tick at 60 Hz with the live director, without local time scaling. The contact gallery resets the camera on each sample.

## Input and contact

A press after a displayed frame applies to the next step. The local input adapter previously centered a late Kick toward the opponent. It produced a sweep even while Boot was displayed. Both seats now return the boot through reply tick 26. Paid Slam catches close after tick 16. The HUD switches to arm drag when legal. The tests exercise affordability, equipment, range and the final legal frame. The 60 Hz outcome rules and recordings are unchanged.

The [command matrix](rendered/exchange/matrix.json) includes 2,112 exchanges, 48 setups, 22 pairs with roles swapped and all 23 roster members. The 3,608 attack starts resolved as 2,068 hits, 1,056 blocks including timed parries, 396 evasions and 88 short attacks. This deliberate mix cannot estimate a player's hit probability. All runs reached both fighters ready. The brake test also checks that launch cleared.

| Situation | Observed result |
| --- | --- |
| Five rope combinations | 220 chains, 440 hits. The explicit second button started its move one tick after the buffered press. Punch → Kick produced six different kicks. |
| Clothesline, knee, forearm, runway kick and spear | 220 single strikes, one hit each. Another 44 guard brakes produced no attacks. |
| Closing target | 88 interceptions landed. Kick used 27 Stampedes and 17 Runway kicks. |
| Crossing and retreating targets | 88 short attacks with zero health loss and no damage mark. |
| Held guard, timed guard and weave without a reply | 44 each. The ordinary guard can cost health. Timed guard and weave produced no incoming loss. |
| Seven counter strikes and one grab | 132 successful replies each after a timed parry, a weave or a parry with a worn target. |
| Three paid catches | 88 successful lifts and landings each, fresh and worn. Only parries qualify for an air catch. |

## Reversal review

The [fitted samples](rendered/exchange/rigs.json) cover 484 fresh parry sequences. Strike distances use the selected wrist or ankle and the opposing head, chest or nearer shin joint on the scoring tick. Throw distances measure receiver hip travel from the final thrown sample to the first down sample. Peak travel includes the approach from tick 34 through 12 ticks after contact. It cannot by itself separate fast movement from a visual jump.

| Return after timed guard | Control | Joint distance or landing handoff | Peak hip travel per tick |
| --- | --- | --- | --- |
| Slip Cross | Punch | 136–226 mm | 150 mm |
| Corkscrew Uppercut | Up + Punch | 136–182 mm | 150 mm |
| Check Hook | Across + Punch | 136–234 mm | 150 mm |
| Riverside Shovel Hook | Down + Punch | 160 mm | 150 mm |
| Hook Sweep | Kick | 135 mm | 277 mm |
| Reverse Crescent | Up + Kick | 107–195 mm | 150 mm |
| Step-in Boot | Toward + Kick | 135–164 mm | 150 mm |
| Prism Arm Drag | Grab | 0–5 mm | 150 mm |
| Crater Drop | Slam | 0–5 mm | 232 mm |
| Eagle Arch | Up + Slam | 0–6 mm | 263 mm |
| Riptide | Left + Slam | 0–5 mm | 324 mm |

Seven counter strikes give different secondary torso, neck and limb responses on a confirmed hit. These are bounded reactions layered onto the existing pose and fall solvers. No new full-body physics engine was added. Fresh strikes usually produced a check. Reverse Crescent produced 26 checks and 18 staggers in the fresh parry sample. All seven strikes produced reels on the worn target. The four throws still report the same broad throw outcome. A damage-map update was recorded for every hit. A map update does not establish visible injury quality. Heat, local slow motion and deck events are measured separately from audio and visual approval.

## Reproduction and limits

Run from the repository root with Chromium, the game assets and ffmpeg available.

```sh
# tools/exchange-matrix.mjs and companion checks
node --test tests/exchange-review.test.js
node tools/check-modern-boundary.mjs
node tools/exchange-matrix.mjs
node tools/exchange-rigs.mjs
node tools/capture-grips.mjs --exchange
node tools/capture-grips.mjs --exchange-film
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:gameplay-evidence -- --grep 'timed guard answers'
# Keep the two keyboard runs and the separate compact-screen run in different folders.
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:gameplay-evidence -- --grep 'real grapple and advertised slam' --output=slam-results
node tools/exchange-keyboard.mjs test-results slam-results
node tools/build-quality.mjs
node tools/check-exchange.mjs
node tools/check-quality.mjs
node tools/check-flight.mjs
```

The two keyboard drills passed twice. In the saved isolated run both parries occurred at 78, both replies started at 85, and the cross and sweep landed at 93 and 96 respectively. Both had three distinct articulated frames before the result. The screenshots show the completed drill. The drill stops on scoring, so the full recovery measurement comes from singles. The runner used a local static preview and a Playwright import adapted to the installed package. The optional fight-lab endpoint was absent. Isolated frame p95 was 2,311 and 547 ms respectively in software rendering. The concurrent run reached 4,951 ms. There is no real-time performance signoff.

The [compact-screen test revision](https://github.com/mbarbine/plathorm-FRWF-2/commit/0305f4352352031e8ba7accdc61c49bd7b1259ec) preserves the concurrent More menu fix. The original click timed out at four seconds after the live game had already accepted Crater Drop. The test now allows twelve seconds for the browser to acknowledge that single click. It compares the advertised label with the exact move that started, verifies distinct poses on that input and requires one hit plus a health change. The separate five-second liveness limits remain in force. The first corrected run landed Dockyard Slam. The saved rerun landed Overpass with the grapple at tick 87, one Slam press at 326, five articulated frames and one throw at 383. The screenshots include controls and post-impact frames. The UI still covers part of the canvas at 960 × 540.

After the concurrent [drill guidance update](https://github.com/mbarbine/plathorm-FRWF-2/commit/2be0bb97b7b7cada71e17f4d5f1eeb7fccbbb5e0), 30 targeted tests passed across controls, grip prompts and exchanges. The viewer rebuilt against those changes. The saved browser captures retain their earlier revision and wording.

The five focused tests and modern boundary check passed. Of 2,652 tests in the 46 available top-level suites, 2,650 passed. Crossfire rules 28 and Yard rules 25 still disagree with their archived full-state hashes. Their actual values match the earlier baseline failures. No snapshots were changed. The full repository suite, room and hardware checks remain open.

Next inspect the 324 mm peak in the Riptide turn, the 277 mm sweep peak and the 234 mm Check Hook joint distance on the extreme pairing. Review live control timing, fatigue at entry, grip continuity, deflected follow-ups, corner and ringside obstruction, visible injury, shadows, crowd sound, reduced motion, touch and gamepad before signoff.

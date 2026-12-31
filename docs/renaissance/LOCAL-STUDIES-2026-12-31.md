# Renaissance · December 31 engineering record

All times in this log are UTC. For the earlier original baselines, deployment observations, cameras, rooms and learned policy comparisons, see [December 30](LOCAL-STUDIES-2026-12-30.md). Use the listed revisions when comparing specific results. Separate runs are never combined into a passing candidate.

## Program check and graphics failures

The [program sequence](QUALIFICATION-MATRIX.md) on `8825edb67da5d2f7a42a2068eb5b356d505d9df2` ran from 2026-12-30 22:25:34 to 23:45:40 with Node 24.24.0 and npm 11.21.3. Boundary, original art, archive, 3,285 controls, 12,211 unit checks, legacy compatibility, timing, contact and rooms passed. No unit test was skipped. The browser stage passed 221 of 228 scenarios. The saved Adrenaline replay, guarded touch Kicks, keyboard focus isolation, held Escape, grapple through rematch, mode navigation and the table Powerbomb failed. The runner did not reach Fight Lab, show or gates.

The replay stopped advancing at tick 1,612 after an ANGLE Metal host memory allocation failure. Additional contexts were lost or unavailable. This demonstrates a specific interruption on the test host. There is no causal link to a particular resource allocation or to the reported five-second freeze on a player's device.

The stage importer, stabilization checker and desk all returned 1. Eight of the sixteen required stabilization commands had passing records. No F batch had complete evidence, no move had all required evidence layers and no R gate was qualified. Timing has its own stage in the program, outside the sixteen commands.

| Private record | SHA-256 |
| --- | --- |
| Original qualification | `aeedf857ff384fb9bd520965b7c3b6f8071381750d250b9419cc6e472565f50c` |
| Renaissance stage review | `a32d609e500d9fff29f785099deba5ea714345f75d25c26af04706af844227fe` |
| Detached stabilization receipt | `704d3843cee821a52e17be4871757e23ccc689ed85c4d7d20da116e061e3e8e5` |

On `38668a4a61bd804b6337febc9f948b814d9a11ae` all nine recovery and room scenarios passed on local Wrangler in Chromium. A separate selection passed all eight cases, covering the seven previous failures plus keyboard Kicks. The same frame, seat, incoming authority and control release were checked in the recovery cases. A user can opt into the fenced [Performance retry](../controls.md#recovering-the-arena-display). No automatic quality change was made to the Adrenaline recording. No fault injection is needed to observe the earlier failure.

## Standing control and arithmetic comparison

`c5d1882f9635b1ae705717f851dcd259c4beffc8` adds legal steering and digital openings. `4330545d870ffb3074089d8b44ed832596866d3b` introduces the isolated fifth-Punch recording study. In the 26-test browser-enabled run 25 checks passed. On tick 39 of the remaining case, a clock text update moved the measured steering pad. Pointer release measured 24.03125 px from its center. At `28b4c0bf8045a20790a6a0b7305d1db4389f7f0c` the pad stays fixed, the tolerance remains exact at 24 px, and a missing recipe code or move in the plain Singles comparison is serialized as null. Three real keyboard and pointer cards passed the focused browser check. Nine separate variant and recipe checks passed.

The native optional book at `4330545d870ffb3074089d8b44ed832596866d3b` observed six starts including the candidate fifth Punch at tick 166, its resolution at 173 and the next Punch at 192 or 203 depending on Guard. Verification reproduced the observations and the hold in both seats. The first state mismatch was tick 49. The first decision mismatch was tick 109 in seat 0 and 147 in seat 1. At the fifth unguarded contact, seat 0 measured 0.81704194 HP loss in Node and 0.81041018 in Chromium. The separate unnamed streak serialization issue does not account for the HP difference. Live commands, replays, rooms and the ordinary recipe book remain unchanged.

The [isolated comparison](STANDING-PLAY.md) on `4330545d870ffb3074089d8b44ed832596866d3b` used 1,008 branches covering 173,186 ticks per method in Node 26.15.1 and Chromium 159.0.8154.113. Report digest `1c5142af3a8be5e492b46962469ba7e400ae8817d28c283388ed1672e72b3efb`.

| Method | State differences | Decision differences | Changed decisions vs native Node / Chrome | Step and serialize seconds Node / Chrome |
| --- | ---: | ---: | ---: | ---: |
| Native | 971 | 350 | 0 / 0 | 11.52 / 9.44 |
| Near axis | 95 | 7 | 346 / 0 | 11.64 / 9.30 |
| Geometric | 0 | 0 | 349 / 2 | 11.58 / 9.24 |

The clocks exclude hashes, browser transport and drawing. A single run does not establish a speed advantage. Identical outputs across these engines still differ from historical native outputs. The new calculation stays private and isolated. Input discovery missed the optional Lead Cross in both seats by design.

## Canvas changes and concurrent integration

At `f07f29337283b9d7e8d85636ac9d55eb35315ac7` the [input studies](STANDING-PLAY.md) and the concurrent shadow changes at `a3861de3870ea41cb31eb95c3377992e28f06670` were checked together. The targeted suite passed 75 cases with three opt-in browser checks skipped. All 26 checks in the browser-enabled group then passed. The build, modern boundary, art, archives and legacy replay checks passed.

At `9db0e4a080b3990adf89b3c342dff73582d3d3f2` the current WebGL renderer sets logical dimensions and pixel ratio together, checking both renderer metadata and actual canvas dimensions. It retains the selected quality, external and spatial renderer policies, and the historical graph. Eighty tests, modern boundary, original art, archive and legacy checks passed. All nineteen local browser cases passed, including the previous failures, recovery, full-detail frame timing, rooms and the new [buffer journey](../../tests/browser/arena-buffer.spec.js).

| Cinema at 1.25× density | Earlier build `f07f293` | Changed build `9db0e4a` |
| --- | ---: | ---: |
| Width and height pairs written to open 1600 × 1000 | 6 | 2 |
| Pairs written during two caption toggles at paused tick 16 | 2 | 0 |
| Pairs written to resize to 1350 × 900 | 1 | 1 |
| Renderer frame before and after the pause | 76 / 76 | 76 / 76 |
| Resumed tick and renderer frame | 25 / 94 | 25 / 94 |

The earlier static preview failed the new assertion, as expected. The changed Wrangler build passed. These are DOM attribute mutations. They do not measure physical memory, command-buffer reuse or actual allocations. A separate full-quality timing screenshot included 59 fps, 23 ms p95 and just five GPU samples. Longer runs have different tails.

The latest tested local integration in this batch was `ecfc353c3c3fbb7d754ba1955b965555dce9368d`, including shared main `db20b431d0d697432b632b57c9e86ca63974a114` and its default probe fix. It passed 130 checks, build, modern boundary, art, archives and legacy checks. Automatic approval review previously declined a push because the shared main branch triggers an automatic production rollout. The local integration did not push or start a deployment.

The first temporary synthetic camera pair and its derived study have been retired after their inventories were verified. Only the independent holdout reservation remains in the dedicated training registry. No performer fixture or private media is in this record.

## Additional steering and ringside calls

The expanded isolated browser job at `9db0e4a080b3990adf89b3c342dff73582d3d3f2` recorded and reverified all 48 newly discovered cards across 31 move IDs, including 18 using the steering pad. The 96 hit and Guard histories reproduced 30,834 ticks between Chromium and Node under `direction-v1`. Patch gaps varied from 0.278 to 15.879 mm, with the largest on the guarded Diving Forearm in seat 1. Compared with native Node, 92 full histories and 36 decision histories changed. No command or gesture change was observed. This job does not establish native gameplay, coverage for the other cards or device acceptance.

In a full-detail Adrenaline replay the desktop call crossed the control stick. Compact screens suppressed the call. `31a6dbccf0aeb2c54de6e46a457ccb16a90061b0` puts the optional ringside call alongside the match feed, respects actionable meters and discards future, training and superseded events. All 122 selected Node tests passed along with build, original art, archive, boundary and legacy. Playwright initially rejected the trace option inside a describe block. After moving it to file scope in `b211d17bcedf696c7c04d68e937821b90afb28cc`, portrait passed but desktop and landscape showed a stale call at tick 196. The landscape call also covered part of the thrower's face.

`51290645814edaf3383c2225582d640de8e51c7b` now checks the expiration on the first displayed frame at the deadline between HUD updates. Short landscape viewports share one row when possible. All 442 selected Node tests, build, original art, archives, boundary and legacy passed. All 25 local Wrangler browser cases passed, including three [replays](../../tests/browser/ringside-caption.spec.js), first Kick on both input paths, Adrenaline, graphics recovery, canvas dimensions and control clearance. On 1280 × 800 keyboard, 390 × 844 touch and 844 × 390 touch, the Dale Damage call appeared alongside Hit taken at tick 81, remained at 195, and was gone at 196. No measured call overlap with controls or feed was seen. The desktop Adrenaline image now leaves the stick clear. On the short replay the referee's head still crosses the row, so an additional placement check is needed. The setup uses simulated touch in Chromium.

The next two pairs of temporary synthetic camera captures, exports, cached results and fit jobs were retired using their checked inventories before their expiration. Associated temporary analysis logs were also removed. No live roster, video transfer, training or release change resulted.

## Landscape scores and media handling

`f09661f31dff292c3ad41a3c973173f0b74d3c37` incorporated upstream `4f094e0751b6fd115425a60e7cdb36c4bd92d3ad` through gamepad release observation, replay highlight bounds and light placement with empty slots. The Node 24 selection passed 593/593. `83eea6ef9515ea8a0293f2c320ddac51efbb3f9c` and `bada13e61eb78ebea55ab363861f48a488f660a7` each passed 594/594. All three passed the production build, art and archive checks, modern import boundary and legacy verification. The first layout change passed six of seven browser cases. A fractional position put a landscape call at y = 106.45. Matching the actual score and shortcut bounds in the second change passed all seven. In the 844 × 390 replay the call fit between y = 66 and y = 85.906 with both faces clear. Live touch operation was checked separately from replay geometry.

## Native and intermediate lift samples

At `1deeea01cfacc02a8bd10b1e1b0a358cc56d77bc` the detached [support study](SUPPORT-STUDY.md) passed 15 automated checks. Two new stereo synthetic takes from the game rigs reproduced their cached results. The left and right take digests were `ed9dbe4462342c81087b1763191a3593cc27c3c0343043773e60783955e74546` and `7df0a9f446fa4c0aea8d9a9feba38004db5817e83b445e45229762b0ddde408e`. Reprojection RMS in pixels moved from 15.8445 to 16.2349 and from 15.2037 to 14.9330, respectively. The first angle regressed. Neither take entered a training set.

Both alternate arms connected in all eight pair and seat combinations. The original transfers had 98 buried patches among 112 loaded observations. All 112 alternate observations cleared the whole-tick checks. Independent sampling at each quarter of a tick found 14 failures among 288 loaded observations, two on Chelsea and Wrecking Ball in the first seat and three for each pair in the opposite seat. Three of eight paths cleared both checks. No sampled transition introduced an overlap. Inherited overlap remained at 68 native and 272 intermediate observations. The new support points displaced recorded targets by up to 172–241 mm across the eight trials.

Each ordinary and alternate comparison returned 1 at the promotion gate. All eight ordinary exports were byte-identical with the alternate solver enabled or disabled. The two four-file aggregate digests were `665404cadfa6e7176a208575ec4a9f4b1e67f98b218d7224b3b60074354dc172` and `e881d58a2a39e3f72cc74e3c3a669ee16f8d0099e7cf61b5e478f715edbd7175`. No new carry pose was selected for play.

## Centered strike replay and shared main

`f31c8e56557c19c1b2ecc0e89aacc0e4cdbade83` passed 10/10 centered strike tests on Node 24 and 26, legacy and modern boundary checks and archive verification. The [independent study](STANDING-PLAY.md#compare-centered-strikes-across-runtimes) on Node 26 and Chromium ran all 1,008 hit and guard branches. The generated input and packet schedules first diverged on the unguarded Collar High Cross in seat zero at tick 205, Esquiva Hook in seat one at tick 314 and Return High Palm in seat zero at tick 193. Running both versions of those three schedules gave 1,011 recordings and 173,906 ticks per policy. Report digest `529c371030914f4f271c3266714e11e27ae25a642375a2cddc9a1f2945a151d6`.

| Angle and wear | State differences across engines | Decision differences | Control differences | Control differences from ordinary Node in Node |
| --- | ---: | ---: | ---: | ---: |
| Native, current | 974 | 353 | 15 | 0 |
| Native, tie to one | 974 | 0 | 0 | 8 |
| Native, symmetric | 974 | 0 | 0 | 5 |
| Isolated, current | 0 | 0 | 0 | 15 |
| Isolated, tie to one | 0 | 0 | 0 | 8 |
| Isolated, symmetric | 0 | 0 | 0 | 5 |

For the first case the Step Kick at tick 40 had lateral projections of approximately −1.54 × 10⁻¹⁶ and +5.44 × 10⁻¹⁷. The strict sign test read opposite sides of existing wear. That affected a later poise threshold at tick 186. The measured values were 35.873 and 36.476, giving 21 and 14 ticks of stun. A fixed tie to side one recovered the 21-tick result in this example. No alternate preserved all ordinary Node control histories. None entered match, room or archive code.

`65c1f76079939e9f2334d1511843343638722647` integrated `ccb00a2bd7728a61142d77c4cc6d9111c8d8ff37` including private evidence reader changes. All 344 Node 24 Renaissance tests passed. The initial restricted run could not bind a temporary socket in the file inventory test. With that local fixture allowed, 138 refinement video tests and 22 Dockyard Python tests passed. Local main advanced to the merge. This did not start a deployment.

## Bearing interval and the turns into it

`6f0b6f48dd37642d3862f82906d2a9a230cbbcd7` retried the loaded path with a wider starting search. Node 24.24.0 passed 11 support tests. The synthetic stereo jobs yielded 281 and 282 replay ticks. Reopening both cached cameras reproduced the first take byte for byte. Across 263 and 264 projected ticks the fit changed RMS error from 15.84 to 16.23 pixels for the first take and 15.20 to 14.93 for the reverse. The corresponding peak grip gaps were 1.614 and 0.543 mm. Neither camera result can train or serve a policy.

The four ordered pairs in each seat used the [same audit](SUPPORT-STUDY.md). All eight proposals cleared the two-hand load on 14 native observations and 36 interior observations each. There were no newly introduced sampled overlaps. The existing transfer still overlapped during entry and exit. Each cell below counts affected arm samples in the 22 edited transition ticks or their intermediate joins. These are private synthetic tests.

| Holder and receiver | Seat 0 native | Seat 0 between ticks | Seat 1 native | Seat 1 between ticks |
|---|---:|---:|---:|---:|
| Chad and Dale | 9 | 35 | 8 | 30 |
| Chelsea and Wrecking Ball | 8 | 37 | 8 | 28 |
| Wrecking Ball and Chad | 10 | 39 | 8 | 31 |
| Dale and Chelsea | 12 | 48 | 5 | 24 |

The transfer comparison and the support comparison each returned 1 for both seats. The fitted wrists departed by as much as 250 mm from recorded goals. Retain the authored targets and withhold this alternative. No performer take was used.

## Jumping and flying knee

`9ded9edc72facc61ad9fdefbb7e0e0eeb2514c62` changed the visual knee arc and boot return. It preserved the command, score and recovery clocks. The measured Sonny block went from 108.4 to 9.2 mm of shin to guard separation. In 61 guarded paths sampled every quarter tick from five ticks before the event through two ticks after it, no earlier sample was closer than the event. The largest event gap was 16.8 mm. The highest observed knee and boot changes were 110.6 and 76.3 mm per quarter tick.

A [separate signed torso check](../../tests/helpers/torso-gap.js) followed 14 unguarded approaches in both directions. Negative values here measure overlap on the sampled rays, not total penetration depth.

| Revision | One tick before, mm | Scored tick, mm | One tick after, mm | Maximum knee step, mm |
|---|---:|---:|---:|---:|
| `65c1f76079939e9f2334d1511843343638722647` | −110.8 to 42.5 | −232.4 to −30.1 | −117.7 to 80.3 | 891.3 |
| `9ded9edc72facc61ad9fdefbb7e0e0eeb2514c62` | 20.6 to 90.4 | −51.1 to −0.7 | 47.5 to 75.5 | 110.6 |

The two neighboring ticks must stay clear and the scored sample must lie between −65 and 15 mm. Eleven of 14 baseline paths failed, compared with none after the change. Fitted rig, guard, knee and approach tests passed 74 of 74 including the moving-opponent sweep. Build, current boundary, art, archives and legacy checks passed. These measurements cannot establish visibility or subjective quality.

## Input identity and refusal

`7c9eaaf41926999d5fef93a927fee55a21e5f397` reconciled the controller and film identity corrections from `7f0e0d96d72efcaf59f132798f49b158a84f9fb3`. All 1,563 focused Node tests passed. `07d1bddca4813dfa3ff742d2c088f4b530324881` added the [pressure test](../../tools/renaissance/standing-pressure.mjs) and a room ingress regression. The focused set passed 212 checks with two opt-in browser tests skipped.

With seed 1, Holly Claw against Dale, a deliberately repeated raw Kick ID supplied straight to the simulation changed the later strike from Post Front Kick to Curb Low Kick. In the actual two-stage room receiver, replaying the first ID through new sequence numbers left both seats identical to the control before and after the second Kick. Local controls issue fresh IDs. No live duplicate-input failure was established, and historical command interpretation was preserved.

All 504 native authority trials reached queue-full on new IDs following a successful standing start. Spending, combat events, positions, queue contents and the next action agreed with controls omitting only the rejected press. In 502 cases the tactical read history reflected the attempted input. This does not establish long-term state equivalence or physical delivery speed.

`10683824c3c8e56c3e9dacc6b161d61f8472cbdb` added the [standing reader](STANDING-PLAY.md#detached-move-evidence). Its focused Node run passed 44 checks, skipping two opt-in browser tests. The reader requires exact state agreement across engines and the complete schedule. It cannot import rehearsal inputs, a prior revision, a modified job or measurements lacking original observation times. Status from a real checker run is separate.

## Full alternate standing schedule and the native knee check

At `9db0e4a080b3990adf89b3c342dff73582d3d3f2` the [isolated direction study](STANDING-PLAY.md) completed collection and independent verification on Node 26.15.1 and Chromium 159. Of 504 paired attempts, 500 met the browser checks, comprising 484 ordinary and 16 local Exhibition pairs. All 18 pointer attempts passed. Both seats were observed for 248 of 253 IDs. Combo was absent from both seats.

The two engines agreed on the entire state sequence in all 1,008 isolated branches. Comparing this arithmetic with ordinary Node execution changed 971 full state sequences, 349 decision sequences and three input and delivery sequences. The latter affected `collar_high_cross` in seat 0, `esquiva_hook` in seat 1 and `return_high_palm` in seat 0. These remain on hold. The fourth held card was `flying_knee_strike` in seat 1, with a 108.37 mm guarded gap. No isolated result counts as ordinary match evidence.

At `9ded9edc72facc61ad9fdefbb7e0e0eeb2514c62` the focused replay exercised both knees, both seats and hit and block under each arithmetic profile. All eight browser branches in each profile passed the observation checks and verification. Guarded gaps measured 3.57–9.58 mm. The formerly held seat measured 9.58 mm at tick 54. The eight ordinary state sequences still differed between engines. All eight isolated sequences agreed. These targeted checks do not requalify the larger schedule.

At `10683824c3c8e56c3e9dacc6b161d61f8472cbdb` the standing, stabilization and batch tests with `FRWF_STANDING_PLAY_BROWSER=1` passed 46/46 with no skips.

## Pre-existing overlap through the approach and release

At `b1101506d431c495fdfa24b3bdc5763122f3a49c` all 12 [support tests](../../tests/dockyard/support.test.mjs) passed including the [intermediate sweep](../../tests/dockyard/support-sweep.test.mjs). Original synthetic stereo calibration covered both seats. Reverse playback checked 281 and 282 ticks. Resuming the first compile reused both camera jobs and retained the take digest.

| Remaining overlapping samples | Earlier native | Revised native | Earlier intermediate | Revised intermediate |
| --- | ---: | ---: | ---: | ---: |
| Four ordered pairs, seat 0 | 39 | 18 | 159 | 98 |
| Four ordered pairs, seat 1 | 29 | 13 | 113 | 64 |
| Total | 68 | 31 | 272 | 162 |

The comparison uses `6f0b6f48dd37642d3862f82906d2a9a230cbbcd7` as the earlier source. The revised [search](SUPPORT-STUDY.md) kept all 14 loaded hand observations and 36 intermediate observations per pair clear. There were no new transition overlaps. The maximum wrist distance from the original goal ranged from 166 to 250 mm across the eight proposals. Both ordinary comparisons and both support comparisons returned 1 at the gate. The eight ordinary motion exports matched the corresponding exports under the support flag byte for byte. No proposal was applied to gameplay, stored as approved motion or used to train a policy.

## Two-person input delivery

`987ceb3ddf1f6679a381de4e225a525ab714a73d` incorporated the concurrent sightline change at `37b0f997558e1453b1b72338a69985b23ba4e7c7`. All 16 focused checks passed. The [context observer](CONTEXT-ROUTES.md) at `bfcb7664effa2cf3c3f00bb3525a0b8a8c89a906` held all four initial Dockyard Powerslam branches at the trusted input check. The internally queued command retained the press and timestamp while the device was present only on the capture record. `9aaad0e0a468be06b834ff2d949a1c6f229920db` joins the capture to the dispatched press. All four browser tests passed. No issue was hidden by dropping the device check.

At `eded84c35531b185967bd68f85638d14a51ebd9c` the independent Node planner scanned all 572 seat rows. It scheduled 476 attack and reply pairs over 238 IDs plus two deliberate misses. Of the 476 replies, 208 used Guard, 150 used lift counters, 108 used grip counters, six rolled, two escaped and two slipped. There were 80 arranged scenery rows and 14 comparison rows kept separate. The planner cannot establish that the browser received the commands or rendered each turn.

At the same source 38/38 targeted tests passed with both browser switches enabled. A separate six-ID pilot collected and verified all 24 branches in Node 24 and Chromium 159. Ten of 12 seat pairs met the observation checks. The four aerial branches were held. At tick 157 the Space key was trusted but the focused seat button correctly kept it for accessibility. No Jump entered the next packet. Seven of the 24 full state sequences matched across engines. A successful verification here means that the reader reproduced all the original observations and holds.

The temporary cameras, take checkpoints and fitted comparisons for `b1101506d431c495fdfa24b3bdc5763122f3a49c` were retired after comparing the exports. Only summary measurements and source remain in this record.

## Focus, reference arithmetic and controller polling

At `8410f0be24a6377370463c95d85d148280ffa156` six opt-in context tests passed. The 12-pair pilot from the previous section repeated the same six IDs in both seats with `--extended`. All 24 branches met the browser observation checks and independently verified. Space reached the corner Jump with the original timestamp and press ID. Seven of the 24 full state sequences agreed between Node and Chromium. Keep the other 17 on hold for cross-engine equality.

At `1acee375ca60ac27a285e0ce4c8777cf004ab25c` the [fixed Node comparison](STANDING-PLAY.md#compare-with-a-fixed-node-recording) used the ordinary 256-seed extended schedule in Node 24.24.0 on Apple Silicon and Chromium 159.0.8154.113. The first implementation dropped compensation from the polynomial. One of 16 checks failed at a last-bit fixture. After correcting it, 15 checks passed with one browser case skipped. A separate two-million-pair numeric experiment had no differences from the local reference. This does not establish binary equivalence for arbitrary inputs or other platforms.

| Calculation | Branches | Ticks | State disagreements | Decision disagreements | Changed original Node state sequences | Changed original browser decision sequences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | 1,008 | 173,186 | 971 | 350 | 0 | 0 |
| Fixed reference | 1,008 | 173,186 | 0 | 0 | 0 | 350 |

The report digest was `eaca67c8380b794a9087f46929befab58e6e166e21b162c8bdeee5044be58110`. Stepping and serialization took 12.86 s in Node and 10.03 s in Chromium for ordinary calculation, 13.02 and 9.92 s respectively for the reference. Other checks were running. These are workload observations with no performance claim. The comparison shows why the reference cannot be silently applied to saved browser matches.

`0a56838fb852a4c676da474ecc261c2547e8db36` incorporated `4173a814a4ac05dff35e646a325973588ffe94df`, which retains controller edges across incomplete button snapshots. The controls group passed 3,285/3,285. The separate controller and Renaissance selection passed 75 checks with five browser cases skipped.

## Paired reference forecast and upstream replay checks

`ec2a1658e4628c773500957d17f4413dc72256d2` regenerated 478 clean schedules, including the two intentional misses, at 60 Hz in Node. Both passes covered 954 branches and 211,653 ticks without an opening, command, state or decision difference against the original Node forecasts. The other 94 schedules were excluded (80 arranged and 14 comparison). This measures the private calculation in Node. The full trusted-input browser run is separate.

The first focused run exposed a movement packet shared with the source command. Independent copies fixed that test. All 34 focused checks passed with the six local browser cases enabled. `3a4ba03c261682b89f9a304ed61cd8f22e4cef7b` integrated `470f354be83168386556bfa68c3c95af9158c4f2`, including upstream chapter selection and private inventory changes. The selected 26 Node and 141 Python tests passed. These changes added no motion dataset or training run and conferred no release approval.

## Repeated input after a paired start

`f49ff18a71bb9acc8990adfe3fe3a8edda25289f` completed the [ordinary refusal study](CONTEXT-ROUTES.md#check-repeated-commands-against-an-omission-control) and an independent byte verification. Both commands returned 1 for the same eight holds. Of 572 scheduled seats, 478 had an ordinary start and 94 were excluded. The 470 observed trials comprised 374 busy, 94 queue-full and two unavailable refusals. The 8 held trials had genuine rejection receipts.

* In both seats, `clinching_knee`, `collar_slap` and `tie_headbutt` overflowed on the tenth repeated command. On tick 79 only, the issuer's `guardHeld` differed from the control. Grip translation in `src/continuations.js` sets Guard on the named action. Queue rejection strips the buffered action and preserves that translated button. The following move agreed after convergence. The difference remains open under the original rules.
* In both seats, `whip` started on tick 26. The repeated command reached a new instance before the busy rejection at tick 39. It cannot establish refusal on the original whip.

`68b1c2da4caf4f41fa69f529e5877714b706e721` incorporated GitHub main `375b83bfec1a33bb2c1e5d86d591ff1dbed7e19e`. Five upstream tests for the audience sightline check passed. No deployment, learning or motion data changes resulted from this study.

## Contact geometry and repeatable opening cases

At `05fa9d5876ed4b96cb11339f1ce1b711b7a87d93` eleven tests passed with three browser cases inactive. The first offline rack load incorrectly read a 585 mm patch gap while both wrists met their targets. The receiver's inverse bind matrix was stale after the final constraint. Updating both world matrices before the offline sample reproduced the transform step of WebGL submission. In both seats Dockyard Powerslam then measured 2 mm for the worse hand on tick 82, with the lowest sampled body patch 56 mm above the floor on tick 116. The browser observer uses the submitted mesh. A synthetic camera is only a regression aid.

In the program run on `987ceb3ddf1f6679a381de4e225a525ab714a73d` the held-Escape test stopped before the first Escape. Booking 1292722793 produced Dale's Spear on tick 27. The only Punch arrived on tick 39 and received a busy rejection. The page remained live through tick 940. At `ee3fceed1168e5f54537c43daa6d2700238391ae` a new regression reproduced the exact denial and recovery caption and started a fresh Meteor High Punch on tick 218. The focus checks now use booking 17, which admitted an opening Punch at each tick from 1 to 147. The original booking has its own keyboard check.

The same program run first read 41 HP and 62 Hype for the Gauntlet sprint. The saved corner with 43 HP and 30 Hype supplied 51 HP and 62 Hype exactly once in simulation. A new observer captures the first visible HUD before comparing either value. Nineteen Node checks passed and six affected browser checks were discovered. Browser reruns were pending at this point. No match logic changed.

## Detached grip correction and the interrupted learning case

`9e0e740b1af46dc4670f1913fcbfb7452d8cbb60` added ordinary paired evidence review. Twenty-six focused checks passed with two opt-in browser cases inactive. `7f5c4877902c9b00b77e9c7706421686902ab57b` added the [detached overflow comparison](CONTEXT-ROUTES.md#compare-rejected-grip-modifiers). Sixteen selected checks passed with three browser cases inactive. Node 24.24.0 ran and then regenerated the comparison using bundle `4533539937657a0730971aeaa01807ba56802d2d2f8714cef3fca1d91267660e`. Both commands exited 1. Two later-instance whip trials remained held.

All 954 ordinary branches kept their original commands, decisions and states for 211,653 ticks. Across 24,210 pressure ticks the six grip paths lost the stray Guard on tick 79. All other fields, press histories, control omissions and subsequent ticks matched there. The 470 previously observed trials were unchanged. No regression was recorded. This is a new-match experiment only. It does not repair old recordings or qualify an engine change.

The browser run at `987ceb3ddf1f6679a381de4e225a525ab714a73d` also caught an interrupted Punch in the live learning check. Seed 1736210956 reached a low kick on tick 30, a queued Punch on tick 33 and a grip on tick 35. The original keyboard observation ended with one cancellation and no animated Punch. The new Node regression checks the two decisions and prevents that edge from firing through tick 155. Both learning cards on seed 17 preserved the first instance through six additional steps at every start from tick 1 through 120. All 21 selected tests passed. Eight browser cases were scheduled for a separate check.

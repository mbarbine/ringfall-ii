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

## Program run, graphics ownership and mobile transitions

Node 24.24.0 and npm 11.21.3 ran `npm run qualify -- --revision 987ceb3ddf1f6679a381de4e225a525ab714a73d --scope program` from 01:27:38 to 02:45:02 UTC. The locally retained `qualification-Vwcj2Q` record has source digest `c3d1d17ecfb6179203c415a205f785397c9a3f928a4f87850011c55de3b49272`. Nine stages passed, including 3,285 control checks, 12,446 Node passes with three skips, timing, contact and rooms. The tenth stage failed with 232 of 237 browser cases passing. The command exited 1 before Fight Lab, Show and the final gate checker.

| Case on this revision | Initial failure | Later evidence on `e2078c4be216c790afc48a2347c6cbf46d23310b` |
| --- | --- | --- |
| Held Escape | Opening Spear blocked a first attack on seed 1292722793 | Four focus tests and a separate interruption trial passed |
| Gauntlet sprint | The first delayed read saw 41 HP | The first painted read captured 51 HP, 62 HYPE, 100 BAL and bout 2 of 4 |
| Chad learning card | A grip canceled a queued strike | Both learning cards passed. The cancellation remains covered at its original seed |
| Room replacement | The guest arena could not start | Both seats reached tick 248 and both reached 304 with the intentional initial creation failure. One connection per seat in both trials. No memory error logged in the two reruns |
| Touch opening | Three gestures reached the vacated grid | The keyboard passed. The phone lost gesture eight, a Punch, to a floor transition during 84 ms of native delivery |

That narrow rerun finished with 11 passes and one failure. A separate Chrome run with reference, paired and standing checks enabled passed 34 of 34. These later observations do not replace the initial failures. The guest admission cause on the earlier revision remains unproven.

A separate mobile probe of the unmodified game on seed 424 observed a tie-up on tick 908, a submission pad on tick 910 and the trusted pointer at the old Kick position on tick 911. Two runs delivered all 32, including one Punch on tick 777 two ticks before a throw landed. The third lost that standing slot during the submission. The submission itself showed one legal Break hold button. The unrelated standing button must stay hidden. The clock advanced in the original failed cases.

`469335cfcc6c9456388ad6df61161c132b5a951f` releases the full arena and WebGL context on a terminal page exit. It keeps a cached document's renderer and prevents late imports from rebuilding a released surface. The 51 lifecycle and renderer tests passed. Seven Chrome cases passed including a simulated cached transition, an actual reload with a released Cinema context, and both local-room recovery sequences. Real browser cache eligibility, device memory reclaimed and the actual cause of the first guest failure were not measured.

## First paired actions on the phone

The local presentation identifies the active manual command group and the reciprocal opponent. It advertises an escape only during the relevant struggle. In each native repeat the same 390 × 844 touch viewport uses Performance, no entrance, the original Quick Match seed 424 and a 250 ms pause after each requested press. Four groups of eight alternate Kick and Punch. Each individual target read and native gesture shares a five-second deadline. A complete run requires 32 trusted pairs in order, no cancelled or outside touch, the live clock decreasing through every group and no early match overlay. A missed button never earns credit on a replacement control.

| Source | Focused checks | Five additional starts |
| --- | --- | --- |
| `4bbafc890c4450d20bc58ffd30fd7f935f8f54a2` | 35 Node checks and six Chrome cases passed, including both clutch directions, a rear switch and keyboard and touch openings | Three completed. The CPU pinned the player after 17 and 25 taps in the other two. Both waited out the 18-second locator deadline. |
| `97f7a58f0c66c441f1eee458628e0161d0d07621` | 35 Node checks passed. Frame-by-frame polling now reports an early result directly. | Three completed with 277, 275 and 280 seconds left. One pinfall after 27 taps. One old Punch coordinate received a trusted pointer on the floor. |

The failed delivery on the second revision arrived 78.7 ms after its browser timestamp. The Guard warning appeared 82.2 ms before dispatch. Floor controls replaced the standing pair 2.3 ms before the handler ran. The movement and clock progressed. This is a missed control during a transition. The next implementation, `8a6106b1298bbe4c5ebfe4d5a2ab9f4f0ac74404`, paints the Guard warning on intermediate frames and calls out the first ten ticks of a genuine grip escape. It leaves contact, grapple duration, the paced release interval, legal controls and the failed records intact.

## Supplemental qualification on `987ceb3ddf1f6679a381de4e225a525ab714a73d`

The independent `stabilization-Zenb6v` run began at 03:01:12 UTC. Build, Fight Lab variety, reciprocal impact and replay passed. The combat review failed at the second fitted collection after 123.665 s. The 162 runs and 3,236 paired samples of the first collection matched. The archived ringside comparison expects playback digest `ef061ea44578448b6e83589f5d2598d9f89fd172aee3a9b9316969284ed1290e` from `884073e25a53d8befb68b9af8e20600486beaa93`. The current playback gave `1825b1ebc042d99132ff8b098c875d8ddbf75bdfb1a9ae2e38db6f7b2fdcbc8f`. Both historical recordings and the comparison pin are retained.

Cinema combat ran two cards for 602.731 seconds of active time and 36,000 authority ticks. Frame rates averaged 52.75 and 53.59 FPS. Worst rolling p95 frame times were 91.8 and 63.4 ms. The maximum of all clock and heartbeat intervals reached 341.8 and 359.7 ms. The combined five-second stop did not fire. The constituent maxima were not stored at this revision. This result establishes continued play in this run and does not establish a sustained 60 FPS.


The Sprint rematch soak reached 1,800,243.98 ms active time, 105,424 ticks and 128 rematches over 129 cards. The frame rate weighted by active time was 46.52 FPS with a card median of 44.65. The largest combined interval was 494.2 ms. The worst rolling p95 frame time reached 132.3 ms. Six of seven supplemental stages passed. The local import and desk remained on hold with 14 of 16 required commands passing, no accepted engineering batch out of 11, no packaged case out of 539 and no accepted Renaissance gate out of 14.

## Editing, grip feedback and frame timing

The first camera editor at `e3bc5cdf624cc7dbe273255021f8aadac201fe6a` supports 12 cuts and 16 undo steps. `45dfbd7ac6f7b9faf1accfb20a1d5714ef117dde` added a local silent VP8 WebM export of every tick in the selected range, up to 481 frames and 64 MiB. On `b32416e6786ad98275c218016040aa784e8d52cf` including upstream `a5b53eebb3b6429fe627747bb54e13f123cb259b` eight of nine Chrome checks passed. The cancel test checked an HTML fieldset with a matcher intended for interactive descendants. `c064b2e98a43fe03576412abbaaf04159b6c54b6` checked its disabled attribute, effective controls and available cancellation. All nine passed in installed Chrome 159 on the M2 Pro with native WebGPU and per-frame export both required. Independent ffprobe and FFmpeg checks observed a single silent stream per file.

| Capture | Size | Decoded frames | Keyframe indices |
| --- | --- | --- | --- |
| WebGL frame export | 1552 × 873 | 145 of 145 | 0, 48, 60, 96, 120 |
| WebGPU frame export | 1600 × 900 | 21 of 21 | 0, 12 |
| WebGL real-time H.264 | 1552 × 872 | 131 in 4.811 seconds | Real-time recording can drop frames |

The targeted Node run on `b32416e6786ad98275c218016040aa784e8d52cf` passed 668 of 670. A new escape signal came a tick early in two cases. The corrected code in `084f328e02f3637d6e60bd9dc47e3d223866c514` respects the intervals of three ticks normally and six when paced on both indicators. All 670 focused checks, the build and 17 separate synthetic and fitted support tests passed. The support studies include `da570e558cd0489ef6058f44d8561cb8f394e11c` and `68fec089439867590695d97f31662dba1e32f382`. No lift has been promoted.

The first control run on that correction passed 12 of 13. One Kick arrived at a vacated pad position after 62.3 ms, with the floor transition 2.9 ms before the pointer. The bout ended in a pinfall after 29 inputs at 4:29. The next five starts completed all 160 trusted taps at 275, 276, 277, 276 and 284 seconds remaining. Pointer event to handler time reached 233.7 ms. The separate full rerun passed all 13 tests and delivered 32 of 32 with 284 seconds left. This remains a timing risk. The paired pressure comparison and its independent verification both exited 1. Of 478 trials, 470 met the control checks, six changed the selected action and two reached a later instance.

The seven-shot local film on the same revision shows a Foundry Spinebuster followed by a Flying Head Plunge. The two hits occurred at ticks 75 and 196. The WebGPU Cinematic export of ticks 0 to 285 at half speed decoded 286 of 286 frames at 1920 × 1080. The independent MP4 copy also decoded 286 frames. Maximum timestamp errors were 0.334 ms and 0.001 ms after rounding up. Both have no sound. File hashes are `fee0add766f9b225e88cd33376b25d40fc8186edcec62bed54b1e4a7dcb0e2d7` and `16e02c64bc4d185dbd7c3662066c82042c374785d6f834777e35f597817bad07`. Visual inspection included the grasp, rise, release, landing, launch, contact and recovery. This is local gameplay footage with original assets.

The opt-in CPU wall timer in `1751d1f0cbe8ebc461dbd1dc64c4599ddd7df831` separates nine rendering stages and eight independent clock and heartbeat peaks. Each run below used a separate opening and passed its 30-second continuity check on `084f328e02f3637d6e60bd9dc47e3d223866c514`. These do not measure the cost of instrumentation against a fixed match.

| Quality | Seed | Ticks | FPS | Worst rolling p95, ms | Longest observed interval, ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Cinema | 42684 | 1,820 | 57.5 | 38.8 | 119.8 |
| Cinema with timing | 1982535003 | 1,814 | 53.7 | 40.1 | 353.0 |
| Performance with timing | 805880769 | 1,825 | 58.0 | 82.8 | 133.9 |

At tick 475 in the timed Cinema run the 317.1 ms frame interval included 314.4 ms of pose work during Underhook Arch, 1.4 ms of submission and 0.5 ms outside the draw. Performance peaked at 129.4 ms in pose work. Neither interval measures GPU execution.

## Return to guard

The diagnostic at `ae00d7994a2aaf0ac2c0de999b7ea90e63a2b524` exits 1 on any difference from the original engine. I ran the old probe collector on clean checkouts of `884073e25a53d8befb68b9af8e20600486beaa93`, `13c443b0e94c69a1cea5d1104064f826538aa45a` and `83f0d6493f96974b17008e87bd5e8857566dd53c`. The first two reproduced both frozen collections. The raised guard in the third reproduced the newer drift on `b32416e6786ad98275c218016040aa784e8d52cf`, with the same two-line report SHA-256 `42fed0c5bce2a5ba57fee951cf4d31152b3c659e177d984f16cdfc4f1f12b90f`. It changed 152 rows, 1,974 samples and 12,230 components only at hands and forearms. The largest joint change was in the steps leap at tick 18.

In the overhead road-case recovery the elbow moved 268.5 mm while the wrist travelled 5.8 mm. The first intervention spread the elbow turn across the entire near guard. It added six crossings of 180 mm during stun. I rejected that version. `26dc438e4ff93cbff80a3e82c6c22400ab5ef7a5` limits the change to the ongoing transition, uses the current elbow and hand ray and tries six smaller rib clearance angles before the ordinary alternatives. Thirteen guard tests passed, covering both seats, seek repetition and the two original regressions.

I measured all 158 input paths through at least twelve ticks after resolution and the attacker's return to ready. Each of the 48,304 arm intervals includes shoulder, elbow, wrist, palm and rib clearance measurements. The original match state series, including the command and damage outcomes, hashed identically on every path. Segment lengths and flexion remained within limits. Among 12,684 ready-to-ready intervals the three elbow peaks were 571.9, 268.5 and 139.4 mm with 49, 18 and zero crossings of 180 mm. The latest wrist and palm peaks were 173.8 and 176.4 mm. The corresponding rib clearance proxy had a minimum of 6.7 mm. Across all phases elbow crossings fell from 753 to 711 relative to the raised guard. None were added. The existing 817 sampled rib-proxy penetrations outside ready remain open. The final source reproduced the complete measured prototype at SHA-256 `f06155d2d6242989e3f76943b982a10139fdcfdb66ab83e95a4d0869ae6b9c66`.

Two clean worktrees at `26dc438e4ff93cbff80a3e82c6c22400ab5ef7a5` ran the earlier collector and the current diagnostic separately. Both exited 1 relative to the historical playback. Both two-line JSON outputs hashed to `b5938b0c08a7eb48ca03ead034bc39dec2038be94f814aba8cec45738638e3b6`. The 162 fitted rows still matched the old engine exactly. The full ringside playback SHA-256 became `729b783c86c8cf7336ce79f987637b2fe83683c06dd5099f0789ddac59ec2608`. Against the old engine, changes in 158 rows cover 2,114 samples and 13,422 components. Against the raised guard, 128 rows differ in 360 samples and 1,998 components. All 727 changed joint samples are forearms at or after contact. The recovered hand positions, all other joints and all pre-contact positions match the raised guard at `f848cfeaf0c61cd5f41ae58fad0e4fd71dcc86c66a04e684dcb7e84eccde27b2`. The complete recovery-only change ledger, serialized with `JSON.stringify` on the nonempty results of `locateChange`, hashed to `d90b36d23aa72ba5787d1226923ba35c24291944bf69c88fff75480af52e8436`.

The [comparison procedure](../research/combat-atlas/README.md#checking-the-return-to-guard) retains all historical bytes and checks the full new playback and exact coordinate report separately. A changed tick, actor, command, coordinate or reference must still fail. Matching these pins alone does not qualify the motion for release.

## Guard references, controls and concurrent changes

`3379054ee5e824792d305ba92d268b955a159f18` checks both the archived playback and the entire measured new playback. It separately requires the exact recovery-only coordinate record from the independent engine. A test originally assumed every recorded interval sampled a contact tick. The first run passed 115 of 116 assertions. `cedf3fae85ec6fff1d4d6f6a0476c58d8356768b` checked the actual before, at and after boundaries instead. No old recording, historical SVG, reference or qualification threshold was replaced.

On the latter revision, the confined run completed 116 of 116 assertions and both fitted collections, then the operating system refused browser launch. The full local `npm run test:combat-review` rerun with Chrome 159.0.8154.113 exited 0 at 1366 and 390 pixels. It verified the 67 SVG sheets and 26,720 scenario panels. The first collection covered 162 runs, 57 IDs and 3,236 samples. The second covered 158 runs, 79 IDs and 3,090 samples. All 158 ringside keyboard trials matched the event tick and recovery. Six reconnect cases stayed inactive through release. All 50 touch, keyboard and virtual controller fixtures passed. Sixty focused guard checks and the contact, timing and build commands also passed. The earlier failed supplement at `987ceb3` remains a failure on that source.

`f91a9bac60a7af6783e375cd33a85c5a1f609953` integrated `c863d453356d2cce6190ec10600dada06e0caf8a`, which rejects conflicting film-frame and replay-tick launch selectors. All 523 selected checks and the build passed. The guard work and integration supplied no new training labels, release approval or production evidence.

## Browser lifetime, contact view and local controls

`2360368911609b5c331d660b280ca5a40b526d09` retires a finished page's render resources before closing its context, starts a fresh browser after at most 24 finished surfaces, and checks the replacement engine version. This applies to the keyboard study. A game in progress is never recycled. The focused Node suite passed 60 checks with six browser cases inactive. Keep the interrupted session which motivated the change in the record.

`34a6235c26a6eade95dd1d9431f884784f34200e` added the paused hand inspector to Motion Lab. The view measures the game rigs at a source tick and at its three intermediate quarters. The original event and target times stay on the source tick. The build, 131 Node checks and synthetic browser round trip passed. A 320-pixel inspection exposed 389 pixels of content width and overlapping labels. `64ed9c2a5b275cf47f8a40e3cf52b0cad2447ca7` corrected the layout. Repeat browser runs passed there and on the next integration. On `6bd3840a9fb7f199379736315e820f695dfa900b` the scripted transfer at 60¾ showed both wrists and palms inside. The opposite holder at 62¼ had the same fault. The instrument panel had zero overflowing labels at 320, 390, 621, 700 and 1,440 CSS pixels and in the 1,344-pixel reverse view. This is Chrome emulation. The warning remains visible. There is no contact approval.

`7fd35635edcc3a4cdde850e07716959c3d207394` incorporated controller and refinement changes from `8326e3070d8a69ee427c172a6a4964dd48a34b83`. The focused group passed 168 tests. Python passed 149 after a sandbox refusal to open local sockets. The larger controls run passed 3,277 of 3,285. A timer fixture extracted a reference to `pageRetired` without its declaration. `5b9bce5767419c5a177fb1b91dc37fbaa39ed8ef` fixes the final-unload path and its fixture. It stops the eight-millisecond input timer and ignores a late callback on permanent exit. A persisted page keeps one timer. The 79 focused checks, all 3,287 controls, six Chrome graphics and motion cases, build and both local room integrations passed. These include five input cases, stale rematch rejection and four-seat resume.

## Synthetic lift approaches

The Dockyard suite passed 72 checks in 654.827 seconds at `8a5034286ac70ee4f8a657e8a5ad8b090f992f2d`. Two private `motion:compile -- --demo --stereo` jobs produced 7,798 and 7,854 observations at mean confidence 0.97216 and 0.97285. The synthetic take digests were `0a4ed8b96d15906622e2953326d74d6c8083275996f9acf967f69f0b4899129c` and `8b9f35d0f3abe3b286b90af4c7aff5b292a7ca9c928a13a7b4f5d66e379b0727`. No performer file was used.

Compare `motion:compare -- --gate` and the [early approach](SUPPORT-STUDY.md) with `--support --early-entry` for each seat. All four jobs exited 1 on review holds. All eight pairs completed and each transfer matched its ordinary counterpart byte for byte. The offline arm study took 910 and 964 seconds on two simultaneous local jobs. It compares the identical thirteen free poses and 42 interior samples per hand. Each count is an occupied sample and can span several successive instants.

| Pair in booking order | Attacking slot | Whole frames before → trial | Interior samples before → trial | Largest goal change |
| --- | ---: | ---: | ---: | ---: |
| Chad, Dale | 0 | 14 → 5 | 48 → 19 | 207.5 mm |
| Chelsea, Wrecking Ball | 0 | 15 → 8 | 50 → 34 | 192.9 mm |
| Wrecking Ball, Chad | 0 | 13 → 4 | 49 → 20 | 219.1 mm |
| Dale, Chelsea | 0 | 10 → 4 | 38 → 21 | 172.3 mm |
| Chad, Dale | 1 | 11 → 1 | 35 → 11 | 237.4 mm |
| Chelsea, Wrecking Ball | 1 | 8 → 2 | 27 → 13 | 235.4 mm |
| Wrecking Ball, Chad | 1 | 15 → 13 | 51 → 46 | 249.7 mm |
| Dale, Chelsea | 1 | 14 → 10 | 49 → 39 | 166.0 mm |

Fifteen of sixteen entry paths improved. One remained unchanged. Across all entries, occupied whole samples went from 100 to 47 and interior samples from 347 to 203. Including exits there were still 210 occupied interior transition samples. The proposed load measured 112 native and 288 intermediate observations with no loaded failure and no added swept overlap. These alternatives required different targets, up to 249.7 mm from the original. They fail the original requirements. Hand jerk, wrist fit and some carry contacts remain open. No move was shortened, no transfer promoted and no training data added.

The comparison report digests in slot order are `4d9b81b06df58b806c12f5b3222496195de6fef852a9e923a2e4eea3f8170c0f` and `25b7576282ea57ac86d568c0294d48fe5ba639555048579250b2377ce1c79abf` for ordinary, `cbf50566a5c666e64cadd071a8c23767118873f1464e0eaabcacfcd235ce942f` and `b98c2946ce3a0f5616a21c66a406bee89f41156628dca3a63b4dd0eaddbcc263` for early. The retention tool verified and retired the six sealed temporary job inventories. No raw footage, private outputs or credentials were added here.

## Refusals during the Irish whip

On `6bd3840a9fb7f199379736315e820f695dfa900b` the private `paired-queue-v2` comparison and its independent `--whip --verify` both exited 0. In addition to the earlier guard correction the candidate consumes an unavailable repeated Run and Grab during the eleven early outgoing stun ticks before target selection. The ordinary legal return stays intact. A later legal press can still miss. Across 954 ordinary branches all 211,653 ticks matched. Among 478 included pressure rows, 470 remained unchanged, six improved their guard queue and two now rejected immediately. The comparison visited 24,210 original and 24,124 trial pressure ticks. It excluded 94 cases and found no regression in the measured set. An independent set of 76 variants ran 4,180 ticks per side of the comparison and prevented 176 cancellations. The focused tests passed 58 with two optional browser cases skipped. The experiment is incompatible with current recordings, disabled in the game and excluded from release. The native cases remain open.

`8cad60674dc8204f8dd0ce0364bc71c0b567548e` incorporated `7db7a4fb4a2a299ff4cdd74d074b4f8caef2ffaa` for inactive-controller baselines and reuse of presentation distances. All 137 focused checks, 3,287 controls and six browser graphics and controller cases passed.

## Room delivery and wire cost

The [delayed browser exercise](ROOM-CLOCK.md) at `bfa9734f5f900c0bacc217740dbe3327b4d26a91` failed both seat orders. The first guest jab had 26 and 27 submitted frames respectively, returned to ready, and lacked its outcome. Neither clock rewound. A discarded one-interval delta lost its only copy of the event.

`e9781237ebb58a8b000c731ba3a3a7555a5cea2c` sent the two preceding intervals of changes as well as the current one on request. It passed 374 Node checks, both original browser cases and six repeats. On the two active CPU bookings that raised message bytes by 18.0% and 15.0%. `0f57c043b3fbfe01075bcec20fa8c324353a771b` packs projected rows, poses and receipts for consenting current clients. It retains the original sender for older peers. The [wire comparison](../../tools/renaissance/room-window.mjs) exercised two and four seats for 1,800 ticks each, seed 424. Each of the two alternative decoders compared all fields against uninterrupted original views at 24,246 seat and base combinations. All matched.

| Seats and input | Original bytes per seat per second | Three intervals | With packing | Peak original → packed message bytes |
| --- | ---: | ---: | ---: | ---: |
| 2 idle | 14,596 | 14,652 | 7,107 | 1,804 → 1,304 |
| 2 CPU | 37,265 | 43,960 | 34,861 | 6,806 → 6,104 |
| 2 with 47 presses | 37,281 | 42,542 | 34,057 | 5,520 → 4,517 |
| 4 idle | 27,942 | 27,998 | 12,743 | 2,689 → 1,677 |
| 4 CPU | 65,125 | 74,867 | 57,606 | 7,888 → 6,835 |
| 4 with 135 presses | 73,852 | 85,830 | 67,905 | 9,355 → 7,887 |

Counts exclude transport overhead. All 380 focused checks, 3,287 controls and 14 Chrome runs passed with packing. Four delayed runs exercised 24 attacks. The eight page traces counted 68 skipped and 82 duplicated callbacks and 135 late arrivals. No clock rewind or acceptance mismatch was recorded. The longest measured delayed callback was about 418 ms. These are real local rooms with scheduled callbacks. There is no guarantee beyond two consecutive lost samples or the existing history caps. The edge dry-run bundle was 5,734.64 KiB and 1,293.54 KiB compressed. Both local room integration commands passed, including five ingress cases. No infrastructure change or upload occurred.

`c804435f2740a35bc22bbaed1010291ec4acf286` integrated `374408e3300a58439c0c79cdd24e47b2996d7426` and passed 408 launch and film checks plus the 380 room checks and build. No physical device or wide-area result follows from these passes. Deployment remains blocked. The next requirement is a same-source program run and independent hard-case review.

## Standing controls and browser lifetime

The original standing job at `987ceb3ddf1f6679a381de4e225a525ab714a73d` finished in eight serial groups on Node 24.24.0 with desktop Chromium, Performance, 256 discovery seeds. Group four lost its WebGL context after 25 complete receipts. The resumed process preserved those receipts. The independent summary and verification exited 0. The verifier found four observed desk controls and 504 paired attempts. Of those, 310 matched the expected unguarded and guarded results and 116 moves did so on both sides. The trace contained 18 pointer attempts, five with both outcomes. Across 1,008 branches there were 971 full-state differences against Node. All 350 held branches differed on decision timing. Some also had incorrect starts (322), recovery submissions (3) or image counts (2). The other 621 full-state differences occurred despite matching visible results. Alternate arithmetic is excluded from native receipts.

The independent standing manifest digest was `c33d45b7901dba24abf81cc59279e0f6e47a666db7a9a11a633d7e0c4492bab9`. All 252 attempted moves remained on hold for full-state parity, and one move lacked both attempts. After attaching this evidence the original stabilization review and consolidated report returned hold, 14 of 16 stages, 0 of 539 complete move records, 0 of 11 batches accepted and 0 of 14 Renaissance gates qualified. This counts only same-source verified receipts.

On `c804435f2740a35bc22bbaed1010291ec4acf286` the opt-in input suite passed 73 of 75. Deliberate mismatches were incorrectly counted as started observations, poisoning two sessions. `2892de11f6db67059d8c67dee4c6b74f01ff8544` checks authority compatibility before launch. Failures during a real observation still end the session. With all three browser switches enabled, 76 of 76 checks passed. The separate eight-card discovery-free shard collected and re-read every selected record.

## Timed transitions and simultaneous attacks

The program attempt on `ad0e87a68487ffb3c3acac5473b761072d40fec1` exposed two missing timing objects in the navigation fixture. Running `tests/combat-learning-host.test.js` separately reproduced both. `8d298b0dc94e3e99b1cb3f9becacc2dc567fe77a` exercises a real reset counter on accepted and refused navigation, with the optional recorder absent on entry to a room. All nine host and 31 combined learning and timing checks passed.

`41fbe27be458b8bc5744c47aee74c8f87ef03319` reproduced two local v4 failures with simultaneous keyboard and virtual standard controller input. On the first pair both jabs started at 134, missed at 149 and finished at 159. After exchanging devices both started at 120, missed at 135 and finished at 145. Both records contained the authoritative outcome. Only the second seat's result was visible.

`fc42ff85e34b0c53b950e5fe910e6d2b883579bf` selects the viewer's own miss within one packet interval, retaining authority, event order, audio and impact precedence. All 28 exchange and presentation checks, 383 room checks, 3,287 controls, eight repeated mixed-input cases and the full nine-case local multiplayer browser file passed. The 24 overlapping pairs in the repeats started on the same tick 20 times and two ticks apart four times. All 48 attacks appeared in at least 21 submitted frames and had visible outcomes. No physical gamepad or remote-network claim.

The additional run for the native 256-seed comparison on `2892de11f6db67059d8c67dee4c6b74f01ff8544` used group 4 of 32, with sixteen cards and 31 actual page observations. It crossed the retirement boundary and read every receipt back. Twelve outcomes were observed and four held. Twenty-nine of the thirty harness branches still had state discrepancies.

`8fa948d8d96921b04735b2a287adac371056f266` incorporated `16fea986b30fb7384b53e4529aecfa4d75760691`, including the cue clock checks. All 387 selected assertions, the edge dry run and both local Worker integrations passed. The dry-run size was 5,734.64 KiB, 1,293.54 KiB compressed. No rollout was attempted.

## Time spent inspecting a lift

The timed section was `studySupport` with early entry, a scripted walk-in, Chad in seat zero against Dale, no external guide, 281 original frames and Node 24.24.0. The CPU profiler sampled every 2.5 ms. Times include capture and independent contact validation. Concurrent jobs were active. These are single local observations, with no performance claim for game rendering or other devices.

| Kernel | Source | Elapsed |
| --- | --- | ---: |
| Original | `8a5034286ac70ee4f8a657e8a5ad8b090f992f2d` | 187.307 s |
| Reusable edge probe | Tree later committed at `4ad6cf04a9d06388c647a005bbfeb2798158002a` | 117.994 s |
| Probe plus disjoint rejection | Search code later committed at `ea74fb15d0494b607ed5109e4badbb6d8ec5262a` | 72.244 s |

The original finite segment calculation occupied about 60% of samples including its callees. The first edit reuses work vectors and copies the winning pair before the next probe. A deterministic comparison with the original checked distance, method and both witnesses on 25,000 finite pairs including degenerate and coplanar cases. The 59 selected tests passed. For 100,000 queries per round the seven-round median on that microbenchmark was 89 ms originally and 53 ms with reuse.

The second edit checks only crossings while exploring an unloaded arm path. It still uses full distances for the final audit. Eighteen geometry checks passed. A separate comparison using both arms every quarter tick from 23 through 84¾, Chad against Dale from slot zero and Chad against Wrecking Ball from slot one, found agreement for all 992 hand and forearm pairs. On those queries the flags took 2.039 s and the complete measurements 12.570 s, excluding the common tree construction. Four-hand contact, clothing, pressure and nonsampled crossings remain separate concerns.

All three full studies produced the same serialized audit digest `055cb9f321a7c75b42600647992d1cbe41bc56d932ec4ffe5180174838a3fc65` and selected local pose digest `31dafcebeff7d690a908530dadaf8d0b9aeab99be022360a19e63deed8caba33`. There were still five occupied native transitions and nineteen occupied intermediate samples. The previous grip already crossed at the last tie-up tick, 47 and 48 in the two inspection cases. A longer free interval cannot change these fixed endpoints.

The completed Dockyard rerun at `ea74fb15d0494b607ed5109e4badbb6d8ec5262a` passed 75 JavaScript and 22 Python tests. The revision at `a74acb7b33fe6678ce07fbdf49d7f4ef40db6511` includes the original reference expiry checks from `14f84da8605b30865b5147602e7872864faf90e7`. The sandbox denied the Unix socket fixture in one test. The permitted rerun passed all 156 refinement video tests.

## Both sides of one grip

At `1dee29bd92f2cfe48544acbe7dc22c77ac26b5cc` the hand inspection panel can switch the measured wrestler without changing the initiator. Both interval tests passed. The installed Chromium synthetic film, 3D reconstruction, review, practice and original counter exercise passed, including switching at tick 65½. The preceding video sample remained at 65.00. The second switch reproduced the starting measurements. Separate paused checks held 60¾ and 62¼ across both initiating seats, changed the measured wrestler and fit tracks, stepped the endpoints and resumed playback. At widths 1,440, 700, 621, 390 and 320 no child exceeded the panel or viewport. This is diagnostic tooling. Neither a clear sample nor a render certifies that the intended grip is loaded.

The earlier full run at `ad0e87a68487ffb3c3acac5473b761072d40fec1` found a second host fixture without the optional draw observer. Three isolated cases failed in the original room harness. At `42954c72600f53bafbf88168ec9a9edd9435ebe5` both seats suspend a real partially measured draw, then start a clean sample. The background network case exercises the null observer. The 19 focused tests passed and the larger Renaissance suite passed 395 with six opt-in browser cases skipped. This repairs the isolated host fixture only.

## Four hands on one exchange

The complete program at `ad0e87a68487ffb3c3acac5473b761072d40fec1` stopped in its main Node stage after 12,603 passes, five failures and six skips in 3,010.216 seconds. Two learning and three room fixture failures came from missing draw observers. The focused repairs above still need the complete run on the new revision.

At `dbcbc9d2ed7d39b2fe9777a5c6091080dbfc95e1` three tie tests passed. Two original stereo recordings for the two initiating seats were reconstructed offline with `motion:compile -- --demo --stereo` and compared with and without `--tie`. Both gated comparisons exited 1. All eight rows kept the same source, authority and motion packet bytes as their separate controls. The two Chad and Dale trials found consistent loaded samples on both sides. Chelsea with Wrecking Ball, Wrecking Ball with Chad, and Dale with Chelsea each lacked a complete solution both ways.

| Initiator | Ticks reloaded backwards | Clear whole hands | Clear between ticks | Peak original goal error |
| --- | ---: | ---: | ---: | ---: |
| Chad | 281 | 56/56 | 156/156 | 88.19 mm |
| Dale | 282 | 56/56 | 156/156 | 107.53 mm |

All original 212 samples per role had a hand or forearm crossing. Both counts cover four hands from 34 to 47 inclusive. Entry and release were outside this comparison. A near surface does not establish fingertip purchase or load. Both transfer and study remained held. The two camera directories and four analysis directories were retired by exact inventory after comparing the bytes. No raw take was committed.

## Approaching the post

At `631754ba0f7c669af81a06e3b1f3d761c11832cb` all three tie tests passed. With the two newly generated stereo takes and `--tie --tie-entry --gate` the comparison still exited 1 per seat. Five loaded intervals passed the sampled checks. Only three also found an unobstructed approach. The peak step here is actual wrist travel measured across consecutive native samples. It includes the original source movement and the joins. Each approach evaluated 48 free hand positions and 144 intervening positions.

| Initiator → receiver | Original blocked | Study blocked | Peak step before → after |
| --- | ---: | ---: | ---: |
| Chad → Dale | 116 | 0 | 232.06 → 176.98 mm |
| Dale → Chad | 112 | 0 | 204.42 → 156.33 mm |
| Dale → Chelsea | 112 | 0 | 196.51 → 154.22 mm |
| Wrecking Ball → Chad | 120 | held | hand at 28.75 on second route |
| Wrecking Ball → Chelsea | 104 | held | hand at 25.5 on second route |

Chelsea initiating against Wrecking Ball or Dale and Chad initiating against Wrecking Ball still missed a complete loaded solution. Eight original motion packets matched their separate controls byte for byte with the same authority. Both camera jobs and all four analysis jobs were retired by exact inventory. The two clearance checks do not qualify a new hand target.

A separate fitted rig comparison with no camera guide covered Chad and Dale in both roles. Peak steps changed from 232.06 to 176.72 mm and 204.42 to 155.87 mm. A silent local film juxtaposed the same instants from two angles and both roles at one eighth speed. All 404 frames decoded at 1920 × 1080, 30 fps. SHA-256 `de2f8df492b2aa9c8dc585a45d9e18a4a45aa56a4fefe0f2c9c8d46e0ca0b454`. The higher reverse view clarified where the original arms crossed. The new collar hand still reads close to the hair and temple. Load, grip and release remain open.

At `32c0c646f872829717885a61d51cc2518aa2d159` 448 film and PWA checks passed after integrating the upstream change that rejects unavailable scene links.

## Wider and closer approaches

At `e65407ab418de3298cfb9830b0916bae98ca87f8` all five fitted tie tests passed. The two extra shared arcs for the second post raised combined approach and loaded clearance from three to five of eight on new synthetic stereo video. Wrecking Ball's approach against Chad went from 120 of 192 blocked samples to zero. Peak wrist motion per tick fell from 157.64 to 150.92 mm. Against Chelsea, 104 of 192 became zero, with peak step 218.43 to 169.23 mm. The earlier three passes retained their measured peak steps. Across all eight rows the sources, authority and packet bytes matched the separate controls. Both `--gate` comparisons exited 1 and the six temporary jobs were retired by exact inventory. Chelsea initiating twice and Chad initiating against Wrecking Ball still needed a loaded solution.

At `2384b58fdc7aceccacf28ab35ae934fd660096a7` the upstream replay feedback and impact clock changes from `397c384c8bb1c4b2430225ebc2df84b4469c7f73` were reconciled with the scheduled Fight Lab card. All 383 focused Node checks and three Chromium cases passed. The browser checks covered the match result and rematch with compact viewports, replay feedback from a phone and a natural command tape with a paused Motion Lab seek. No production feedback was submitted.

## Complete standing Chromium study

`8fa948d8d96921b04735b2a287adac371056f266` completed the [extended standing run](STANDING-PLAY.md) with `--scope extended --seeds 256 --arithmetic arm-reference-v1` and a separate `--verify`. The first process lost WebGL in the blocked branch of `estrela_roundhouse-1` at tick 1 after 255 observed branches. A retry lost it at tick 53. A targeted `--pick estrela_roundhouse-1` then passed and the remaining cases resumed using the same revision and retained receipts.

All 504 cases (488 singles and 16 exhibition, including 18 pointer cases) produced hit and block observations. All 1,008 full browser state comparisons matched. Node reference checks also found no input, packet, decision or state differences. This covers 252 out of 253 actions in both seats. The separate lead-cross book covers the sequence for `combo`. This is the local arithmetic study. It does not certify default gameplay, cold browser reliability or the production client.

## Front grip and first throw

With `FRWF_SLEEVE_ROSTER=1 node --test tests/renaissance-sleeve-rotation.test.js`, both checks passed at `aac05fd33620e3ae64d6c6127c7d363cb5ea08c8`, including the lighter path. The focused batch passed 199 checks. The reference used the same observation code against `2384b58fdc7aceccacf28ab35ae934fd660096a7` with the candidate assertions disabled. At 60 Hz across all 506 ordered roster exchanges, the sleeve follows the fitted bind orientation as the forearm turns.

| Measurement | Previous | Fitted |
| --- | ---: | ---: |
| Entry joint steps over one radian in 4,554 samples | 141 | 102 |
| Loaded joint steps over one radian in 6,578 samples | 105 | 0 |
| Peak loaded joint rotation | 3.139610 rad | 0.107294 rad |
| Peak loaded world hand rotation | 3.072963 rad | 0.096124 rad |
| Peak loaded wrist travel | 22.434 mm | 22.428 mm |
| Peak loaded target error | 0.135 mm | 0.117 mm |
| First throw peak hand rotation in 506 samples | 0.505803 rad | 0.515894 rad |

First throw wrist travel stayed zero. The first throw hand rotation grew slightly. Entry can still move a wrist 242.199 mm in one tick. The local silent comparison at one eighth speed used the same synthetic authority and fitted bind on both sides of the change, ticks 29–53, from both shoulders. The 194 decoded 1920 × 1080 frames of `Sleeve.mp4` (SHA-256 `1c494527884e6ff02d723e638338ed694fca15602d48a3480edc8d9485de4668`) show the mid-grip wrist turn settling and a separate gap at the edge of the elbow pad.

## Four-arm synthetic fit

At `103428faf7d36b8768468b09ad2e57e82f9aad03` all 13 focused tie and surface checks passed. Both stereo runs of `motion:compare` with `--tie --tie-entry --gate` used fresh calibration imagery and four body pairs in both roles. All eight held study rows cleared their sampled entry and loaded geometry. The one-sided reference had 898 blocked hand samples out of 1,536 on entry and 1,696 out of 1,696 in the loaded phase. The coupled candidate had zero in both phases, including the quarter intervals. All eight transfer packets matched control bytes, with 2,250 reverse ticks in the checks.

Minimum observed separation was 1.085 mm and peak patch gap was 3.216 mm rounded up. Loaded peaks were 2.69905 rad elbow flexion, 0.53898 rad local turn and 123.49 mm wrist travel. Entry still reached 177.29 mm. Divergence from the original target reached 133.67 mm. The search can find a different purchase, so these measurements alone cannot establish load direction, force, grip identity or safe transfer through the carry and release. Qualification and promotion remain held.

## Care of the wrist and elbow

`7f5947e788ca6b4c4d96bfc3bc53e47f8f0f7519` passed `FRWF_BAND_ROSTER=1 node --test tests/renaissance-arm-bands.test.js` (4 checks). Every stock body retained 3,744 vertices on the same gear draw. The workshop example and both tour builds had 3,464, with two elbow pads and no extra wrist tape. Each stock wrist band contributes 400 samples and the throwing elbow contributes a separate 520. The combined floor uses all of them regardless of which joint has the most weight.

The local repeated fit comparison alternated order after warm-up, ten repetitions on each of 23 stock builds with the previous `103428faf7d36b8768468b09ad2e57e82f9aad03` builder. Median and 95th percentile elapsed times were 1.445 and 3.143 ms before, 3.689 and 7.828 ms after. Median paired differences measured 2.145 ms elapsed and 1.976 ms of thread CPU during other local work. These are construction costs. No new frame update was installed.

The original and fitted replay poses, full simulated match and non-inventory bind descriptions matched for Chad lifting Wrecking Ball. In the two right-arm observations at ticks 29 and 47.5 the old edges had 475 outside points out of 640 with observed gaps up to 48.1 mm. The trial fit had zero classified outside and 37 uncertain at the folded elbow and wrist. The same rim fit was retained when moving the raised elbow cap away from the crook. The largest absolute depth among non-outside middle panel vertices in this small example fell from 15.1 to 6.2 mm. Some lining overlaps the folded skin. The two-angle local `Arm-gear.mp4` comparison covers ticks 29–53 at one eighth speed, 194 decoded frames, 1920 × 1080 at 30 fps, silent. SHA-256 `93877a2fde88084903803fb5808485598d9dd54cef7df643a4796d609cccc606`. No actor or collision asset was replaced.

## Separate support approach

The two `--support --early-entry --gate` runs on `103428faf7d36b8768468b09ad2e57e82f9aad03` returned 1. The eight original transfer packets still matched the control job, and the review retained all 2,250 reverse ticks. The fitted loaded hands did not add sampled transition overlaps. There were still 49 native and 209 quarter-step overlaps. Two native and seven intermediate failures were on release in the Chelsea to Wrecking Ball run and the rest were before the load. The hand jerk measure increased in every row. Both camera jobs and all six analysis directories were retired after the eight inventories were sealed and checked.

## Quick Match and the practice corner

The full program on `dbcbc9d2ed7d39b2fe9777a5c6091080dbfc95e1` passed 3,287 control checks and the main Node step (12,623 passes, six skips), legacy, timing, contact and rooms. Three early browser stops exposed different problems.

* Seed 2895473889 ended in a submission at 1,813 after 31,425 ms. The last active observation was 29,508 ms at tick 1,805, after 1,778 ticks of progress. There was no recorded authority stall and the largest sampled frame gap was 134.6 ms. A hold needs separate escape taps. The journey now sends native taps when actually caught, retains a random run and repeats the captured opening. Both still require 30 active seconds, at least 600 ticks, advancing draws, no gap of five seconds and a fresh strike. Only DOM snapshots in the liveness trace were turned off.
* The Spear hit at tick 27 on seed 1292722793. A delayed Punch at 61 was already eligible for a spring uppercut. `8dbc0b85028d9f7b90efde970c24fb96ae3c5b3a` first failed Playwright discovery due to trace configuration. `c08571529a66fb54dc1735facdcab940c38bc6cd` restored the shared trace and passed six of seven. The first press at tick 38 now found the refusal, but the new Punch at 222 started an underhook uppercut. Replaying the two real press ticks through the ordinary engine, including the ongoing CPU approach, distinguishes that result from a meteor high punch at 218. The case checks the exact move, instance and visible frames.
* The first visible Dodge cue could miss the window and the Queen won. `08cbfb5c094ccd1ea66efb89cb71c1fd156b2641` passed 63 focused checks. The displayed window accounts for the age on the next legal press, including seat order during a train. The drill still requires a slip into the pad crash, zero reversals and completion. No authority window changed.

`cdb88a2ed5b9cecc2f995d939a138a91ab850aa0` included shared main `ed6a86b39205d30e80f7cde0f837cd469936fb12`. The combined run passed 508 of 510. The archive VM lacked the feedback close method. `f9843b127b75319ab31004ebbfdeb24a38c7c8d5` checks the method remains untouched on a blocked navigation and closes on admission. On that tree 20 recovery and PWA checks, 515 combined checks and nine Chromium journeys passed. The Spear case saw busy at tick 40 with zero motion and a fresh underhook uppercut at 222, instance 5, with 14 rendered frames.

| Full-speed case | Observed ms | Ticks | Escape taps | Sampled gap p95 / peak ms | Sampled draw p95 / peak ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| New opening | 30,254 | 1,760 | 10 | 201.3 / 379.6 | 194.8 / 376.7 |
| 2895473889 | 30,805 | 1,813 | 7 | 97.3 / 176.1 | 93.1 / 175.0 |

Other browser and rig jobs were running. This proves continued play under the observed load. Frame pacing under load remains a concern. No user or release result was entered.

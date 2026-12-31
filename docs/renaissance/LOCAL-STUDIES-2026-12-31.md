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

# Qualification evidence polling — December 23, 2026

**Disposition:** the polling changes are implemented and their component checks pass. The two original-quality browser ownership cases still fail their unchanged recovery deadline. This batch adds no qualified moves and does not close an F00–F10 engineering batch, invite the full user test or authorize release.

Runtime candidate: [`5b22b8919238231d9ae1b8ce4d17048cc144e88e`](https://github.com/mbarbine/plathorm-FRWF-2/commit/5b22b8919238231d9ae1b8ce4d17048cc144e88e), tree `22ea1af45bb82c240f21440e29d5556727374e10`, based on merged [`bc6e0cf7ea52e0401867d8ae92c7a5105b33f121`](https://github.com/mbarbine/plathorm-FRWF-2/commit/bc6e0cf7ea52e0401867d8ae92c7a5105b33f121). Package 0.5.1, rules 39; Node 24.24.0, Linux x64. The source identity recorded for the candidate browser runs has `dirty: false` and runtime digest `b8b6981f85506cbfd56f64da572396f0c263e7bb91a917c6ac869e63641e641c` across 1,597 source/lock paths. This documentation follow-up records that pinned runtime; it does not reattribute tests to later documentation commits.

## Problem and implementation

The [ownership fixture](../../tests/browser/focus-queue-ownership.spec.js) was requesting a compact gameplay snapshot through its observer and a separate full snapshot on every poll. The full snapshot copied the retained fitted-frame history. Each Pause/Resume boundary also held its own full snapshot, and every later poll copied that boundary history again. Both full and compact report construction recalculated frame/draw percentiles from the same retained window on repeated reads.

The [gameplay evidence module](../../src/gameplay-evidence.js) now accepts an explicit `poll` mode, exposed through the existing loopback-only `window.frwfGameplayEvidence('poll')` surface. It returns the compact report plus every retained event and input receipt. It preserves the latest fitted frame, authority state, original event/press/action identities, lifetime coverage and missing-record counters, integrity checks, warnings, faults and issues. Historical `frames` are omitted from this projection. The full default report and the existing `true` compact report keep their previous fields and meaning.

Frame/draw percentile scalars are cached until a valid frame is appended or evidence resets. Authority-only progress, receipts, faults and liveness remain fresh; no whole-report cache can hide progress or a stall. Every report remains detached from authority and from previous returned objects.

The [chain observer](../../tests/browser/chain-observer.mjs) can reuse the already detached polling report. The fixture stores one gameplay payload per polling observation, reads boundary history when the Pause assertion needs it, and retains all boundaries plus one complete original gameplay report at final export. Full arena/camera checks remain in place. The observer now reports forward jumps in sampled presentation indices as explicit observation gaps; it does not label those gaps as game-dropped frames.

These changes affect opt-in qualification evidence. Combat authority, rendering policy, effects, graphics preset, dimensions, animation durations and user controls were not changed.

## Measured report-construction improvement

`report-benchmark.json` records 120 samples per variant under Node 24.24.0. Eight actual captured pose payloads were repeated with synthetic monotonic ticks to populate 8-frame and 600-frame retained windows. This measures JavaScript report construction and separately records serialized JSON size. It performs no simulation or rendering and establishes no browser FPS, input-latency, native-GPU or gameplay improvement.

For the 600-frame retained window:

| Report | Serialized JSON bytes | Median construction time | p95 construction time |
|---|---:|---:|---:|
| Baseline full | 1,199,722 | 6.4674 ms | 11.5646 ms |
| Candidate full | 1,199,722 | 6.4180 ms | 12.5174 ms |
| Baseline compact | 27,110 | 0.3123 ms | 0.4518 ms |
| Candidate compact | 27,110 | 0.1682 ms | 0.2588 ms |
| Candidate polling | 28,183 | 0.1596 ms | 0.3014 ms |

The polling payload is approximately 97.7% smaller than the full payload used previously for repeated fixture reads. Full and compact evidence parity passed for both tested retained-window sizes. Candidate full-report size remains identical; the optimization obtains the required polling data without repeatedly exporting historical poses. These module measurements do not predict how much of the end-to-end browser delay they remove.

## Validation and attribution

The following results have different scopes and overlap. They are not a unique total of tests or accepted moves.

| Check | Recorded result | Source and limits |
|---|---|---|
| Evidence, observer, liveness and adjacent component cases | **59 passed; 0 failed/skipped** | `candidate-pinned-evidence-tests.log`, rerun on clean pinned `5b22b891`. Includes detached reports, authority-only updates, percentile invalidation, original event/receipt counters, observer gaps and camera-evidence boundaries. Observer DOM/rAF doubles establish bookkeeping only. |
| Integrated controls | **471 passed; 0 failed/skipped** | `candidate-controls.log`; executed against the exact candidate code bytes before the commit was pinned. This overlaps adjacent component checks and does not replace browser acceptance. |
| Modern entrypoint boundaries | **Exit 0** | Clean pinned `npm run check:modern`. |
| Original art and frozen archives | **Both exited 0** | Clean pinned `npm run verify:art` and `npm run verify:archive`. |
| Preserved epoch behavior | **Exit 0** | Clean pinned `npm run test:legacy`. This is the existing legacy command, not a new full cross-platform replay qualification. |
| Production bundle and Worker validation | **Exit 0** | Clean pinned `npm run check:edge`, including the production build and `wrangler deploy --dry-run`. The existing Vite large-chunk advisory remains. This command did not deploy. |

`validation/commands.json` records command, exact revision, clean-tree state, time, exit code and log for each of the five pinned gate commands. Raw logs, screenshots, traces, source receipts and profiles are retained outside the repository.

### Checkout and asset scope

The baseline checkout receipt verified 2,853 materialized blobs against the exact Git tree. The executable/runtime/source/assets/edge inventory comprised 1,807 verified baseline paths. Another 828 historical/generated documentation blobs and the heritage gitlink were not materialized; the checkout is not presented as a complete restoration of every historical artifact. Their entries were preserved in the Git tree rather than deleted. This scope cannot close the complete-checkout or whole-program evidence gate by implication.

All 185 shipped public assets and the dependency lockfile remain byte-identical to the merged base. The candidate changes two source modules and the associated observation/tests, rather than replacing any game asset or archived epoch. Each baseline/candidate browser receipt independently records its source identity.

## Actual browser results

The matched software-compositor runs used Chromium 158.0.8127.0 with ANGLE/SwiftShader, High detail (`cinema`), **1280×800 CSS viewport**, **1600×1000 drawing buffer**, shadows, normal motion and **1×**. The original **180-second case limit**, **15-second recovery horizon** and **10-second screenshot limit** remained unchanged. Browser measurements ran separately from competing geometry/native suites.

Both baseline and candidate software-compositor commands finished with **two failures, zero passes and zero skips**. The relevant failure remains the recovery predicate, which requires at least `pausedTick + 72`, a ready player, speed below 0.1 and no retained Guard within 15 seconds.

| Source / route | Pause tick | Queued cancellation observed | Last recovery-poll tick | Required tick | Result |
|---|---:|---|---:|---:|---|
| Merged baseline / Training | 81 | IDs 3–5, `canceled / ownership`, tick 82 | 153 | 153 | **FAIL.** The observed response reached the target after the polling deadline; it does not retroactively pass. |
| Merged baseline / Open Gym | 16 | IDs 3–5, `canceled / ownership`, tick 17 | 82 | 88 | **FAIL.** Required authority progress was not established in time. |
| Candidate / Training | 81 | IDs 3–5, `canceled / ownership`, tick 82 | 146 | 153 | **FAIL.** Required authority progress was not established in time. |
| Candidate / Open Gym | 16 | IDs 3–5, `canceled / ownership`, tick 17 | 82 | 88 | **FAIL.** Required authority progress was not established in time. |

The player was ready, stationary and not guarding at each last recovery observation. Both candidate runs retained the expected first-resumed-tick cancellation records, zero reported page/asset errors, zero gameplay faults and no recorded missing/duplicate/mutated impact or invalid/missed-hit loss. Those observations support the ownership boundary, but the entire recovery/fresh-input journey still fails. The fresh-Punch probe, its new moving action instance and its guarded-contact reconciliation were **not run** after the failure.

Candidate observer coverage recorded 29 presented samples in Training and 28 in Open Gym, with zero forward observation gaps in either run. This means the observer did not skip an index between its recorded samples; it does not establish adequate frame rate, timely authority progression or complete normal-speed motion. Candidate final exports later reached ticks 211 and 139 respectively, after failure and capture work. Those later ticks cannot satisfy the expired recovery deadline.

A separate baseline run using the default compositor failed the original paused-PNG capture deadline on both routes. Its compositor configuration differs from the paired software-compositor runs. It supplies an additional environment/capture failure, not a before/after game-performance comparison. The earlier browser-unavailable attempt likewise supplies no executed gameplay result.

### What profiling established

The candidate ready-state and native-Punch profiles were captured successfully with unchanged quality. In the retained JavaScript CPU self-time samples, the unattributed `(program)` category accounted for approximately **98.4%** and **95.9%** respectively. The profiles retain actual progress, trusted input delivery and served-build identity alongside the sampling output.

`(program)` is insufficient attribution for a GPU, driver, compositor, browser-native or game-code root cause. The profiler introduces overhead, and the snapshot intervals also include profiling and readback work. Those captures alone do not establish a primary cause for the reported freeze or an FPS result.

### Separate process-CPU measurement

The final `ready-process-cpu` diagnostic entered the actual **Training camp → Ten kicks** route and measured one quiet ready-state segment at the same original quality with SwiftShader and the software compositor. It ran without a V8 profiler, tracing, chain observer, per-frame polling, screenshots, video or gameplay input during that segment. Opt-in application evidence and CDP `threadTicks` metrics remained enabled. The detached report completed, closed its browser and recorded no page or asset errors. Its before/after runtime digests match pinned `5b22b891`; only documentation was being edited during collection.

Process-counter requests bracketed an interval between **12.0063 and 12.0127 seconds**. The protocol does not supply exact process-counter sample timestamps, so the bounds are retained rather than treated as one exact instant-to-instant window.

| Process type | CPU seconds across its threads | Interpretation |
|---|---:|---|
| GPU-labelled software graphics process | 86.07 | Approximately 7.17 logical CPU cores occupied on average, using the counter-window midpoint; this is CPU occupancy, not hardware GPU utilization. |
| Renderer process | 0.33 | Process-wide CPU consumption within the same counter brackets. |
| Browser process | 0.07 | Process-wide CPU consumption within the same counter brackets. |

No processes were added, exited or rejected as invalid between the counter samples. CPU seconds can exceed wall seconds when multiple threads execute on different logical cores. In this single ready-state segment, CPU consumption was concentrated in the separate software graphics process. The result does not identify a particular shader, native stack, driver/compositor operation, blocked thread or the root cause of the original reported freeze, and it supplies no native-GPU or physical-device qualification.

The separate `threadTicks` page-metric requests had wider bounds of **12.0060–13.5368 seconds**. Their recorded deltas were `ScriptDuration = 0.195784 s`, `ThreadTime = 0.236230 s` and `ProcessTime = 0.340000 s`. These instrumentation scopes overlap and their collection brackets differ from the cross-process counters; do not add them, subtract them from process CPU totals or equate them to wall time.

The quiet segment lasted **12,005.6 ms**. The larger before/after evidence-snapshot interval was **15,353.2 ms**, during which authority advanced 65 ticks and nine gameplay frames were submitted. The renderer's counter advanced 18 because it can count multiple render passes per gameplay frame. These distinct brackets and counters are preserved without deriving an FPS or recovery result. `profile/process-2026-12-23T18-46-24-717Z/report.json` and `ready-process-cpu-summary.json` retain the detailed source, settings, counters and completion records outside the repository.

## Hosted checks and release state

Cloudflare check run `158831547765` reported **success** for merged base `bc6e0cf7`. Candidate check run `158844433590` reported **failure** for `5b22b891`; the exposed check status did not include a failure cause. The successful local production build/Worker dry run does not override that hosted failure or prove a deployment. Both repository GitHub Actions workflows were returned with state `disabled_manually`; no workflow or hosting configuration was changed in this batch.

The [PR #122 enhancement record](evidence-enhancements-2026-12-23.md) remains the historical record for its earlier checks and failures. The merge and this polling improvement do not close the original guard visual capture, expanded recipe browser journeys, nine cinematic situations, combat-review reference drift, duration/device/WAN gates, or production identity/rollback requirements.

## Next required work

1. Follow the measured software-graphics CPU concentration into native rendering/composition attribution, and verify the same source and settings on a native GPU. Preserve separate authority, input, render and observer measurements; identify a reproducible cause before changing gameplay, rendering or clock behavior. The current single ready-state diagnostic does not close that investigation.
2. Complete both original ownership journeys within their existing deadline, including fresh Punch, its own rendered motion, one guarded contact, damage reconciliation and no withdrawn command returning through final capture.
3. Capture and review the guard correction at normal speed, from side/reverse views and both seat directions. Preserve the original geometry threshold and actual approach/contact/recovery.
4. Qualify all five retained Open Rules combination routes through public inputs, and all nine cinematic situations with the exact presented-camera joins. Native route and camera component checks do not close these layers.
5. Continue the existing F00–F10 accounting, including complete source/evidence availability, 10-minute active combat, 30-minute rematches, full move accounting, physical devices/native GPU, live rooms/WAN and production/rollback evidence. Keep engineering acceptance, user results and release approval as separate dispositions.

The [testing runbook](../TESTING.md#december-23-input-ownership-and-camera-evidence) describes polling semantics and observation coverage. The [user testing guide](../USER-TESTING-EXPECTATIONS.md) remains a specification; no full user-testing invitation is issued by this record.

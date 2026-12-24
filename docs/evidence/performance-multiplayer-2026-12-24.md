<!-- docs/evidence/performance-multiplayer-2026-12-24.md -->
# Full-quality CPU and multiplayer investigation — December 24, 2026

## Scope and source

Michael reported choppy presentation on an M2 Mac and a keyboard host who could move but could not attack immediately after a mobile opponent joined. The inactive reported room did not retain a recoverable failing exchange. This pass prioritizes that admission boundary and reduces measured CPU work while preserving graphics, drawing-buffer dimensions, animation, collision coverage and the fixed 60 Hz authority.

The runtime baseline is `103e6f01bd475c9401825e9509c742c6585db7ce`. Main subsequently advanced to the documentation-only `8d5ba510215a2f45bbe4f86105a8afc1a46df4ce`; all three incoming documentation files were verified by Git blob ID and merged into the working candidate without changing the measured pose modules. No original failure is relabeled as a pass by this reconciliation. The earlier qualified runtime is **`327f84cda9ba915b60ba54eb21bdee5303df5395`**, tree **`f4479428c22a47ff1879ad1e4fc8b27ca84e1263`**, under draft [PR #131](https://github.com/mbarbine/plathorm-FRWF-2/pull/131). Its engineering-preview delivery and completed local qualification are recorded below; later changes, main/production promotion and full F00–F10 acceptance remain separate. The last verified engineering-preview release is `9b53dcfd8839d3bde36f4814ae764e9c5653b1db`, observed on December 24 at **22:40:12 UTC / 17:40:12 EST**. Local follow-up **`dd10b0f9d9a90360085766a423de4103b2802ebf`**, tree **`c88d729b8489e7cb0fc37e757776c88a6ac7d684`**, changed only the multiplayer fixture from that parent and was unpublished at its retained run. At that fixture pin, gameplay, Worker and garment code retained the `327f84cd` bytes.

The selected local compiler is now **`41c21740b1174326e59d9422939f24ea1bdcf563`**, tree **`6b0c4db0b6187b606a918f4d8f280c3569e6b38b`**, parent `dd10b0f9d9a90360085766a423de4103b2802ebf`. It changes garment traversal and adds its portable tests/reference. Targeted exact-source integration passed with clean, unchanged source before and after every stage; the receipts are recorded below. No remote ref for this pin has been published at this receipt. These scoped checks do not constitute a full-suite rerun or a new preview/native observation.

## Implemented changes

1. **Exact garment computation reuse.** A bounded compressed sparse row table skips shell pairs that share an actual raw vertex and therefore already fail the original narrow test. Immutable drape coordinates retain Float64 precision and original arithmetic grouping. Surviving pair order, correction order, solver passes, continuous collision detection, material detail and motion remain unchanged.
2. **Optional frame attribution.** The existing stats switch adds bounded local simulation, arena/submission and HUD timing; complete multipass draw/triangle counts; and asynchronous GPU-command timing where the browser supports it. Disabling stats stops the added clocks and query work. This is measurement, not an adaptive quality controller.
3. **Owned-seat room acknowledgments.** Online capture history now receives only the admitted seat's validated authority decisions, including decisions delivered between slow paints. The on-screen readout can distinguish started, queued, rejected, canceled and expired presses. It does not create a room press-to-pose measurement or expose an opponent's private commands.
4. **Accurate join preparation.** After both connections are admitted, the overlay says the match is preparing, explains when controls activate, and retains a Leave match action. It no longer leaves the host looking at Waiting for opponent while the arena and wrestlers load.
5. **Cloudflare preview review tooling.** A bounded GET-only inventory and offline retention plan retain all resources, redact foreign Worker/class details, and classify incomplete or ambiguous evidence for manual review. There is no apply/delete path and no namespace capacity has been freed by this batch.
6. **Connection-owned input ordering.** The real local-network regression reproduced a host-only missing first attack while both seats continued receiving live frames. Lobby/focus releases could retain a higher packet number while the match-start callback rewound the client counter. If a late release reached the new authority first, the host's subsequent packets were correctly rejected as stale. `joinRoom.sendInput()` now owns the counter, preserves it through starts/rematches and resets only when constructing a replacement physical socket. Both ordinary controls and focus releases use it. Server ordering and physical-press deduplication remain unchanged.
7. **Selected construction-time traversal compiler.** The later local `41c21740` pin compiles small self-collision subtrees and omits only leaf pairs that the existing welded-representative guard would reject. Surviving original ancestor predicates, orientation, features, roots, correction order and pass counts remain intact. Cross-body traversal stays recursive. Isolated equivalence/performance evidence and targeted integrated-source checks passed; native performance and broader acceptance remain open.

The multiplayer readout and preparation fixes address observed diagnostic/UI gaps. The transport change addresses a reproduced admission-ordering defect. **Verification of Michael's original physical Mac-host/mobile-guest symptom remains open.** The reproduced sequence reset can suppress host packets, but the exact failing Mac/phone session was not captured; the observation that movement remained possible is not fully explained by this receipt alone.

## Earlier CSR and drape CPU result — 327f84cd

The final original-rig comparison preserves all **362 pose/contact outputs** across eight rigs, ordinary movement, strikes, paired holds/slams, size mismatches, interpolation, rewinds, changed poses at the same tick and motion-policy changes. It uses Node 24.24.0, two warmups and five alternating measured rounds per sequence, totaling 830 measured poses per source. All 25 corresponding round means improved.

| Sequence | Baseline mean | Candidate mean | Mean reduction | Baseline p95 | Candidate p95 |
|---|---:|---:|---:|---:|---:|
| Movement, guard and strikes | 58.486 ms | 54.250 ms | 7.24% | 111.705 ms | 94.544 ms |
| Paired Slam | 55.262 ms | 51.612 ms | 6.61% | 74.259 ms | 68.066 ms |
| Rear hold | 46.878 ms | 45.110 ms | 3.77% | 59.605 ms | 65.219 ms |
| Small/large Powerbomb | 69.019 ms | 66.050 ms | 4.30% | 181.527 ms | 155.213 ms |
| Large-rig Slam | 51.451 ms | 49.400 ms | 3.99% | 78.940 ms | 78.225 ms |

The rear-hold p95 worsened despite a lower mean and median. The large Powerbomb tail remains substantial. These are executor CPU measurements with no renderer, GPU, browser hair-filament construction or actual input. They establish an incremental computation improvement, **not an M2 FPS gain or stability acceptance**. The [profiling guide](../PERFORMANCE-PROFILING.md) records algorithm bounds, exact module hashes, all means/medians/p95 values, reproduction and rejected experiments.

The separate versioned face-geometry/SAT cache initially passed 11 synthetic equivalence fixtures. Its later full-rig comparison preserved all 362 tested pose/contact outputs, but every sequence mean was slower by 0.51–2.24%, and 19 of 25 paired round means regressed. Powerbomb and large-slam p95 also worsened. The cache was rejected for promotion and remains outside the runtime candidate; it is not included in the savings above.

## Selected traversal compiler — isolated evidence for 41c21740

`program-vs-selected-327f84cd-summary.json/.md` and `program-delivery-v2.json` retain a separate comparison against the already-selected `327f84cd` CSR/drape control. The run used Node **24.24.0**, two warmup rounds and five alternating measured rounds for each of five scenes, from **23:07:38.926 to 23:10:24.589 UTC / 18:07:38.926 to 18:10:24.589 EST** on December 24. It preserved **362 exact original-rig pose/contact outputs**, with zero mismatches, and retained **830 measured poses per source**. All 25 source-order schedules and phase-call counts were verified. These fresh control timings are distinct from the earlier table; percentages from the two experiments are not added together.

| Sequence | Control mean → compiler | Mean change | Control median → compiler | Control p95 → compiler | p95 change |
|---|---:|---:|---:|---:|---:|
| Movement, guard and strikes | 56.763 → 53.244 ms | -6.20% | 44.875 → 44.744 ms | 106.898 → 95.345 ms | -10.81% |
| Paired Slam | 51.878 → 49.305 ms | -4.96% | 54.069 → 51.418 ms | 68.152 → 65.440 ms | -3.98% |
| Rear hold | 42.663 → 40.902 ms | -4.13% | 41.955 → 39.665 ms | 49.676 → 51.136 ms | **+2.94%** |
| Small/large Powerbomb | 63.909 → 60.860 ms | -4.77% | 47.722 → 45.437 ms | 162.757 → 140.329 ms | -13.78% |
| Large-rig Slam | 47.385 → 45.529 ms | -3.92% | 44.260 → 42.218 ms | 72.570 → 70.521 ms | -2.82% |

Negative changes are faster. **24/25 paired round means improved**; rear-hold round 3 regressed **0.81%**, and its p95 rose **2.94%**. Targeted self-sweep means fell **8.24–12.30%**. That phase can include a nested static-shell refit and must not be added to overlapping shell time. Five bounded rounds do not establish statistical significance. These headless results exclude renderer submission, browser hair-filament construction, GPU, live network and native frame rate; they provide **no native M2 FPS or stability acceptance claim**.

### Exactness, bounds and construction cost

At construction, disjoint diagonal self-tree clusters of at most **16 leaves** compile the original oriented DFS into bounded triplets. The compiler removes a leaf only when the existing welded-representative guard would return; an ancestor disappears only when all its descendants disappear. Surviving ancestor interval predicates retain their original order and arithmetic, with the same 15-feature ordering, root callbacks, accumulation, pass limits and Float32 write boundaries. Nonlocal and cross-body traversal are unchanged. This is distinct from the rejected per-visit common-weld cache and from the rejected SAT cache.

Eight focused comparisons passed for feature/root/contact/pass order and complete output bytes, including welded/disconnected geometry, coplanar/edge crossings, asymmetric self→pair→self, repeated ticks, rewinds and quiet transitions. The final portable suite passed **nine tests, zero failures and zero skips in 749.492 ms**. Its additional test builds a valid balanced **8,192-face** disconnected tree to exercise entry-budget overflow without running collision passes. That nine-test duration belongs to the isolated delivery; the later exact-source geometry stage below includes these cases within its 58-test result.

The compiler caps representatives at **65,536**, hierarchy nodes at **32,767**, and emitted entries at **65,536**. Explicit representative/size failures or entry-budget overflow select the original recursive traversal. The **1 MiB per-tree cap covers only added start/end/code typed-buffer payload**, not the existing solver, object overhead or temporary `size`/`raw` arrays and JavaScript spare capacity. Peak construction memory is unmeasured. These guards do not validate arbitrary post-construction geometry mutation. Current live factories create face indices and welded representatives once; changing either requires rebuilding the hierarchy. `removedLeaves` is a compile-time potential count, not a measurement of dynamic visits saved.

The separate constructor run used preloaded original rigs, two warmups and seven alternating measured constructor calls per rig, without explicit GC. It excludes loading, actor construction, pose solving, rendering and browser startup. First-use values are sequential first calls in one process, not isolated cold-process or room-join latency; the raw receipt preserves outliers.

| Rig | Constructor median control → compiler | Added median | Largest compiler sample | First use control → compiler | Persistent program bytes |
|---|---:|---:|---:|---:|---:|
| chad | 12.004 → 13.705 ms | +1.701 ms | 14.486 ms | 20.348 → 26.573 ms | 286,344 |
| dale | 14.308 → 16.297 ms | +1.989 ms | 59.484 ms | 13.807 → 17.103 ms | 408,980 |
| chelsea | 13.392 → 14.973 ms | +1.580 ms | 15.443 ms | 17.951 → 15.185 ms | 396,928 |
| thomas | 13.659 → 15.312 ms | +1.654 ms | 15.596 ms | 17.081 → 17.349 ms | 386,284 |
| beer_bandit_bill | 13.329 → 15.548 ms | +2.219 ms | 16.827 ms | 13.150 → 16.845 ms | 385,584 |
| mondo | 13.568 → 16.487 ms | +2.919 ms | 17.953 ms | 13.673 → 17.398 ms | 398,880 |
| vex | 13.408 → 19.815 ms | +6.407 ms | 38.116 ms | 13.466 → 15.190 ms | 373,992 |
| wrecking_ball | 13.912 → 16.416 ms | +2.504 ms | 18.696 ms | 13.701 → 18.702 ms | 419,628 |

The additional **1.580–6.407 ms** constructor median and **286,344–419,628 bytes** per measured garment recur with reconstruction. Creation is lazy at the first finite-tick solve, and a reduced/nonextended policy clears `m.sweep`; later finite-tick solving compiles again. This is not necessarily a once-per-actor cost. Positions, endpoint boxes and pose history continue through the existing refresh lifecycle.

The measured runtime module is `src/cloth-sweep.js`, SHA-256 **`469c38187a4906017e525b7206b67cd46ff69061444065b84f7de649a85da06d`**, identical in the selected `41c21740` commit. The isolated snapshot fingerprint is `f6694bbe451a3e92f33b57d5f1957e735ca80790d96b91c1544b94ba184c97fe`. Post-run identity verification covered all **1,881 copied files per tree**, permitting only the intended sweep change, plus eight original-asset and four dependency fingerprints; canonical pose-source hashes remained unchanged. Delivery v2 additionally supplies `tests/cloth-sweep-program.test.js` and `tests/fixtures/cloth-sweep-program-reference.json`, with hashes and a read-only patch applicability result. It supersedes the earlier delivery record without deleting it.

Retained compiler records include `program-vs-selected-327f84cd.json/.log/-run.json/-summary.json`, `program-construction-327f84cd.json`, `program-rig-metadata.json`, `program-post-run-identity.json`, the semantic observations and `program-portable-tests-overflow-run.json`. Independent source review found no supported live index/representative mutation or concrete jump/order defect. The exact-source integration below and still-open matched native startup/performance review have separate scopes.

## Multiplayer observations

### Candidate transport and native observations

The actual `joinRoom.sendInput()` client at `327f84cd` passed five real loopback checks against the unchanged immutable baseline Worker in 11.523 seconds. Its host sent lobby neutral 1 then first Punch 2; host and guest first actions started at tick 1. Host press 2 subsequently started at tick 22 and the resumed guest's fresh press 1 at tick 33, with host history and one start preserved. The source and deterministic delayed-neutral fixture establish the ordering mechanism; this 1→2 run and the earlier raw 400→1 counterexample below are different wire schedules. Send-to-observed-decision times are not native input/display latency.

On preview version `7b3b1682-4535-4052-a7e9-509a5cbce669`, two actual connections in the same native Mac Chrome used King/Queen at Backstage, High detail and normal motion. The first host Punch followed clearance of its preparation overlay, before waiting for the guest overlay, and obtained an owned-seat started acknowledgment. The guest's first Punch also started. Later in-range actions from both seats registered one hit each and reduced the opponent's HP. This is narrower than the original Mac-host/physical-phone report. The waiting overlay covered Controls, so the attempted click did not exercise lobby focus loss.

Page reload invoked the explicit `pagehide` → `ws.close(true)` leave path. The host view showed a Forfeit result naming King, while the guest view showed Room closed / Connection ended. The failed reload wait is retained; it is not native automatic socket-resume qualification or a newly demonstrated recovery defect. The new test room was closed after observation. `native-two-seat-327f84cd.json` retains the source facts; the curated projection omits DOM/tab payloads and room capabilities.

### Earlier fixture, native and software-renderer evidence

The earlier in-memory RingRoom fixture stage exercised the real admission and command logic with fixture sockets. Those fixtures cover the host's first post-admission edge, independently reused press IDs, guest-only resume, preserved host history and ignored stale sockets. The combined room/owned-readout run passed 10 tests. This is distinct from actual transport or physical-device evidence.

Before this candidate delivery, two fresh native Mac browser connections allowed the host and guest to attack. In a separate Backstage Fight Club trial with King/Queen, the very first host J press after its loading overlay cleared produced **Out of reach · Circuit Jab** at 4:59. That is a started miss, not a hit. The old stats line still said sent, unconfirmed, illustrating the readout gap. This is a two-connection Mac observation, not a physical phone reproduction or full animation acceptance. An earlier longer trial contained unexpected additional inputs and is not counted as a controlled attack sequence.

Four retained local Chromium/SwiftShader baseline attempts have explicit failures:

| Attempt | Result | Boundary |
|---|---|---|
| Cold start | Failed initial lobby deadline before any attack | The new case's initial lobby wait was then changed from 5 to 30 seconds; action and screenshot deadlines were not relaxed. |
| Guest startup | Guest preparation exceeded 60 seconds | No attack acceptance was established. |
| Host acknowledgment, traced | First host Punch was sent; no terminal receipt was observed within 10 seconds | Trace showed intervals up to 18,387 ms and GPU readback stalls. |
| Immutable baseline, no continuous trace captures | First host Punch was sent; no terminal receipt was observed within 10 seconds | Host observation ended at tick 736 while the guest reached tick 1,952, with timestamps only 1.271 seconds apart; page observations arrived in bursts. The readout showed 5,940.5 ms mean / 17,533 ms p95 and 6,295 ms input queue time. |

The fourth attempt uses immutable baseline frontend and Worker files, independent browser contexts, actual keyboard/emulated touch, full High detail, normal motion and unchanged render dimensions. Continuous trace screenshots and DOM snapshots were disabled; retained traces confirm zero screencast/snapshot records. Both pages nevertheless logged ReadPixels stalls, so trace capture alone does not explain the rendering failure. The game's quality and attack deadline remained unchanged. The divergent observed streams show delayed page progress, but do not identify the original physical-device failure or prove that an attack was processed by authority. Candidate and baseline results must remain separate.

A subsequent real-socket case without a renderer isolated a separate failure. Its first attempt failed an incorrect fixture assertion that all opponent receipt history must be absent; Rules 39 intentionally shares ordinary attack acknowledgments while redacting private commands. That failed run remains retained and supplies no attack conclusion. After correcting the assertion to the established projection contract, immutable baseline authority accepted the guest's Kick at tick 1 in 87 ms, while the host's reset-sequence Punch had no decision within 10 seconds. Both observers received 151 frames through tick 600. The fixture sent lobby neutral sequence 400 followed by reset sequence 1. This is an executed transport counterexample, not an FPS measurement or proof of the complete physical-device symptom.

## Qualification and delivery

The existing `feat/unleashed-native-gpu-playable-arena` tracking branch was advanced from `2f8f95f4` to `327f84cd` using an expected-head, non-force update. Draft PR #131 remains the engineering-review path. Cloudflare build **`0246a13a-5f56-4230-8603-56e221e24cd6`** ran `npm run build` and `npx wrangler preview`, succeeding at **21:51:28 UTC / 16:51:28 EST**. The [engineering preview](https://feat-unleashed-native-gpu-playable-arena-plathorm-frwf-2.phear.workers.dev) then served version **`7b3b1682-4535-4052-a7e9-509a5cbce669`**, matching the observed release metadata. This batch did not promote main or production.

The same five Durable Object namespace IDs were observed before and after that deployment. No namespace was deleted/reset, no fresh account-wide capacity count was made, and the live migration tag remained unobserved. Preserve the active preview, branch and all five namespaces. Its retained engineering-review decision supersedes PR #61's old cleanup rationale and installs no Cloudflare or branch-protection policy; [retention rules](../preview-retention.md) keep the distinction explicit. Preview Logs, Traces and Issues were off in the retained observation, and existing stored data/use remains unknown.

The exact `327f84cd` run finished `npm test` at **22:32:10 UTC / 17:32:10 EST** with **6,585 Node tests passed, zero failures/cancellations/skips, followed by 252 CPU bookings**. Edge build/dry-run, inventory, modern-boundary, art, archive and legacy checks also passed. The HTTP room suite passed in **83,873 ms** and the actual-client input room suite passed five checks in **5,348 ms**, completing at 22:33:58 UTC. These are test-run durations, not input latencies. Each stage receipt records the same clean revision/tree before and after, with source unchanged. The earlier actual-client/baseline-Worker result remains separately pinned; these later suites exercise the candidate Worker.

The local build contains **248 static files / 130,142,711 bytes**, including the **246-file / 130,051,513-byte** offline inventory. Its original public copies, embedded inventory, service worker and all declared offline digests were verified. The complete `327f84cd` served manifest equals that verified local inventory, including build `8730b2c271158fdda2b83bac` and `/assets/index-Clu7WFbA.js`. This verifies local bytes and served declarations; it does not independently fetch every remote response body. The earlier delivery receipt's pending field remains historical. Evidence is retained in `candidate-327f84cd-*.json/.log`, `candidate-327f84cd-inventory-details.json`, `candidate-327f84cd-served-manifest-comparison.json`, `preview-delivery-327f84cd.json` and `preview-branch-publication-327f84cd.json`.

The later `06c87e85` browser-fixture follow-up and `9b53dcfd` readout CSS follow-up were published to the same preview branch with another expected-head, non-force update. `followup-continuity-9b53dcfd.json` verifies that only `tests/browser/frame-timing.spec.js`, `tests/browser/multiplayer-input.spec.js` and `src/game.css` changed relative to `327f84cd`. Gameplay, Worker, garment math, original assets, lockfile, Node tests and card tools were unchanged at `9b53dcfd`. This is source-continuity evidence for that follow-up, not a second full-suite run or a claim about the later `41c21740` compiler.

Follow-up Cloudflare build **`7386db17-dd30-4535-9505-a7031b518069`** completed at **22:38:42 UTC / 17:38:42 EST**; the release observed at **22:40:12.054 UTC / 17:40:12.054 EST** reported Worker **`6b037490-5675-4d9a-aa74-a182da09ae3a`**, created at 22:38:37.123273 UTC, with `/assets/index-6gImdZ_F.js`. The local `9b53dcfd` build passed in **6,119 ms** with clean, unchanged source. Its complete served manifest equals the rebuilt local declarations: build `e2a04452c1a202416ed02016`, **246 offline entries / 130,051,653 bytes**. This JSON equality does not independently fetch all remote asset bodies. The five namespace IDs were not independently reread for `9b53dcfd`; their retained before/after continuity observation belongs to the earlier `327f84cd` deployment.

The first automated launch was rejected by the artifact-directory preflight before any browser executed, and its receipt is retained separately. The later executed software frame case first exceeded its mandatory 10-second screenshot deadline, then failed because the stats readout remained hidden at the 5-second post-Resume assertion. The retained trace records both failures; later stats-disable assertions were not reached. Earlier software readouts reported 2,126.5 ms/frame and 2,811.2 ms for GPU commands; these observations do not prove a runtime cause. The `9b53dcfd` multiplayer case failed its new-neutral check after 10 seconds, before guest admission or any attack assertions. That attempt establishes no new host/guest attack result.

The clean local `dd10b0f9` follow-up keeps the genuine-focus prerequisite and adds a separate ordinary immediate-join journey without weakening either deadline. The run finished with **zero passes, two failures and zero skips**:

| Journey | Reached evidence | Failed boundary |
|---|---|---|
| Genuine lobby focus loss and new neutral | Host admitted; observed focus stayed true and no new neutral appeared | Failed before guest admission or attacks |
| Ordinary immediate join | Both v4 seats started; host Punch `pressId 1`, transport sequence 3, was sent | No terminal decision observed within 10 seconds; guest touch and later cycles were not reached |

In the ordinary run, the retained host observer ended at tick **1168** after 293 samples, while the guest reached **1920** after 481. Page-error counts were zero, but these observer delivery times alone do not establish authority handling or the reason for delayed progress. `followup-gates-dd10b0f9.json` retains both failed cases and their source continuity; neither is a clean browser pass or a physical-phone result.

A separate local diagnostic used the same `dd10b0f9` frontend/fixture and a deliberately modified Worker that logged only sanitized action ingress, admission, queueing and authority decisions. It received a host Punch of **73 JavaScript string code units** (`e.data.length`), transport sequence **2** / `pressId 1`, at tick **1475**, then started it **20 ms after ingress** at tick **1476**, authority receipt sequence **1**. This is a different wire schedule from the clean run above. The instrumented case still failed its unchanged first-decision deadline. Its final host Playwright observer had consumed only tick **1164**, 312 ticks before the action; that last sample was observed **10,716 ms after authority start**. The guest observer reached tick **2172**. The retained host samples could not contain the later started receipt.

`room-authority-diagnostic-dd10b0f9.json` records independent original/diagnostic Worker hashes and unchanged client/fixture bytes. This bounds the diagnostic to a delivery/observation gap after an accepted action; it does not directly read the game's internal dequeue or identify socket delivery, browser/application scheduling, CDP, observer scheduling or GPU/readback as the cause. Logging can alter timing. The result is not a clean-source gate pass, a hit, physical-input latency, completed guest/later-cycle coverage or resolution of the original Mac/phone symptom. It does not rewrite the original failed case or prove all earlier failures shared one cause.

Native review after the ordinary PWA update/reload found 12 CSS pixels between the readout and nearest controls in normal and expanded layouts. Stats disable through Pause/Controls and Resume worked, with the clock advancing from 2:31 to 2:20 and no collected errors. `native-readout-9b53dcfd.json` limits this result to optional diagnostic UI. A separate `native-readout-resume-9b53dcfd.json` records stats-on Pause/Resume checks with King/Queen and explicit Chad/Dale: both were hidden while paused and visible within 5 seconds of Resume, at 1978 × 1420, High detail and normal motion. These fresh windows are not warmed performance samples, and native success does not relabel the failed 1600 × 1000 software case. Neither native result supplies an FPS/endurance or full-browser-suite claim. The isolated SAT rejection above remains outside runtime.

A further delivered-`9b53dcfd` FRWF Arena (`dome`) observation recorded a host keyboard Punch and guest on-screen mouse-click Punch starting. Host Kick remained sent/unconfirmed; a later five-second lookup did not establish a started decision. Both connections used the same Mac, with no physical-phone or genuine-focus qualification. Retained room readouts were **58–59 fps**, and this source did not record the drawing-buffer dimensions; these are different-workload observations, not a comparison with Training or an FPS improvement. The unsupported focus read and missing invite binding were automation/access limitations, not established product failures. Both created tabs were closed after Match desk clicks, but both immediate desk-heading checks were false, so a completed return-to-desk transition is not claimed. `native-dome-input-9b53dcfd.json` and its safe projection in `followup-gates-dd10b0f9.json` retain those limits.

The earlier native baseline observed 16–17 fps at a 3024 × 1436 buffer without an attested browser backend. Later candidate observations reported Apple M2 Pro / ANGLE Metal. At the same **989 × 710 CSS / 1978 × 1420 buffer**, High-detail Ten kicks showed **14–15 fps** on the candidate and **14–16 fps** in the later baseline follow-up. Each reported ten local strikes; the counters ended at eight and nine blocked kicks respectively, so neither completed the drill. The interrupted comparison remains retained separately. Two further Backstage Training observations, Chad/Dale and King/Queen, each remained at **15–16 fps** over four Kick calls and a guarding readout. Different cadence/outcomes, overlapping HUD windows and uncontrolled thermal/background state prevent a native FPS gain or regression claim. The [profiling guide](../PERFORMANCE-PROFILING.md) records source associations and the limits of the app-reported 80/82 ms press-to-pose p95 values; neither is a qualified 100-press physical-device result.

### Exact-source integration receipt — 41c21740

All seven scoped stage wrappers record **`41c21740b1174326e59d9422939f24ea1bdcf563` / tree `6b0c4db0b6187b606a918f4d8f280c3569e6b38b`** clean before and after, unchanged source and exit code 0. They ran on December 24 from **23:19:09.637 through 23:20:59.776 UTC / 18:19:09.637 through 18:20:59.776 EST**. Durations below are complete stage runtimes, not new CPU performance samples or input/display latencies.

| Exact-source stage | Result | Duration | Retained wrapper |
|---|---|---:|---|
| Geometry, garment and contact regressions, including compiler fixtures | **58/58 passed** | 39,229 ms | `compiler-41c21740-geometry.json` |
| Room input, readout, capture receipts and render-attribution tests | **25/25 passed** | 2,053 ms | `compiler-41c21740-input-metrics.json` |
| Full original-rig equivalence against immutable `327f84cd` control | **362/362 matched; zero mismatches** | 43,130 ms | `compiler-41c21740-equivalence.json` |
| Production build and Worker dry-run | **PASS** | 10,721 ms | `compiler-41c21740-edge.json` |
| Local built-asset and offline inventory verification | **PASS** | 1,233 ms | `compiler-41c21740-inventory.json` |
| Modern-runtime boundary | **PASS** | 290 ms | `compiler-41c21740-modern.json` |
| Actual production client and local Worker room-input integration | **Five checks passed** | 7,080 ms | `compiler-41c21740-input-rooms.json` |

The wrapper command arrays and companion logs retain the exact executions. Equivalence/inventory detail JSON supplies the output and byte-verification scope. The integrated equivalence run is an additional correctness check, not a new timing comparison. The input room stage covers actual socket ordering/resume and public/private projection; it does not supply keyboard/touch rendering or WAN/native-device acceptance.

Local build **`56ac2139ee6ddb4ef27dc749`**, entry `/assets/index-CBkZp0Fp.js`, contains **248 static files / 130,144,739 bytes** and **246 offline files / 130,053,541 bytes**. Original public copies, embedded inventory, service-worker source and every declared offline digest were verified locally. No remote delivery or served-body verification for this pin is established here. The unfiltered full suite and 252 CPU bookings were **not rerun on `41c21740`**; the completed `327f84cd` record remains historical and the new geometry/input checks are reported at their actual scope.

**TODO — later delivery/native receipt insertion.** Keep the completed local stages above pinned. Add publication, serving or native results only when their own retained evidence is available; preserve the dated `9b53dcfd` delivery and both `dd10b0f9` failures.

| Remaining receipt slot | Required evidence | Status at this reconciliation |
|---|---|---|
| Engineering-preview publication/delivery | Expected-head ref result, build result, observed release/source and any namespace readback | **UNPUBLISHED** for this pin here; last verified release is `9b53dcfd` at December 24 22:40:12 UTC |
| Native performance and construction | Matched original-quality workload/dimensions/backend, startup/reconstruction and repeated performance observations | **PENDING**; no native compiler FPS result |
| Browser and broader acceptance | Exact-source ordinary/focus journeys, retained failures, F00–F10 and required device/endurance evidence | **OPEN**; the earlier software and multiplayer failures are not superseded |

The complete F00–F10 engineering handoff remains open. The isolated checkout retains 779 historical skip-worktree paths and an unmaterialized heritage gitlink. Full move/visual acceptance, original freeze recovery, native full-quality endurance, physical keyboard/controller/touch, WAN/soak and rollout/rollback have their own required evidence. No overall stability percentage is derived from the component test count or CPU reduction.

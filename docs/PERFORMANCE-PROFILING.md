<!-- docs/PERFORMANCE-PROFILING.md -->
# Full-quality performance investigation

The December 24 investigation starts from main `103e6f01bd475c9401825e9509c742c6585db7ce` and records engineering-preview observations for `327f84cd`/`9b53dcfd`, followed by the bounded sweep compiler at `41c21740b1174326e59d9422939f24ea1bdcf563`. Michael initially identified the connected Mac as an **M2**; the later opt-in WebGL label reports **Apple M2 Pro / ANGLE Metal**. The objective is smoother presentation with existing graphics, recorded drawing-buffer dimensions, motion, collision coverage and fixed 60 Hz authority preserved. Optimization measurements and engineering acceptance remain separate.

## Late production identity and installed-client limit

Account `mbarbine` merged PR #131 at **23:37:35 UTC / 18:37:35 EST** as `a3a29463166ceb1fdfcfa5f53d2cac3fa2fb73d7`. Tree `34c257a13193dcdd2de87b6bc7c011f58c7e43c1` exactly matches final documentation revision `68df5d72`, retaining qualified runtime `41c21740`. Production build `418489ea-fde1-4d6f-a054-be2a0e4bbb8b` succeeded at **23:39:03 UTC / 18:39:03 EST**, and live `/api/release` matched Worker `e5cd0c97-6b52-4eea-9f17-30bf63d91180`. This later delivery adds no CPU/native performance sample or new acceptance result.

The installed production page still loaded `index-D2H6uYYv.js`, rather than the qualified preview's `index-CBkZp0Fp.js`. Check for updates was disabled; one pending-operation check returned “Offline work could not be confirmed.” Storage and the service worker were not reset, no close-all-window recovery was tested, and the original user tab was untouched. Production frontend manifest contents were not independently re-attested in this late check. Preserve the successful preview Update/Reload below as its own observation; it does not resolve the production installed-client blocker. `compiler-external-merge-production-a3a29463.json` records these limits. Native Training remains choppy and the existing physical-device, recovery and F00–F10 gates remain open.

## Compiler preview and native follow-up

Runtime `41c21740` was delivered through documentation merge `5c57e7cb`, with Cloudflare build `00fcc114-2592-46b8-a023-59fb0bfb7750` completing successfully at **23:26:40 UTC / 18:26:40 EST**. At 23:27:07 UTC the release endpoint reported Worker `05fb5fb6-57b6-4af2-b389-b292a76a7392`, created at 23:26:37.089319 UTC. This is a separately observed version value; the end-of-build version line was not captured. The complete served manifest matches byte-verified local build `56ac2139ee6ddb4ef27dc749`, with 246 offline entries / 130,053,541 bytes. The ordinary Update FRWF2 → Reload flow replaced the cached `index-6gImdZ_F.js` page with `index-CBkZp0Fp.js`, without resetting storage.

The new native Ten kicks check used Chad/Dale at FRWF Arena, High detail, normal motion, Auto camera, sound off and entrances off. The buffer remained **1978 × 1420**, within **989 × 710 CSS pixels**. The opt-in label again reported Apple M2 Pro / ANGLE Metal. From 23:29:04–23:29:25 UTC, ten explicit Kick calls produced ten reported local strike starts, eight blocks and two hits. Displayed overlapping windows reported **15–16 fps**, means **62.9–67.4 ms** and p95 **86–110 ms**. App press-to-pose p95 was **59 ms over ten local strikes**; this is neither physical device latency nor the required 100-press gate. Collected error logs were empty.

This remains choppy. Uncontrolled seed, cadence, outcomes, thermal/background conditions and overlapping windows prevent a native gain/regression claim. The ten-block drill was not completed in those ten inputs. A later cleanup action did not match its previously observed Paused-menu target; a fresh drill with reset scores was then visible, with no established cause. Its fresh 38 fps window is excluded. Both created tabs were closed, and only the original user tab remained. No return-to-desk, sustained-play, focus/recovery or physical-phone pass is claimed. The screenshot is a visual record of this native observation, not a timing measurement.

## Original native baseline

The controlled native-browser route was Training camp → Ten kicks, Chad versus Dale, **FRWF Arena** (`dome`), Auto camera, High detail, normal motion and entrances off. The canvas was **1512 × 718 CSS pixels / 3024 × 1436 drawing-buffer pixels**. Retained rolling samples showed **16–17 fps**, **58.0–64.3 ms mean frame intervals**, and **88–109 ms p95 intervals**. These observations establish choppy presentation in this case; they do not identify the responsible CPU, GPU, driver or compositor stage.

The observed page referenced `/assets/index-D2H6uYYv.js`. Its `/api/release` response identified Worker version `068c2619-d2a2-4ecd-b71a-20865e5c803c`; the successful GitHub check for `103e6f01` instead reported version `85ca8f82-96f9-4fb2-8c39-b146a8ca5f1a`. A subsequent read-only Cloudflare dashboard observation identifies `068c2619` as **Manually deployed / Wrangler, at 100% traffic**, created at 19:55:59 UTC. Its exact source commit remains unresolved. The endpoint's existing `builtAt` field is `CF_VERSION_METADATA.timestamp`, the Worker version creation time, not an independently measured build-completion timestamp. Timing proximity does not establish source identity.

A fresh local frontend build verified **2,073 source/asset Git blobs** against `103e6f01`. Its complete `pwa-assets.json` matches the served manifest: build **`b3c29d93c70d588ba26b0e7f`**, **245 asset entries / 130,044,975 bytes**, and identical declared SHA-256 values for every entry, including the observed page script. This corroborates the frontend baseline. It compares manifest declarations; it does not independently retrieve every served file or attest the manually deployed edge Worker's source.

At this original baseline observation, Chrome's graphics-acceleration setting and adapter/backend were not attested. The Browser connection rejected `chrome://gpu`; no internal-page workaround was used. User-reported M2 hardware did not attest that backend; the later candidate's reported renderer label is a separate observation.

`dome` means **FRWF Arena**, while `turkey_dome` means **Turkey Dome**. The hidden general pace label is not the Ten kicks rate: reviewed source selects `timing?.pace ?? 1` for ordinary Training after explicitly named teaching overrides, none of which apply to this drill. Actual authority progress still needs measurement on the identified candidate.

## Candidate and matching-configuration native follow-up

The then-draft [PR #131](https://github.com/mbarbine/plathorm-FRWF-2/pull/131) delivered runtime `327f84cd` to the existing engineering preview as Worker **`7b3b1682-4535-4052-a7e9-509a5cbce669`**. The page loaded `/assets/index-Clu7WFbA.js`; the served manifest declares build **`8730b2c271158fdda2b83bac`**. The complete `327f84cd` served manifest matches its byte-verified local inventory: **246 offline files / 130,051,513 bytes**, within the **248-file / 130,142,711-byte** static build. This verifies local bytes and served declarations, without independently fetching every remote response body. That earlier preview checkpoint did not promote main or production; the later production merge is recorded above.

Both later Training observations used Ten kicks, Chad/Dale, FRWF Arena, Auto camera, High detail, normal motion, sound off and entrances off at **989 × 710 CSS / 1978 × 1420 buffer**. These dimensions differ from the original larger-buffer baseline above. A temporary paused viewport override was reset before the candidate's selected ten-key sample and is excluded. The candidate reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)` through the optional renderer field; this remains a driver-reported label rather than independent hardware attestation.

| Ten-key observation | Rolling FPS | Displayed mean range | Displayed p95 range | Reported local starts / blocked kicks | Reported press-to-pose p95 |
|---|---:|---:|---:|---|---:|
| Candidate, 21:56 UTC | 14–15 | 67.0–71.1 ms | 98–120 ms | 10 starts / 8 of 10 blocks | 80 ms over 10 local strikes |
| Baseline follow-up, 22:14–22:15 UTC | 14–16 | 62.1–71.9 ms | 83–117 ms | 10 starts / 9 of 10 blocks | 82 ms over 10 local strikes |

Neither sample completed the ten-block drill or the independent 100-press latency gate. The source receipts attribute the remaining candidate strikes to two hits and the baseline strike to one hit. These are overlapping HUD windows, not independent frame samples or physical input-to-display timings. The source order was not randomized/repeated; cadence, game outcomes and the gap between baseline kicks five and six differed, and thermal/driver/background state was uncontrolled. **No native FPS gain or regression is established, and this Training case remains choppy.**

The candidate's displayed Arena mean was 58.0–61.8 ms and GPU-command mean 10.8–11.5 ms during the ten-key sample. Their different measurement scopes remain as defined below; they are not additive stages of an independently measured display pipeline. The later baseline's observed `index-D2H6uYYv.js` matches the earlier frontend association, without a fresh attestation of production edge source. An earlier same-viewport attempt ended when its comparison tab became unavailable before the first input; that incomplete receipt is retained separately.

Later diagnostic observations at **22:31–22:33 UTC** kept the same quality and canvas dimensions while running Ten kicks at Backstage Fight Club with Chad/Dale and then King/Queen. Both pairs reported **15–16 fps** across a guarding readout and four Kick calls each. These short, overlapping windows do not isolate a specific arena function or establish an optimization effect. Seeds, contact outcomes and thermal/background state remained uncontrolled. The higher readings in the separate same-Mac room exercise differ in mode, contact state and presentation cadence, so they are not a performance A/B.

Retained sources are `preview-delivery-327f84cd.json`, `candidate-native-observation-327f84cd.json`, `baseline-matched-observation-327f84cd.json`, `baseline-comparison-interrupted-327f84cd.json` and `workload-separation-327f84cd.json`. Curated metadata keeps settings, measurements, times, source hashes and limits while excluding raw DOM/tool text and tab identifiers. The clean `327f84cd` run completed **6,585 Node tests and 252 CPU bookings**, local build/dry-run, inventory/source checks and both room suites. Later `06c87e85`/`9b53dcfd` changes are limited to two browser fixtures and readout-position CSS. The rebuilt preview passed narrow native readout review at unchanged canvas dimensions: normal and expanded layouts each left 12 CSS pixels above the nearest controls, and stats disable plus Resume worked. This is presentation verification, with no performance claim. Its local rebuild passed and the complete served manifest matches the rebuilt local declarations. The executed software frame case first exceeded the mandatory 10-second screenshot deadline and then failed the 5-second readout-visible assertion after Resume; earlier software readouts reported 2,126.5 ms/frame and 2,811.2 ms for GPU commands. Those observations do not establish the cause of the failure. Separate native checks with King/Queen and explicit Chad/Dale, High detail and normal motion at a 1978 × 1420 buffer, hid the stats-on readout while paused and restored it within 5 seconds after Resume. Their fresh post-resume windows are UI evidence, not warmed FPS samples, and their dimensions differ from the automated 1600 × 1000 case. The earlier multiplayer browser attempt stopped at the new neutral gate before guest admission/attacks. The later `dd10b0f9` fixture separates genuine lobby focus loss from an ordinary immediate join. Both cases failed: the focus case before guest admission, and the ordinary case after host Punch was sent but no terminal decision reached its observer within 10 seconds. These outcomes remain failed; follow-up qualification is open. The [scoped receipt](evidence/performance-multiplayer-2026-12-24.md) preserves those source boundaries. Full F00–F10, physical-phone, controlled native performance and recovery acceptance remain open; the isolated SAT experiment is not part of the qualified runtime.

## Local authority diagnostic and native scope

A separately instrumented local Worker received the ordinary browser Punch as a **73-character JSON string**, below its 300-character ingress limit, and started it **20 ms later** at authority tick **1476**. The unchanged immediate-join browser fixture still exceeded its 10-second receipt deadline. Its Playwright WebSocket observer ended at tick **1164**, 312 ticks before that decision; the other observer reached tick 2172. This distinguishes authority acceptance from the failed delivery/observation deadline in that diagnostic attempt. It does not identify the exact contribution of the network path, browser scheduling, application callback or debugging connection, and does not resolve the original physical-phone report. The temporary Worker adds four action-filtered logging sites; it is not the exact clean Worker and is not a passing release gate. The initial diagnostic server-readiness timeout is retained separately. See the bounded `room-authority-diagnostic-dd10b0f9.json` evidence collection.

A further native preview observation used Chad/Dale in FRWF Arena with High detail and normal motion. Host keyboard Punch and the guest's on-screen mouse-click Punch each displayed a started acknowledgment. Host Kick was observed sent/unconfirmed; a later read did not capture a started state, so no completed Kick decision is claimed. This Browser surface does not expose document focus, and targeted keyboard actions left the guest selected; this exercise does not qualify native focus loss or a neutral packet. Both test tabs were closed. Its retained idle-room 58–59 fps readouts describe a different workload from the slow Training checks and establish no optimization gain.

Source review identifies interpolation between room samples rather than a general 15 Hz pose cap. Repeated presentation ticks can reuse cached poses; regular fractional ticks can recompute them on successive draws. Both room and local setup use the same full collision path. Relaxed, separated actors can skip self-sweep after two free poses, whereas guarding, contact and overlapping swept bounds can require substantially more collision work. These conditional paths explain a possible workload difference; actual per-branch native counts were not recorded, so they are not a causal attribution of the FPS gap.

## Optional public readout

Enable **Controls → Show frame time, input queue and press to pose**. This existing setting now also exposes bounded phase and presentation measurements. Disabling it stops the added clocks and GPU queries, including while paused.

| Field | Meaning | Boundary |
|---|---|---|
| FPS / mean / p95 | Existing rolling presentation intervals | Not authority tick rate or display latency |
| Local sim | Wall duration of the three local simulation-step sites, accumulated per sampled frame | Includes input-timer calls between frames; excludes room server execution |
| Arena | Wall duration of `arena.draw` | Includes pose preparation and graphics submission; it is not GPU completion time |
| HUD | Wall duration of the two hot HUD update sites | Not every browser layout or all page JavaScript |
| Draws / triangles | Work reported across the complete successful presentation | Includes scene/composite work and shadow draws reported within those renders |
| Renders | Number of `renderer.render` invocations | Not the number of all internal shadow subpasses |
| GPU commands | Asynchronous elapsed-query samples, when supported | Excludes browser composition and display; unavailable remains unavailable |
| GPU renderer | Current WebGL context's reported renderer label from `WEBGL_debug_renderer_info`, when allowed | Queried once per opt-in metrics instance, retained locally and limited to 128 printable characters; blocked or missing labels remain unavailable. The label does not independently attest hardware. |

CPU phases retain at most 180 frame buckets. Timer work accumulates into the next frame; it is not discarded at animation-frame entry. Graphics, motion and stats changes reset their windows, as do the existing match/drill reset paths.

Live measurement also resets at entrance, impact-replay, pause/resume and graphics-loss/restoration boundaries. Inactive presentation does not accumulate CPU phases or GPU-query history to be charged to the next live frame. The transition helper is clock-free and retains ordinary input-timer work between live frames.

GPU timing uses `EXT_disjoint_timer_query_webgl2`, samples at most one presentation in six, keeps at most two pending queries, discards replies older than 120 presentation frames, and retains at most 60 valid durations. Results are read only after availability. A disjoint interval clears prior measurements and prevents a replacement query that frame. Context loss, unsupported timing, pending replies and timeouts remain explicit. Configuration, buffer-size changes, card retirement, graphics restoration and renderer disposal release owned queries.

Draw and GPU-command counts cover the final `renderPresentation` boundary, including its nested scene/composite/shadow work. Cold venue PMREM generation earlier in `arena.draw` is outside that boundary; the Arena CPU phase includes that setup. The counters are not a measurement of every WebGL command submitted anywhere on the page.

These windows have different populations. Do not subtract their percentiles, add CPU and GPU durations into a frame budget, or treat an asynchronous GPU duration as input-to-display latency. The instrumentation neither changes rendering quality nor drives a game clock.

## CPU investigation and comparison rules

The initial warmed executor profile of the original-rig full-pose workload attributed approximately **44.68%** of sampled self time to `cloth-sweep.js`, **34.81%** to `cloth-shell.js`, **7.86%** to `cloth-folds.js`, and **7.17%** to `cloth-contact.js`. The retained window was 18.753 seconds with 16,735 samples. This excludes the renderer/GPU and is not a native M2 profile or a browser FPS result. It includes the first experimental caches; source digests identify that experiment separately.

### Selected implementation: shared-vertex adjacency and immutable drape factors

The first selected optimization changes `src/cloth-shell.js` and `src/ringwear.js`. The shell solver builds a compact vertex-to-face incidence table once, then marks raw shared-vertex neighbors as visited before scanning their grid entries. The original narrow-phase test always returns without a correction for those pairs. Grid membership, the order of surviving pairs, correction arithmetic, refits, retries, rollback and solver passes remain intact. Vertices with more than 64 incidences retain the original checks, bounding pre-stamp work at 192 writes per face. This is raw vertex adjacency: sharing a welded representative alone does not remove a candidate.

The drape change retains immutable normalized cut coordinates and repeated factors in Float64 arrays, with a one-byte panel flag. It preserves JavaScript precision, arithmetic ordering and the original Float32 output boundaries. Every garment vertex and normal update remains present. That first selection left the sweep, contact-preparation and fold algorithms unchanged. The later bounded sweep compiler is qualified separately below. The separate face-geometry/SAT cache was rejected after comparison with the selected CSR/drape source. All 362 tested pose/contact outputs matched, but all five full-pose means were slower by 0.51–2.24%, and 19 of 25 paired round means regressed. Powerbomb and large-slam p95 also worsened. The bounded CPU experiment establishes no useful measured benefit; its source remains isolated and is not part of this runtime.

Persistent adjacency storage is bounded by `4 * (vertices + 1) + 12 * exteriorFaces` bytes, at most **77,300 bytes / 75.5 KiB per garment** among the eight exercised rigs. Its temporary construction cursor uses `4 * vertices` bytes. The drape arrays add `49 * vertices` bytes, at most **167,629 bytes / 163.7 KiB per garment** among those rigs. The large-fan fallback preserves behavior without an unbounded adjacency row.

### Final exact-output and CPU qualification

The selected CSR-and-drape candidate matched original `103e6f01` on **362 complete pose/contact comparisons with zero mismatches**. These compare all garment attribute, index and morph buffers, covered-body compression, contact world/start/bounds, contact totals and named bone positions, quaternions and world matrices. Match-authority input JSON remained unchanged. Eight original rigs cover movement, guard, strikes, paired Slam, rear hold, small-versus-large Powerbomb and large-rig Slam. Additional checks cover interpolation, same-tick changed poses, rewinds, archive/unfitted policies and reduced/restored motion. Grip cards use the existing staged grip fixture followed by the simulation; they are not normal-input browser acceptance.

Five portable synthetic shell regressions also passed. They cover shared-vertex fans and rewind, raw-distinct welded representatives, lining/repeated indices/empty exterior, the 64/65-incidence fallback, and retry/rollback behavior. Small original-output digests and their workload helper are retained in the repository, rather than a complete copied baseline solver.

The final quiet comparison used **Node v24.24.0**, two warmup rounds and five measured rounds per sequence, alternating source order on every frame. There were **830 measured full-pose samples per source**. All five means and medians improved, and **all 25 corresponding per-round means were lower**. The figures below describe executor CPU work, not native M2 frame rate.

| Sequence and rigs | Mean ms, baseline → candidate | Mean reduction | Median ms, baseline → candidate | p95 ms, baseline → candidate |
|---|---:|---:|---:|---:|
| Movement, guard, strikes — Chad/Dale | 58.486 → 54.250 | 7.24% | 48.671 → 45.743 | 111.705 → 94.544 |
| Paired Slam — Chad/Dale | 55.262 → 51.612 | 6.61% | 58.776 → 53.162 | 74.259 → 68.066 |
| Rear hold — Thomas/Beer Bandit Bill | 46.878 → 45.110 | 3.77% | 45.590 → 42.996 | 59.605 → 65.219 |
| Powerbomb — Chelsea/Wrecking Ball | 69.019 → 66.050 | 4.30% | 52.440 → 49.617 | 181.527 → 155.213 |
| Large-rig Slam — Mondo/Vex | 51.451 → 49.400 | 3.99% | 47.479 → 45.120 | 78.940 → 78.225 |

**The rear-hold p95 regressed from 59.605 to 65.219 ms**, despite its lower mean and median. Powerbomb p95 remains **155.213 ms**. Some individual samples were slower. These tails remain in the raw receipt; a typical CPU improvement does not close the FPS, sustained-play or stability gate. Shell-stage mean savings range from 14.9% to 19.6%. The headless fixture excludes rendering, GPU work, browser hair-filament construction, multiplayer transport and actual user input.

The harness uses identical phase wrappers for both sources, attaches them when lazy shell/sweep functions are created, and records invocation counts. Shell timing overlaps self-sweep timing when a sweep triggers static refitting, so those phases must not be added. Paired sweep remains included in full pose. An earlier four-variant receipt missed those lazy wrappers; its zero shell/self-sweep fields are explicitly unavailable measurements, while its total-pose timing remains retained. The final receipt fixes that limitation.

Retained performance evidence includes `ringwear-final-csr-drape-103e6f01.json` with raw frame/round timings and source hashes, its `.log`, `ringwear-final-csr-drape-summary.json`, and `csr-drape-focused-validation.json`. The candidate capture began on a dirty `103e6f01` checkout; its 1,608-file source/package snapshot before imports was `da59214f9612e7f56c9a67d08662c3a912899b1e41b9705f4606a98758bb58b4`. The compared pose-module hashes were checked again at completion. Selected module SHA-256 values are:

- `src/ringwear.js`: `d06d6ec191878b9eb4589a526033ef8bdc3e8c75c5468799c2dc24c1d79df6e1`.
- `src/cloth-shell.js`: `79f10cd8ffe45a3cfe2683a2eda8bea4e83985afc6495a19247c5bfe1ae08f82`.

These measured shell and ringwear module hashes match `327f84cd` and later compiler candidate `41c21740`. The sweep hash in this first comparison is the pre-compiler implementation. The later full local qualification and complete served-manifest comparison have their own receipts above. Neither module continuity nor those checks establishes a native FPS improvement.

### Bounded traversal compiler: `41c21740`

The later source commit is `41c21740b1174326e59d9422939f24ea1bdcf563`, tree `6b0c4db0b6187b606a918f4d8f280c3569e6b38b`. Its sweep implementation SHA-256 is `469c38187a4906017e525b7206b67cd46ff69061444065b84f7de649a85da06d`. This is a new runtime change after the full `327f84cd` suite; those earlier 6,585-test/252-booking receipts do not qualify it automatically.

A counted comparison found that 94.36–96.03% of leaf pairs reached in the five original-rig sequences were already rejected by the existing shared-weld guard. Those counts motivated a bounded compiler for disjoint diagonal BVH subtrees with at most 16 leaves. It records the original oriented traversal while omitting only leaf pairs that this immutable guard always rejects, and branches containing only such leaves. Surviving ancestor interval predicates retain their original order. Surviving feature/root tests, contact corrections, arithmetic and paired traversal remain unchanged. This differs from the earlier unsuccessful common-weld subtree scan: the new program avoids repeated generic topology scanning during traversal.

Representative and index topology must remain immutable for the hierarchy lifetime. Current production factories satisfy that contract; a future topology edit must rebuild the solver. Compilation occurs lazily when the first finite-tick sweep is created, and can recur after existing nonfinite/reduced/nonextended paths clear the sweep. Unsupported topology or an entry-budget overflow falls back to the original recursion. The **1 MiB limit covers added typed start/end/code buffers**, not total or peak compiler memory; temporary arrays and JavaScript spare capacity are excluded.

The unchanged isolated candidate retained **362 exact full-pose/contact outputs**, zero mismatches, across eight original rigs. Five alternating measured rounds produced 830 full-pose samples per source; **24 of 25 round means improved**. The reference here is the selected CSR/drape source, rather than the older original baseline. These reductions must not be added to the earlier percentages or relabeled as a matched combined-baseline result.

| Scene | Selected CSR/drape mean → compiler mean | Mean reduction | Selected p95 → compiler p95 |
|---|---:|---:|---:|
| Standing / movement / guard / strikes | 56.763 → 53.244 ms | 6.20% | 106.898 → 95.345 ms |
| Paired Slam | 51.878 → 49.305 ms | 4.96% | 68.152 → 65.440 ms |
| Rear hold | 42.663 → 40.902 ms | 4.13% | 49.676 → 51.136 ms |
| Small/large Powerbomb | 63.909 → 60.860 ms | 4.77% | 162.757 → 140.329 ms |
| Large-rig Slam | 47.385 → 45.529 ms | 3.92% | 72.570 → 70.521 ms |

**Rear-hold p95 worsened by 2.94%, and one rear-hold round mean worsened by 0.81%.** Self-sweep means improved by 8.24–12.30%, but that phase can include a static-shell refit and must not be added to shell time. These are executor CPU observations, with no renderer, native FPS or input responsiveness acceptance claim.

Separate constructor measurements found **1.580–6.407 ms added median construction cost per garment reconstruction** and **286,344–419,628 persistent bytes per garment**. The retained samples include a 59.484 ms candidate constructor outlier for Dale. Peak memory was not measured. The portable suite contains nine passing cases, including fixed baseline outputs, oriented callbacks, pair/self lifecycle, unsupported topology fallback and a valid 8,192-face construction-only entry-overflow test.

The committed integration passed 58 targeted cloth/garment/contact tests and 25 input/metrics tests with no failures or skips, plus the edge build/dry-run. The exact committed source also passed a fresh 362-pose/contact comparison with zero mismatches (43,130 ms), byte-verified local asset inventory (1,233 ms), modern-boundary check (290 ms) and five actual-client room-input checks (7,080 ms). All wrappers retained the same clean revision/tree before and after. The build/dry-run took 10,721 ms. Its local build identity is `56ac2139ee6ddb4ef27dc749`, with `/assets/index-CBkZp0Fp.js`, 248 static files / 130,144,739 bytes, and 246 offline entries / 130,053,541 bytes. These local build receipts do not assert remote delivery. A full test-suite rerun, native performance A/B and physical-phone acceptance are separate open gates.

A future WebAssembly experiment should batch the complete scalar `constraints(...).project()` boundary so language crossings and buffer copies do not erase savings. Preserve finite f64 evaluation order, Float32 write boundaries, predicates and correction order, and retain complete JavaScript fallback. NaN/min/max/sign behavior and exponentiation compatibility need explicit equivalence checks. No WebAssembly implementation or timing result is included in this batch.

### Rejected experiments

Fewer operations or a smaller loop does not by itself establish faster execution. The rejected source snapshots, correctness checks and raw timings remain in the performance evidence bundle.

| Experiment | Reason excluded from the selected runtime |
|---|---|
| Grouped skin-matrix influences | Preparation median became slower in all five sequences; contact preparation was restored to exact baseline. |
| Lazy shell relation cache | The combined collision candidate slowed all five medians; isolated shell median rose from 21.52 to 24.52 ms on the active sequence. |
| Iterative sweep traversal and repeated-endpoint refit reuse | Exact output and traversal checks passed, but the isolated comparison did not establish a material full-pose improvement. |
| Swept-union AABB prefilter | Active-sequence mean rose from 64.57 to 66.11 ms against drape-only; its extra refit/storage work was not justified. |
| Common-weld subtree pruning and paired representative-guard removal | No standalone full-pose gain across the two compared sequences; its incremental benefit alongside CSR was inconsistent. |
| Reusing leaf bounds for point/face separation | Only about 0.6–1.2% change in full-pose mean across two sequences; no material benefit established. |

The raw index-read-order test added for the rejected iterative sweep is retained beside that isolated experiment, outside the repository test suite. Those rejected sweep variants are excluded. The later bounded traversal compiler below is a different algorithm; the repository's existing CCD behavior tests remain. `optimization-experiment-ledger.md` records the full selection history, including unsuccessful experiments.

### Reproducing the comparison

The equivalence harness uses the original rigs, ordinary motion and complete existing cloth/contact passes. Acceptance of an optimization requires unchanged geometry/contact outputs plus a separately recorded quiet timing comparison. Do not reduce solver passes, change contact ordering, lower detail, alter motion, or disable collision paths to improve its result.

```sh
# tools/benchmark-ringwear-equivalence.mjs
node tools/benchmark-ringwear-equivalence.mjs \
  --baseline=/absolute/path/to/unchanged/source \
  --baseline-revision=103e6f01bd475c9401825e9509c742c6585db7ce \
  --output=/absolute/path/to/comparison.json --rounds=5
```

The profiling helper retains an explicit warmed window and source digests alongside a Node CPU profile. Sampling is diagnostic, while alternating unprofiled baseline/candidate rounds provide the timing comparison. Avoid competing geometry tests, builds or renderers during that interval. Record the actual Node version, baseline and candidate file digests, scene counts, warmup, repetitions and rejected experiments.

## Retained software-renderer diagnostic

The actual full-quality Training profiler used the candidate's built page at 1512 × 718 CSS pixels and a 3024 × 1436 buffer, with High detail and normal motion. **The overall Playwright run failed its 180-second deadline** (183.525 seconds reported); the retained 17.616-second standing and 65.510-second six-tap CPU windows are partial diagnostics, not a passing browser or performance test. All 27 observed JavaScript responses matched the local build and the 12 watched runtime hashes remained unchanged during capture. The snapshot predates the final capture-lifecycle and adapter-label refinements.

The six-tap profile attributed 98.607% of its sampled self time to V8's unassigned `(program)` category. That category must not be relabeled as GPU time. Separately, the public elapsed-query readout showed approximately 5.9-second GPU-command durations, and the browser logged four ReadPixels stall warnings despite zero trace screencast frames or DOM snapshots. The actual Linux launch arguments selected SwiftShader; an older raw receipt field incorrectly described only the explicit environment flag. The retained assessment records that metadata limitation without rewriting the raw artifact.

Among named JavaScript, actor/cloth work dominated. The public HUD phase averaged about 1.4 ms in this diagnostic population, which does not justify promising a large FPS improvement from a HUD rewrite. None of these software-renderer timings establish the native M2 bottleneck. The later matching-configuration native observations above remain limited; controlled repeated comparison and endurance are still needed.

## Continuing the Mac qualification

1. Establish the exact deployed source and delivered asset identity, including service-worker update state. A successful main build alone does not identify an existing open tab.
2. Recreate the observed route, wrestlers, venue, camera, graphics, motion, sound and canvas dimensions through ordinary UI. Retain the settings actually read.
3. Reset the stats window and collect comparable active segments with ordinary inputs. Retain timestamps, pauses, focus changes, failed captures and errors.
4. Compare presentation intervals, CPU phase cost, complete draw workload and available GPU timings. Report unavailable fields and adverse observations directly.
5. Keep detailed loopback-only diagnostics on their existing authorized local host and explicit opt-in. The public HUD does not expose private match state or replace the exact-candidate engineering receipt.

The finite [engineering contract](TESTING.md#engineering-acceptance-before-user-testing) still requires the named F00–F10 stages, original freeze recovery, active endurance/rematches, eligible input-latency evidence, all mode/venue paths, physical devices, rooms/WAN and visual review. A component pass, a quiet CPU improvement or one native Training route does not close those gates or establish an overall stability percentage.

## Primary API references

- [Khronos WebGL elapsed-query extension](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) defines asynchronous availability and disjoint handling.
- [Khronos renderer-info extension](https://registry.khronos.org/webgl/extensions/WEBGL_debug_renderer_info/) defines the optional driver label. A blocked or unavailable label remains unavailable; the app neither infers a backend nor changes quality from the label.
- [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer) documents `info` and manual reset across multiple renders.
- [Cloudflare version metadata](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/) defines the Worker version ID and creation timestamp.

## Next algorithm investigation

The next measured target is the swept-cloth candidate generator in `src/cloth-sweep.js`. In the current `327f84cd` control, movement/guard/strikes averaged 54.708 ms per complete two-actor pose, with 29.085 ms in self-sweep and 16.744 ms in shell calls. Those phase durations overlap and must not be added. These are executor CPU measurements; native nested-function attribution remains unverified.

First count node visits, leaf pairs, topology rejections, feature/root tests and accepted contacts, separately for self and paired passes. Keep counting instrumentation out of timing comparisons. Each sweep pass freezes its proposal and accumulates corrections before applying them; a tighter conservative candidate generator may therefore preserve the original leaf/feature accumulation order. It must retain collision coverage, output bytes, tolerances, solver passes, rewinds and same-tick behavior. Construction and sorting costs belong in its measured budget. The static shell modifies positions during traversal and cannot be substituted into the same design without a separate proof.

Whole-phase reuse needs an equality-hit census over every input and contact-history dependency before implementation. Existing `poseTick` and quiet-cloth paths already remove some work. Guarding, breathing and interpolation can change geometry even when a wrestler appears stationary. The current drape/preparation/normal-finishing phases are individually small; additional scalar caches cannot plausibly recover most of the measured pose cost.

Thread separation is a distinct responsiveness investigation. The 8 ms input-service timer and synchronous Arena draw share the main thread; changing timer frequency cannot preempt that draw. Online authority already runs in Cloudflare. A crowd/arena AI Worker does not remove browser garment work. A browser-worker presentation prototype would require explicit asset, texture, resize, recovery and input boundaries while retaining all visible features: `buildActor()` currently omits hair-filament construction when `document` is absent. Moving the same expensive solver does not itself increase its throughput. No renderer/worker migration or new AI scope is implemented by this investigation.

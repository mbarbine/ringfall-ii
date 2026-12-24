<!-- docs/PERFORMANCE-PROFILING.md -->
# Full-quality performance investigation

The December 24 investigation starts from main `103e6f01bd475c9401825e9509c742c6585db7ce`. Michael identified the connected Mac as an **M2**. The objective is smoother presentation with the existing graphics, drawing-buffer dimensions, motion, collision coverage and fixed 60 Hz authority preserved. Optimization measurements and engineering acceptance remain separate.

## Observed problem

The controlled native-browser route was Training camp → Ten kicks, Chad versus Dale, **FRWF Arena** (`dome`), Auto camera, High detail, normal motion and entrances off. The canvas was **1512 × 718 CSS pixels / 3024 × 1436 drawing-buffer pixels**. Retained rolling samples showed **16–17 fps**, **58.0–64.3 ms mean frame intervals**, and **88–109 ms p95 intervals**. These observations establish choppy presentation in this case; they do not identify the responsible CPU, GPU, driver or compositor stage.

The observed page referenced `/assets/index-D2H6uYYv.js`. Its `/api/release` response identified Worker version `068c2619-d2a2-4ecd-b71a-20865e5c803c`; the successful GitHub check for `103e6f01` instead reported version `85ca8f82-96f9-4fb2-8c39-b146a8ca5f1a`. A subsequent read-only Cloudflare dashboard observation identifies `068c2619` as **Manually deployed / Wrangler, at 100% traffic**, created at 19:55:59 UTC. Its exact source commit remains unresolved. The endpoint's existing `builtAt` field is `CF_VERSION_METADATA.timestamp`, the Worker version creation time, not an independently measured build-completion timestamp. Timing proximity does not establish source identity.

A fresh local frontend build verified **2,073 source/asset Git blobs** against `103e6f01`. Its complete `pwa-assets.json` matches the served manifest: build **`b3c29d93c70d588ba26b0e7f`**, **245 asset entries / 130,044,975 bytes**, and identical declared SHA-256 values for every entry, including the observed page script. This corroborates the frontend baseline. It compares manifest declarations; it does not independently retrieve every served file or attest the manually deployed edge Worker's source.

Chrome's graphics-acceleration setting and actual adapter/backend were not attested. The Browser connection rejected `chrome://gpu`; no internal-page workaround was used. User-reported M2 hardware does not itself attest the browser backend.

`dome` means **FRWF Arena**, while `turkey_dome` means **Turkey Dome**. The hidden general pace label is not the Ten kicks rate: reviewed source selects `timing?.pace ?? 1` for ordinary Training after explicitly named teaching overrides, none of which apply to this drill. Actual authority progress still needs measurement on the identified candidate.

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

The selected changes are confined to `src/cloth-shell.js` and `src/ringwear.js`. The shell solver builds a compact vertex-to-face incidence table once, then marks raw shared-vertex neighbors as visited before scanning their grid entries. The original narrow-phase test always returns without a correction for those pairs. Grid membership, the order of surviving pairs, correction arithmetic, refits, retries, rollback and solver passes remain intact. Vertices with more than 64 incidences retain the original checks, bounding pre-stamp work at 192 writes per face. This is raw vertex adjacency: sharing a welded representative alone does not remove a candidate.

The drape change retains immutable normalized cut coordinates and repeated factors in Float64 arrays, with a one-byte panel flag. It preserves JavaScript precision, arithmetic ordering and the original Float32 output boundaries. Every garment vertex and normal update remains present. No sweep, contact-preparation or fold algorithm change is retained.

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

These identify the measured modules; they do not identify a later deployment or replace the frontend/Worker source checks above.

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

The raw index-read-order test added for the rejected iterative sweep is retained beside that isolated experiment, outside the repository test suite. No sweep optimization is shipped in this batch; the repository's existing CCD behavior tests remain. `optimization-experiment-ledger.md` records the full selection history, including unsuccessful experiments.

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

Among named JavaScript, actor/cloth work dominated. The public HUD phase averaged about 1.4 ms in this diagnostic population, which does not justify promising a large FPS improvement from a HUD rewrite. None of these software-renderer timings establish the native M2 bottleneck. Matched native measurements are still needed.

## Matching the Mac follow-up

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

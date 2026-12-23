# Native rendering attribution — December 23, 2026

**Disposition:** this pass identifies long browser-native graphics readback waits in the retained **SwiftShader/software-compositor diagnostic**. It does not establish the cause of the owner's native-device freeze, improve runtime performance, pass the existing ownership journeys, close an F00–F10 batch or authorize release. Both executed diagnostic commands retain their original nonzero exit status. The final reusable tool has focused component validation; its final source was not rerun in a browser.

## Exact source and environment

The isolated sparse worktree was pinned to authenticated merged main [`e25e8366b48fe5c63b68a70d9bfbb6ffe2700ee5`](https://github.com/mbarbine/plathorm-FRWF-2/commit/e25e8366b48fe5c63b68a70d9bfbb6ffe2700ee5), tree `a96d7e5d747367b6fd5d6630f464c03fa1806b6c`. The tool recorded 1,785 runtime/build/public input paths with aggregate SHA-256 `cbdb3947d7bed62789401468b39e69e38dc2e834c00d3beddd8ae087362bdaec`. Runtime inputs were clean. The second capture's before/after digest matches. The first stopped before its final source check, so no end-of-run identity assertion is inferred for that attempt.

The checkout intentionally excludes historical documentation artifacts and the heritage submodule. This is a runtime/build diagnostic, not a complete repository-restoration receipt. Existing dependencies were shared read-only; no dependency installation ran during measurement. A clean baseline production build exited 0, with Vite's existing large-chunk advisory. The diagnostic matched all 29 observed local scripts, styles and the entry HTML to the corresponding local `dist` bytes. Those served-output matches and the build command are distinct evidence.

Both runs used Node **24.24.0**, Chromium **158.0.8127.0**, ANGLE/SwiftShader and software composition. They entered the ordinary **Training camp → Ten kicks** launcher with Chad/Dale in the Dome through public controls:

- High detail (`cinema`), normal motion, 1× pace and unchanged timing dials.
- **1280 × 800 CSS viewport**, device scale factor 1, **1600 × 1000 drawing buffer**, renderer pixel ratio 1.25 and quality cap 2.
- Shadows enabled; the actual shadow framebuffer viewport was **2048 × 2048**.
- No screenshots, video, V8 stack profiler, gameplay input during the quiet interval, forced `gl.finish`, `readPixels`, GPU queries, rAF replacement, injected frames or state/clock writes from the diagnostic.

Tracing, bounded WebGL wrappers and opt-in gameplay evidence introduce observation overhead. These runs are not an FPS benchmark. No competing graphics/native suite or production build ran during the capture interval.

## Preserved command outcomes

Raw captures remain outside the repository. The exact original report paths are:

| Attempt | Raw report | Outcome |
|---|---|---|
| Initial category enumeration | `/workspace/scratch/c03c8771121c/render-attribution-e25e/report.json` | **Exit 1.** Chromium returned an empty `Tracing.getCategories` inventory. The initial harness rejected that inventory before starting a trace. It entered the unchanged-quality ready state and closed its browser/preview. No trace or performance result is inferred. |
| Explicit standard categories | `/workspace/scratch/c03c8771121c/render-attribution-e25e-explicit/report.json` | **Exit 1.** The native trace and WebGL receipts completed, but the original harness treated the static preview's unavailable `/api/fight-lab` response, HTTP 404, as an asset failure. The receipt remains failed. Browser and preview closed successfully. |

The first command started at `2026-12-23T19:30:27.008Z` and finished at `19:30:53.101Z`; the second ran from `19:31:17.963Z` to `19:32:02.931Z`. The source harness hashes were respectively `9efab20f75cc6ae19c4a50d644820b18a519c546fc8799046d45ebc468a15602` and `a64d369840f341660d02135801a6988356af84236a7a9abd0b37f5a146b5d843`. The second's exact executed harness is retained as `capture-harness.mjs`, verified against its recorded hash.

Both commands used the same arguments below except for their output directory. The tool owns its static preview so that preview and browser share one process/network environment:

```sh
# tools/render-attribution.mjs
node tools/render-attribution.mjs --serve \
  --revision e25e8366b48fe5c63b68a70d9bfbb6ffe2700ee5 \
  --chromium-path /workspace/scratch/19442b8e3e12/browser-runtime/tmp/chromium \
  --output /workspace/scratch/c03c8771121c/render-attribution-e25e-explicit
```

The capture's runtime source was the baseline, before the concurrent PWA changes. These measurements are not attributed to a later PWA candidate.

## What the native trace establishes

The second run retained a **12,329,039-byte** JSON trace with SHA-256 `fd51b0a8c90b3b710a75af8bf12b2e0c01d481c532972801c8756544a351e820`. CDP reported `dataLossOccurred: false`. The raw file contains **49,076 events**. Its exact in-page capture markers delimit **12,923.151 ms**. The Node quiet timer measured **12,006.307 ms**; the later page stop command waited for the page to respond, so these intervals are intentionally not equated.

| Process/thread and event | Count | Inclusive wall duration | Recorded thread duration | Largest wall span |
|---|---:|---:|---:|---:|
| Renderer main: `GLES2::ReadPixels` | 8 | 12,675.900 ms | 7.794 ms | 1,637.679 ms |
| Renderer main: `ImplementationBase::WaitForCmd` | 8 | 12,670.016 ms | 1.906 ms | 1,637.206 ms |
| Renderer main: `CommandBufferHelper::Finish` | 8 | 12,670.000 ms | 1.899 ms | 1,637.205 ms |
| Renderer main: `FireAnimationFrame` | 8 | 217.313 ms | 207.051 ms | 34.918 ms |
| Graphics main: `CommandBuffer::Flush` | 57 | 12,676.281 ms | 34.031 ms | 1,636.683 ms |
| Viz compositor: `DisplayScheduler::DrawAndSwap` | 8 | 39.054 ms | 37.381 ms | 6.567 ms |

**These rows overlap and must not be summed.** The readback, finish and wait spans nest on the renderer main thread, beneath `LayerTreeHost::DoUpdateLayers`. Graphics-main spans describe a different concurrent thread. Recorded thread duration comes from each complete event's `tdur`; it is separate from wall duration and from the earlier process-wide CPU counters. The final summarizer never treats missing thread time as zero or prorates it for a clipped span. Chromium's [trace interpretation documentation](https://www.chromium.org/developers/how-tos/trace-event-profiling-tool/trace-event-reading/) explains the distinction between duration, thread duration and nested events; Perfetto documents the [Chrome JSON trace format](https://perfetto.dev/docs/getting-started/other-formats).

The eight native readbacks occupy approximately **98.09% of this marker window**. Their very small recorded renderer-thread time and long nested command waits establish that the main thread was blocked waiting on graphics completion in this configuration. These are browser-native readbacks; the diagnostic did not request screenshots or call `readPixels`/`finish`. The underlying software graphics work is still not attributed to a specific shader, buffer resolve or raster stage. The trace does not provide native-GPU or physical-device evidence and does not prove that this is the owner's reported freeze.

The larger before/after evidence-snapshot bracket was **19,577.300 ms** and included trace setup/transfer. Across that larger bracket authority advanced 86 ticks, gameplay recorded 12 submitted frames and Three's renderer counter advanced 24 passes. Those counters cannot be divided by the quiet interval or used to pass an expired ownership/recovery deadline.

## Actual graphics workload and the last-pass counter limitation

The bounded WebGL observer recorded **1,814 native draw submissions**, no dropped observations and 40 captured program definitions. Only a subset of those programs was used inside the capture window. It retained the exact shader inputs, program IDs, framebuffer IDs, draw methods, viewport, instancing-weighted element counts and JavaScript submission times.

| Observed target | Native draw calls | Submitted indices/vertices, including instances | Viewport |
|---|---:|---:|---|
| Default framebuffer; program 37 contains the cinema depth-diffusion shader | 8 | 48 | 1600 × 1000 |
| Scene framebuffer 44 | 1,694 | 15,252,192 | 1600 × 1000 |
| Depth-material framebuffer 46 | 112 | 3,008,400 | 2048 × 2048 |

The target descriptions follow the captured shader definitions and the render sequence in [the cinema pass](../../src/cinema.js) and [arena setup/presentation](../../src/arena.js). They are source-linked workload identification, not per-shader execution-cost measurements. In particular, many calls or submitted elements do not establish which shader is expensive.

[Arena evidence](../../src/arena-evidence.js) currently reads Three's `renderer.info.render.calls` and `triangles` after presentation. Cinema renders the scene to an HDR target and then renders the final fullscreen quad. With Three's automatic per-render reset, the retained ready-state snapshot reports **one call and two triangles**, describing the final quad rather than the entire scene/shadow workload. The new diagnostic observes all native draw entry points, including instanced calls and offscreen framebuffer passes, so its counts do not have that last-pass limitation. The production renderer and evidence API were not changed in this pass.

## Reusable tool validation and remaining work

[The diagnostic](../../tools/render-attribution.mjs) requires an exact revision, clean runtime/build inputs, a loopback origin and an explicit bounded output capture. Its quiet interval is capped at 20 seconds, the total diagnostic budget at 180 seconds, the trace buffer at 16 MiB and the raw trace output at 64 MiB. WebGL metadata and draw observations have explicit caps, and any dropped observation fails diagnostic completeness. The source guard checks the runtime digest again after capture. It never changes the existing browser acceptance cases or their deadlines.

After the captures, the reusable tool was corrected to request standard trace categories even when the browser's category inventory is empty. Same-origin `/api` failures are now retained separately and printed as unavailable service evidence; failed assets, foreign-origin requests, runtime faults, data loss and observer truncation still prevent complete collection. This separation is specific to a render diagnostic and does not waive API acceptance. The summarizer also gained the explicit recorded-thread-time accounting described above.

**Nine focused tests passed, zero failed/skipped**, using `node --test tools/tests/render-attribution.test.mjs`; `node --check tools/render-attribution.mjs` exited 0. The tests exercise exact-source/loopback bounds, nested-span accounting, incomplete/async records, missing/duplicate markers, thread-time clipping, API/asset classification, transparent GL calls/restoration, the 100,000-draw observation cap and absent WebGL2 behavior. These are diagnostic component checks, not gameplay tests.

The final analysis/tool source has SHA-256 `86461dc8dea372807be4f0af879f2866421569601953f9b88c4c32d7e49ca243`, differing from the captured harness. `analysis.json` and `analysis-trace-summary.json` record an offline reanalysis of the retained raw trace with that source; the original `report.json` and `trace-summary.json` are unchanged. No new browser run is claimed for the final source.

Next qualification remains a matched run on an actual native GPU, preserving all graphics and animation settings, followed by the original Training/Open Gym ownership journeys with their unchanged recovery deadlines. A rendering change needs evidence that identifies its cost and verifies visual equivalence. This pass deliberately makes no rendering optimization or simulation-clock adjustment from a software-backend trace alone.

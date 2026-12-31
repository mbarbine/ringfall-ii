# Performance measurements

Use independent clean checkouts, the same installed browser and device and the appropriate package lock. Build each in its own root. Record full SHA, tree, runtime, browser, adapter, viewport, thermal and power conditions where known. Run samples sequentially without the native training or qualification workloads. Repeated timings include run-to-run variance. Do not combine browser emulation with physical-phone results.

## Measurement plan

```sh
umask 077
PRIVATE=$(mktemp -d)
REV=$(git rev-parse HEAD)
npm run build
npm run renaissance:endurance -- --root "$BASE" --mode benchmark --quality auto --out "$PRIVATE/prior"
npm run renaissance:endurance -- --root . --mode benchmark --quality auto --out "$PRIVATE/current"
npm run renaissance:endurance -- --root . --mode responsiveness --quality auto --out "$PRIVATE/ready"
npm run renaissance:render -- --root . --revision "$REV" --out "$PRIVATE/paired"
npm run renaissance:endurance -- --root . --mode combat --quality auto --out "$PRIVATE/combat"
FRWF_BRAWL_OUT="$PRIVATE/brawl" npx playwright test tests/browser/multiplayer-input.spec.js -g 'ten-minute uninterrupted'
npm run renaissance:endurance -- --root . --mode rematch --quality auto --out "$PRIVATE/return"
```

`BASE` identifies the separately built original checkout. Set `FRWF_CHROMIUM` to the selected Chromium executable when using an installed browser. Use the real local Worker for the private room. The browser suite builds its own copy before starting the Worker. No production address or credentials are needed.

| Sample | Workload | How to interpret it |
| --- | --- | --- |
| Original / current desk | 960 × 540 at DPR 1. Chad and Dale in the dome. Same quality selection and keyboard sequence, normal booker seeds, entrances and auto replay off. At least 30 active seconds | Time to the first observed running tick includes card preparation. The seeds, CPU reactions and browser schedules can differ. Use paired Render Lab runs for fixed-frame comparison |
| [Render Lab](GRAPHICS.md) | Full arena, fixed seed, same simulation, both rendering orders at each of two resolutions | Check authority, draws, triangles, actual dimensions and hardware before interpreting comparisons. A WebGPU request can be unavailable. Separate untimed stills from timings |
| Ready strikes | Repeated ordinary keyboard Punch and Kick presses at normal pace, after recovery with sufficient reserve | The [latency ledger](../../tools/renaissance/latency.mjs) targets 120 distinct eligible presses. F01 requires at least 100 at 60 Hz. Count each card, press and instance once. Keep the measured start when a pose is missing and report missing submissions separately |
| Combat | Five-minute Iron Man cards. At least 600 active seconds and 36,000 total authority ticks | This tests prolonged local play across regulation cards. Count rematches separately |
| Private Brawl | Two local keyboard clients, one v4 Worker match and live samples in both views. At least 600 seconds and 36,000 additional ticks per seat | Untimed format with light sparring, guarding and retreat to avoid an early ten-count. Any interruption, lost peer, new card, clock reversal, missing presentation, error or five-second gap fails the run. No WAN claim |
| Rematch | At least 1,800 active seconds using ordinary 60-second sprints and the real Rematch control | Excludes result and menu time. Compare fresh per-card traces, gaps and action starts. Report heap series, growth and sustained trend. A fluctuating heap alone cannot establish a leak or its absence |

## Budgets and failure policy

Target 60 Hz fixed authority. The initial Balanced desktop target on an M2-class machine is 60 FPS, nominally 16.67 ms per frame. The mobile target is sustained 30 FPS or better on each supported physical device. Input-to-start p95 should stay at or below 100 ms. Normal simulation needs rendering headroom. Stop for uncaught errors, freezes, loss of input ownership, unbounded backlogs or unreconciled state. The five-second progress timeout detects large stalls. It is not a frame-time budget.

Report mixed input latency and the immediate ready-strike subset independently. A committed pair, a held reservation or a legal queue can delay an action. A network observation includes receipt delivery. An action stamp, visible pose submission and actual light on a display are different boundaries. A rolling p95 peak is the worst observed window statistic. Frame averages do not measure tail latency. A sample with no visible press or unavailable timing has no value for that metric. Do not coerce it to zero.

The [evidence desk](QUALIFICATION-MATRIX.md) accepts only measurements on its exact revision. Open a separate desk on the original checkout or retain the original output as a detached baseline. Raw profiles and per-frame browser observations remain private. Actual results, missing hardware, known limitations and release decisions belong to the [execution record](EXECUTION-LEDGER.md).

## Desktop profiles and first measurements

Use `node tools/renaissance/profile.mjs --root "$CLEAN_BUILD" --revision "$REV" --out "$PRIVATE/profile" --maps` after a regular production build. The diagnostic compares independent ordinary, evidence, tracked and polled matches in both orders. CPU sampling, WebGL observation and in-game phase counters each have their own window. Add `--series cpu`, `--series graphics` or `--series timing` for a subset. The browser receives the local build. Stack attribution requires a byte match against an in-memory mapped build. Timing samples include setup, idle and VM work. Do not attribute every difference to instrumentation or infer the cost of one function from an inclusive sample count.

Observed on Apple M2 Pro, macOS arm64, headless Chrome 159.0.8154.113 with hardware-backed ANGLE Metal. Node 24.24.0. No thermal or battery reading. Each row is independent.

| Revision and workload | Frames and pacing | Additional observations |
| --- | --- | --- |
| `884073e25a53d8befb68b9af8e20600486beaa93` ordinary Auto benchmark with measurements | 34.10 FPS over 1,818 ticks, worst rolling p95 89.0 ms, longest gap 410.3 ms | First playable after 4,317.6 ms |
| `8accce81bcd976b6c431a1d957f4c43973a7ea0f` same benchmark | 33.77 FPS over 1,812 ticks, worst rolling p95 79.0 ms, longest gap 296.2 ms | First playable after 1,458.0 ms. Eleven immediate eligible strikes gave p95 32.8 ms. Mixed queue p95 204.9 ms |
| `7fbe7fbddd451755e7b25cbc37cc1234ecca2d02` uninstrumented game, two keyboard timing windows | 34.76 and 32.49 callbacks/s, p95 53.2 and 76.7 ms | Separate stats window p95 simulation 0.6 ms, arena 39.4 ms, HUD 0.6 ms, GPU 14.8 ms over 31 GPU samples |

The benchmark starts and action histories vary. Neither speedup nor a persistent regression is established. The desk misses 60 FPS. The separate CPU profile mapped 4,016 of 4,168 leaf samples over 5.80 s. Cloth sweep, shell, contact and folds accounted for 1,366, 1,234, 621 and 263 samples respectively, **83.6% of all samples**. There was one invalid gap and the maximum reported sample gap was 207 ms. Prioritize collision work and repeat a whole match before drawing conclusions. The profiling tool was external to the observed revision. Harness SHA-256 `74afdc0e73880f50105da1ac9339ccbd83b1143cefb07ab5f842bac440328fbd`, profile `11b56f2fd356948ac31b6c621952df9338e06e06bbb015335b8f51acce17a75c`.

### Paired Arena

On `8accce81bcd976b6c431a1d957f4c43973a7ea0f` all four comparisons held on an unmatched native color conversion draw. On `7fbe7fbddd451755e7b25cbc37cc1234ecca2d02` run `node tools/renaissance/render.mjs --root . --revision "$REV" --out "$PRIVATE/render" --require-hardware`. All four order/size comparisons matched authority and submissions with four samples per pixel on both hardware adapters. Twelve captured frames cover opening, resolution and aftermath. Render report SHA-256 `10fa151c44c7902c14ec871e0a796de53008042c5b90c0b54856c3a4bfa5e838`.

| Pixels | First backend | Draws / triangles | WebGL p95 frame / CPU / GPU (ms) | WebGPU p95 frame / CPU / GPU (ms) |
| --- | --- | --- | --- | --- |
| 960 × 540 | WebGL | 234 / 506,536 | 16.7 / 9.4 / 7.81 | 16.7 / 9.7 / 4.92 |
| 960 × 540 | WebGPU | 234 / 506,536 | 16.7 / 9.0 / 7.65 | 16.8 / 10.0 / 4.98 |
| 1280 × 720 | WebGPU | 202 / 497,408 | 16.7 / 9.1 / 9.45 | 16.7 / 9.8 / 10.42 |
| 1280 × 720 | WebGL | 202 / 497,408 | 16.7 / 9.2 / 9.25 | 16.7 / 9.9 / 6.49 |

The paired fixture replays fixed Dome poses with 120 measured samples per backend per run. GPU times come from the respective backend queries. One endpoint varies strongly with order. This is evidence of working hardware paths, with no inference of universal speed, visual equivalence or full-match readiness.

### Local screen detail

Use `npm run renaissance:render -- --root . --revision "$REV" --out "$PRIVATE/stills" --stills-only` for a quick visual regression check. A still-only result is always untimed and incomplete. Omit `--stills-only` for two orders at both resolutions plus the separate captures. A complete run now requires the paired detail report. Both paths check all twelve PNG identities, phase, dimensions, digest and authoritative tick again before decoding locally in an offline context.

The `paired-screen-detail-v1` check looks for a patch that became flat in the WebGPU view. It compares luma deviation, two-axis edge energy, cross-correlation and mean absolute RGB difference without realigning the images. The tile side is 1/40 of the width. The search spans the middle 56% in X and 12–91% in Y. At least two adjacent or three separate affected tiles hold the comparison for inspection. Sparse partial alpha is measured against a common black backing. An empty frame, zero-alpha pixel, or over 0.5% partially transparent pixels invalidates this opaque fixture. A change outside that window, a different texture with similar detail, or equal defects in both views could escape detection. Read the source images for identity and pose.

On `7fbe7fbddd451755e7b25cbc37cc1234ecca2d02`, the original hardware captures had lost 13/19/7 tiles at 960 and 12/11/7 at 1280 in opening, resolution and follow-through order. Matching draws had missed two missing gear designs. On `606b521be2f584bdb7ce77466964678aa41063f4` the same checks found zero lost tiles across all six pairs. At tick 12, 960 × 540, the mean absolute RGB channel difference fell from 2.2459 to 0.6013 on a 0–255 scale. The shirt print and both sets of leg bands were visible in the renewed native image. Hair, floor and spectator shading remain distinct. This covers one booked pair and poses at ticks 0, 12 and 36. It does not sign off the remaining combinations, camera motion, timing or quality.

### Attributing a long draw

Use a clean build in the candidate checkout. Collect an ordinary benchmark first. Start another run with `node tools/renaissance/endurance.mjs --mode benchmark --quality cinema --draw-timing --out "$PRIVATE/draw-cinema"` and repeat in Performance with a new output directory. Record the hardware, browser, seed and authority ticks. The diagnostic adds clock reads and makes comparisons across different fights observational.

Every run retains each card's `peakGaps` in milliseconds. The five-second stop uses the same maximum over the gameplay clock, completed frame gaps, four heartbeat channels and authority and render progress. The components can peak at different times. A large input heartbeat gap on its own does not identify a slow renderer.

With `--draw-timing` the loopback page also enables `drawTiming=1` alongside `gameplayEvidence=1`. On current two-wrestler local play the observer keeps the eight longest gaps between draw completions, the longest draw and the peak of each stage. Each sample accounts for the interval before the current draw, CPU wall time through the nine arena stages and the short tail back to the caller. Suspension clears the gap origin. A new card clears all peaks. Interpret the gap before the draw as an aggregate that may include scheduling, input, simulation and other work. Submission can include driver waits. Renderer calls and triangles describe the final renderer counters, which may cover just one pass. GPU execution time requires the separate GPU profiler.

The JSON contains bounded action and camera observations. Raw commands, names, replay payloads and scene objects are excluded. No multiplayer or archived renderer is instrumented. Incomplete samples hold the diagnostic run. Do not extrapolate an instrumented benchmark to the complete endurance or hardware matrix.

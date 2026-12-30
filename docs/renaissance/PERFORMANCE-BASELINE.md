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

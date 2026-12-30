# Independent Arena measurements

Two local observers exercise the original game. They work on clean checkouts and write to new directories outside Git. Neither tool changes the simulation, poses, quality settings in a saved profile or a published build. They run in isolated Chromium contexts without a public listener.

## Before capture

Use the pinned dependencies in both checkouts. Build the revision for profiling with `npm run build`. Use Playwright Chromium or set `FRWF_CHROMIUM` to a local Chromium executable. Keep other workloads stopped for timing comparisons. A software adapter is suitable for functional checks. It supplies no physical GPU measurement.

```sh
umask 077
PRIVATE=$(mktemp -d)
REV=$(git rev-parse HEAD)
node --test tests/renaissance-build.test.js tests/renaissance-comparison.test.js tests/renaissance-profile.test.js
node tools/renaissance/profile.mjs --root . --revision "$REV" --maps --out "$PRIVATE/profile"
node tools/renaissance/comparison.mjs --baseline "$ORIGINAL" --root . --revision "$REV" --out "$PRIVATE/stills"
```

## Read the measurements

- [Desktop profiling](../../tools/renaissance/profile.mjs) brackets full-match callbacks in the Dome at 960 × 540. Ordinary, evidence, tracked and polled matches run in both orders. A separate CPU window samples stacks. A generated script must match the mapped build byte for byte before a source label is used. Only self samples form a partition. Inclusive counts overlap. Use `--series cpu --maps` for a shorter diagnostic or `--series graphics` for the renderer counters and draw groups. Check `complete`, adapter status, stack gaps, map matches and the individual runs in `profile.json`. Independent seeds and action histories constrain any timing inference. A callback does not establish presentation on a physical display.
- [Paired replay](../../tools/renaissance/comparison.mjs) expects `ORIGINAL` to name a clean checkout of `884073e25a53d8befb68b9af8e20600486beaa93`. The same ordinary inputs drive the original and the candidate through eight phases from opening to recovery. Inspect both views in `comparison.json` and the corresponding PNG pairs. Compare actual limbs, gear, mat contact and visibility. Pose, light, camera and authority differences hold a comparison. A changed image is not a quality verdict.
- [Build integrity](../../tools/renaissance/offline-build.mjs) checks the Worker source, manifest and every requested asset against recorded digests. Use a freshly built candidate and retain its exact Git revision, manifest hash, device, browser version and any competing workload with results. The check establishes internal consistency. It does not authenticate a publisher or qualify a release.

Dispose of the temporary capture directory after review according to the source's retention terms. No match data, raw images or profiles belong in the public game.

The profiler records `traceShipped` from the inspected Git tree. Builds predating the local combat trace must still supply the visual audit and gameplay evidence in tracked windows. For newer builds a missing trace fails the window. Treat polled runs with different reports as different workloads.

# Automated gameplay evidence — 0.5.1

Run from a **full authenticated checkout with the original GLB assets**:

```sh
npm ci
npx playwright install chromium
npm run test:controls
npm run test:gameplay-evidence
npm run test:browser
```

The new loopback-only `?gameplayEvidence=1` observer records authority events and receipts by seat, actual submitted pose ticks, eight final bone positions per wrestler, missing/nonfinite matrices, render time, clock stalls, stage faults and applied corner solver weights/target error. Solver error is measured immediately after the respective IK call; final bone positions are sampled after draw. It is diagnostic, bounded to 600 recent frames/events/receipts/issues per category, and does not change match decisions. Aggregate counters survive the rolling window. Raw frame gaps include software GPU and test overhead; the five-second smoke gate is not the physical 100 ms latency gate. No observer is exposed on production hostnames.

Playwright uses the existing match desk and actual keyboard commands, not a pose mock or state injection. Checkpoints attach PNGs and JSON with the checked-out revision and before/after pose/tick bracket, console/page/asset faults, event counts and samples. A screenshot is not guaranteed to be the exact contact frame. A missing match, asset failure, absent applied corner support or invalid bone fails the smoke. All browser specs now retain failure screenshots/traces locally; the existing CI text-only artifact policy remains (JSON reports and diagnostics are uploaded even on success, screenshots/traces stay local). Do not commit captured gameplay images or logs. Use the local test-results directory and Playwright trace viewer.

The presentation snapshot fix appends the public perch reach record to compact frames and includes landed corner history in action transitions, without changing simulation outcomes or archived versions. New transport fixtures exercise the actual broadcast helpers when dependencies are available.

This first tranche is **not** full R01–R12 qualification. It covers normal keyboard strikes, a voluntary climb and descent, a grapple-to-throw journey, and component/transport diagnostics; actual paired corner takedown/escape, aerial, every move, touch/gamepad, camera/replay, native GPU and long-duration tests still need expanded event-driven journeys. A future coverage ledger must count executed scenarios and missing evidence, not screenshots alone. Do not promote production without the exact-revision gates.

Local unit evidence: gameplay-evidence.test.js 4/4 passed in Node 22.16.0 on hash-matched standalone source/test. Full repository checkout in the current runner failed GitHub DNS; Playwright/Three dependencies not installed. New browser and transport tests are authored, not executed here.

Compact polling (`frwfGameplayEvidence(true)`) keeps cumulative counts of actual applied hand, boot, reach/release and descent solver coverage even after the frame window rolls over. Full evidence is retained at checkpoints. The climb spec requires both hand and boot fits and an explicit descent, not merely a state name; the throw spec requires both paired modes and actual HP loss.

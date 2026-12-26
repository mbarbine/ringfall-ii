# Automated gameplay evidence — 0.5.1

**Current cross-stack instructions:** [Testing](TESTING.md), [coverage](GAMEPLAY-COVERAGE.md), [visual review](VISUAL-REVIEW.md). [Ground review](evidence/ground-review.md) documents 2,552 controlled attempts, separate from actual whole-match human inputs and real device qualification. Preserve original evidence boundaries and exact SHAs.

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

### Independent liveness evidence

The same loopback observer exposes `liveness.channels` in full and compact reports:
- `frame`: animation-frame callback entry; `input`: completed input-service invocation (including timer and input-triggered calls).
- `authority`: completed local simulation observations; `render`: completed arena draw submissions and their pose ticks.
- `maxGapMs` includes ongoing silence at report time. `maxProgressGapMs` also tracks repeated/nonadvancing authority and pose ticks. Samples begin after the first combat tick; observed pause/hidden/exit boundaries stop the active interval. Counts and maxima persist until the next card reset.
- The existing browser health check requires evidence on all four channels and gaps below five seconds. These are smoke diagnostics, not a 60 Hz performance certification or proof of hardware display progress. An unresponsive browser cannot execute its own reporting code; external Playwright timeout/trace evidence is still necessary. Simultaneous silence is consistent with a blocked main thread, but does not by itself establish cause. Deliberate slow-motion settings and software rendering can affect timing; retain the settings and environment with evidence.

The standalone probe tests simulate the four clock paths; they do not reproduce the reported live freeze. Browser integration and long-duration qualification remain required.

### Opening cadence (diagnostic only)

`liveness.openingChannels` separately reports frame, input and render samples, gaps and ages while the eligible local match intentionally waits at tick zero. It does not require authority or pose advancement. Opening maxima survive admission and pause; inactive time is excluded. `openingStages` retains completed synchronous stage timing. Missing samples are not healthy measurements. Neither diagnostic establishes the live freeze's cause, GPU completion, physical input latency or release acceptance. The ordinary active-combat channels and existing smoke gates remain unchanged.

### Pre-admission GPU preparation (diagnostic only)

The loopback report's `openingPreparation` separates the synchronous first arena draw's `drawMs` from `fence.elapsedMs` and `fence.polls`, prior to assigning the new match. Fence results distinguish signaled, signaled-late, deadline, unsupported, fence-unavailable, context-lost, canceled, wait-failed and unknown-result. The wait still uses zero-timeout polling with asynchronous yields and the existing deadline/fallback. No GPU readback, additional draw or change to graphics quality is introduced. The elapsed time includes scheduler delay; a signal is not proof of presentation, GPU-only time, a playable first frame or physical input responsiveness. Replaced cards cannot publish stale completions; new views and gym resets clear the record. Null means no completed observation, not a pass.

### December 26 stabilization integration

The existing input timing boundary includes ordinary local target selection, rope and landing reservations, contextual translation, receipt recording and surge handling, plus Open Rules Exhibition translation. It preserves the original command ordering and distinguishes opening and active synchronous input work. The source-fragment regression runs with controlled dependencies, not a browser or simulation.

Immediate Open Rules combo coach suggestions use the existing authority selector for the last button of local extension recipes. Ordinary recipes, archived guidance and longer prospective suggestions retain their original behavior. The coach is not a guarantee of contact or a command admission. Component tests cover all five retained finishers, both seats, range and reserve boundaries.

The cloth shell solver defers immutable rest-space classification for separating axes that already reject beyond the maximum shell margin. All collision axes, tolerances, refits and pass counts remain unchanged. Standalone parity comparisons and the original adjacency reference checks passed; actual rig, contact, visual and GPU qualification remain open.

These component results were obtained on Node 22.16.0, below the repository minimum. New regression files are registered in the controls suite. Full browser, native rig, replay, device and production qualification are not established by this integration; the 0.5.1 release hold and all acceptance requirements remain.

### Impact integrity evidence

Chain-finish announcements describe lift entry, not a landed throw. The current impact wash ignores them and retains the original wash for the subsequent resolved throw or other eligible contact. This is a presentation correction; authority HP and animation timings are untouched.

The loopback evidence report now preserves attacker, defender and recorded loss on observed events and includes lifetime `impactIntegrity` counters. These identify repeated serials within an authority event page, missing serials, invalid loss values, and positive loss on explicit misses or evades. Repeated reads of the same page do not add damage; guard chip is measured separately from hit loss. Unquantified events are counted, not invented as zero-damage events. Compact reports retain totals even after event eviction. Browser health asserts zero gaps, duplicated serials, invalid loss records and recorded loss on misses. These checks do not establish a complete HP reconciliation or detect all distinct-serial duplicate contacts. No actual duplicate HP damage was demonstrated by the component tests.

# Object, rope and aerial action discovery

December 21, 2026 · package 0.5.1 · rules 39

This pass makes existing contextual commands discoverable and checks their meaning again at the moment of a press. It adds no move families, authority opcode, simulation clock, damage rule or archive amendment. The [player controls](../controls.md#automatic-contextual-choices) describe the resulting controls.

## Source and integration

The runtime work integrates on upstream [`c68af94de80b90b3d47e835b4f530d2c35e212d5`](https://github.com/mbarbine/plathorm-FRWF-2/commit/c68af94de80b90b3d47e835b4f530d2c35e212d5). Concurrent clinch defense, paired-pose, camera and control improvements are preserved. Before publication, the later clinch evidence, historical Linux snapshot maintenance and operations documentation were also integrated through [`9e4d5a88e92ac0924efaa1ed96363c43ccc86890`](https://github.com/mbarbine/plathorm-FRWF-2/commit/9e4d5a88e92ac0924efaa1ed96363c43ccc86890), with verified tree `9536b375cd55dc3d8b721d37e1b9cecfc230b796`. Those 96 paths changed no bytes in the 1,536 `src` files, so the frozen gameplay candidate remained intact.

The final object-browser source snapshot is `d316e6cad079d2ffa8846a3b2a4262dac46b210c`; this is an independently materialized, verified tree, not the upstream commit identity. Earlier arena/layout receipts retain their `4c9b2d67` or `dfa9765` snapshot identity. Browser receipts explicitly record dirty source, per-file hashes, original runtime assets and bundled files. That browser checkout lacked 107 peripheral research/media files; all application runtime assets and archive entries used by these checks were restored and verified. This is scoped gameplay evidence, not a clean full-checkout release receipt.

The later upstream [`8695e26a3808e190dfb6e7eed5cb40e128768198`](https://github.com/mbarbine/plathorm-FRWF-2/commit/8695e26a3808e190dfb6e7eed5cb40e128768198) changes only the verification workflow's job budgets and two operations/evidence documents. Those changes are preserved. Its [operations record](../operations.md) reports that hosted acceptance was blocked before any job step by account billing or limits after the Actions policy was restored. Local scoped results below do not imply that hosted acceptance or production deployment ran.

Before publication, the subsequent [rear-control and review work](rear-review.md) through [`97a15bcea5ba7d194c1db5eeb0f4d39a413bf1ca`](https://github.com/mbarbine/plathorm-FRWF-2/commit/97a15bcea5ba7d194c1db5eeb0f4d39a413bf1ca) was integrated as well. Its 88 paths include 12 runtime files. The two overlaps, `call-pad.js` and `controls.js`, preserve both sets of changes: the upstream stable rear-release commands and guidance add nine and one lines respectively to this contextual candidate. The verified upstream tree is `e8c013edfd0200d4c48e9a139f0fdbcf990979fc`; that local integration snapshot is `5e284fb54dc62a9356cb18358abe59f2e25d75f0`, plus the explicitly recorded contextual working changes.

The last publication check found the subsequently merged [mounted-combat work](kinetic-mount.md) at [`3cf20dfd1a64ff63213c2336b9d235935b4396ee`](https://github.com/mbarbine/plathorm-FRWF-2/commit/3cf20dfd1a64ff63213c2336b9d235935b4396ee). All 20 upstream paths are preserved. Five overlaps retain both the contextual work and the mounted attack budget, escape windows, ownership checks, timing readout and documentation. The verified upstream tree is `c1475c65a437766f0803f35a0ea53ef0ddb7eeee`; the final local baseline is `d26c0be3a204b49e2e1f417fb7b88602e3735ec8` plus this contextual candidate. An independent review found no merge-induced payability or ownership regression.

The final integrated Node, historical maintenance, build, modern-boundary and controlled component checks were repeated on this source. The archive inventory had passed on the preceding integration; the mounted changes contain no archive edits. Earlier normal-input game captures retain their original build identities; they are not relabeled as captures of the later integration. The 52 newly added rear-review media files are preserved by their exact upstream Git entries without requiring local copies for gameplay verification. No upstream media or concurrent work is removed by this commit.

## Behavior covered

| Context | Change | Boundary preserved |
|---|---|---|
| Loose chair or bin | A named pickup appears with More closed | Actual ownership, reach, floor, pickup reservation, breakage and flight |
| Held chair or bin | Sweep, close strike/overhead, throw, drop and guarded placement | Native attack cost, Guard/run drain, release delay, use consumption and one contact |
| Carry | Four existing release choices plus four guarded alternatives; named landing surface; cancel a queued release | Reciprocal ownership, paid entry, cancellation deadline, actual spill lane and receiving floor |
| Front grip at ropes | Guard reveals Irish whip and Corner whip; battle royale labels Over ropes | Settled native grip, inside-strike ownership, already-paid zero-reserve entry and legal ring context |
| Ring edge and corner | Explicit exit, return and climb choices | Actual target selection, corner radius, movement before admission, cover/finish priority and running/rebound context |
| Perched or climbing | Existing affordable in-range dives and distinct guarded flips; free descent remains primary | Actual dive target/range, automatic descent, retained held prop and native stamina recovery rules |
| Apron recovery | A timed Pull back in shortcut and matching primary cue | The next sampled simulation tick, including the last valid recovery tick |
| Ground defense | Roll, slip, grip break and mounted responses appear only while legal | Real action/contact windows, clearance, reciprocal pair and stamina |
| Responsive layout | Context row remains outside More and separate from HUD/setup/tray/direct controls | At least 44px interactive targets in the measured layouts; archived input mappings remain intact |

The carry surface is an **aim**, not a promised collision. A non-spilling Jackhammer no longer names a ringside chair merely because a projected point crosses the rope plane. Actual Powerbomb and Press spill cases still name and strike that chair. Tables, pallets, barricades, steps and fixtures retain their existing landing systems; this pass does not advertise portable behavior for scenery or unused catalogue IDs.

## Target and input integrity

`previewContextTarget` runs the existing target selector on a shallow presentation copy, including replacement of the fighter in the copied player array. It never updates live intent memory or advances the match. Committed pair ownership and the classic target policy remain authoritative.

Each painted shortcut retains its native command, advertised identity and selected opponent. Before dispatch, the pad checks current mode, action instance, target, held object, legal timing and affordability. It refuses an expired offer instead of sending the same button's new meaning. Repainting can then show the newly legal action.

The neutral pickup row and a directionally aimed primary Action use independent native target previews. This prevents both directions of the multiplayer pickup/lift mismatch. Residual movement that could enter lift range before a pickup is admitted gets a brief settle-your-footing cue. Primary Punch, Kick and Lift captions account for their own next-tick Guard or running drain; a neutral shortcut retains its explicit modifiers.

The control layout is event driven: resize/visibility changes schedule one measurement frame. It reads measured HUD and optional-panel bounds before setting CSS variables. It does not add work to the authoritative combat step.

## Automated evidence

| Check | Result |
|---|---|
| Final integrated contextual, input, landing, telemetry, ground, grip, rear-release, mounted-combat, catalog-rig and readout suites | **257 passed across 25 distinct files**, zero failures/skips/cancellations; source unchanged during execution |
| Modern runtime boundary | **Passed**, nine entrypoints |
| Original archive inventory | **Passed**, 6,936 entries |
| Final integrated production Vite build | **Passed**, 4.02 seconds; existing large-chunk advisory remains |
| Final integrated historical maintenance: expectation resolver, intent26, pursuit and second-wind suites | **33 passed across four additional files**, zero failures/skips/cancellations, on Linux x64 / Node 24.24.0; source unchanged during execution |
| Object and carry browser journeys | **Three passed**: full chair sequence, full bin sequence, and a named player-steered carry release through a real table |
| Rope and aerial browser journeys | **Seven distinct journeys passed**: climb/descent/exit/return, four native dives, guarded Flip splash, and Irish whip reaching the ropes |
| Responsive control browser cases | **Four passed**, covering 20 viewport/More states, including narrow Open Mat and phone/tablet rotation |
| Final integrated controlled grip-pad browser fixture | **Passed**: 12 viewport/role/tray geometry combinations, Reverse activation and all 36 named rear-release selections; no page errors |
| Offline review page | **Passed** at 1280×900, 390×844 and 320×700; filtering, search, enlargement, Escape/focus restoration, images and overflow checked |
| Earlier historical snapshot diagnostic | Retained **5-pass/1-failure** record from before upstream maintenance. Rules 15 / seed 17 now passes through the independently evidenced upstream Linux expectation; this pass made no local fixture or pin edits. |
| Full `npm test` attempt | **Interrupted**, exit 130, before integrating newer main; not represented as a complete pass |

The 257 contextual/integration tests and 33 historical tests are across 29 distinct files. Earlier 232-pass, 243-pass and 37-pass intermediate runs overlap these suites and are not added to the final total of **290**. The final raw logs and source receipts are in `test-results/mounted-context-integration/` and the Library review package. The real-stepper cases include both seats, five venues for object availability, all four sides/corners of ring venues, native cost and contact outcomes, carry variants, invalid/expired contexts and zero-reserve paid grip releases. Current-policy front whips and Royale eliminations execute from both seats. Eighteen rear-switch cases paint each named choice, advance without repainting, resolve the same command, then require one hit, one fall and recovery. These are bounded checks, not a claim that every move, device or network situation is qualified.

The 14 normal browser journeys use normal match-desk entry, ordinary movement and actual touch/mouse edges. Loopback diagnostics only read match and rendered-pose evidence. The object and aerial attack cases require a matching started receipt, fresh action instance, relative articulation, one actual contact/landing outcome and legal recovery. Layout cases measure visible control bounds. The table case verifies drill completion and the named impact replay. Screenshots are saved with source identity; a screenshot alone does not establish contact or timing.

The final integrated grip-pad check is a separate, explicitly paused-tick component fixture. It mounts the real shortcut component and layout initializer, uses real touch activation, and advances the real native simulation for command resolution. It does not stand in for continuous CPU combat or add another normal-input game journey to the count.

The review package contains **23 passing-case screenshots**, **54 image/JSON attachments**, and **12 explicit geometry records**. The rotation case exported a passing report and source receipt but no attached image; two unattached rotation screenshots are excluded. Earlier failed attempts remain in the history and never supply passing gallery media.

### Object sequence and retained diagnostics

Both portable-object journeys require seven physical action presses and exactly seven started native receipts: pickup, drop, pickup, guarded placement, pickup, strike and throw. They check ownership, reservations, remaining uses, actual health loss, one contact per attack, the same match seed and a live match without unintended covers or round transitions. The final bin run recorded ten articulated overhead samples and eleven throw samples, followed by a real `env_bin_hurl` contact and recovery. Its receipt latency was zero native ticks, with no invalid frames, runtime faults or impact-integrity errors.

The bin navigation diagnostics found three distinct test-harness issues: a one-sided arrival condition accepted overshoot; coarse guarded corrections could oscillate; and walking to an object's old centre physically nudged it away. The final helper verifies settled positions, uses the visible analog stick for fine corrections, stops short of the prop and rechecks its actual pickup radius. A later attempt completed the native pickup but exceeded Playwright's 15-second tap-acknowledgement allowance. Software-rendered runs now allow 45 seconds for UI acknowledgement, 30 seconds for screenshots and ten minutes for the full journey. Native timing, receipt counts, articulation, contact, health and five-second liveness limits remain unchanged.

The guarded aerial's earlier timeout came from diagnostic setup consuming the native perch window; moving setup before the climb resolved it. No game window was lengthened for browser testing. The largest recorded frame gap in the successful bin journey was 3.764 seconds on SwiftShader. These are functional results, not native-GPU frame-rate acceptance.

### Read-only telemetry

The existing evidence API now includes actual object ownership, pickup reservation, remaining uses, placement, breakage, windup, release and airborne state, plus table state. Event projection retains the object and environmental move ID. Tests verify real native transitions, bounded event history, duplicate-poll isolation and defensive copies of returned data. No telemetry field writes back to the match.

## Reproduction

Run the committed contextual tests from the repository root. The standard browser configuration supports `FRWF_STATIC_PREVIEW=1` for these local rendering/control cases; room/API qualification still uses its own server.

```bash
# Repository root: scoped contextual regression and real browser entry.
node --test tests/arena-context-calls.test.js tests/object-context-calls.test.js tests/context-call-revalidation.test.js tests/call-shortcuts.test.js tests/landing-call-pad.test.js tests/ground-defense-calls.test.js tests/control-guidance.test.js tests/clinch-review.test.js tests/gameplay-evidence.test.js
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/object-context-actions.spec.js tests/browser/arena-context-actions.spec.js tests/browser/context-layout.spec.js
```

Use one software-rendered Chromium workload at a time on constrained hosts. Retain failed runs and renderer/source receipts. Earlier concurrent attempts produced Chromium target crashes and a timeout; those attempts do not count as passes.

## Remaining acceptance boundaries

These checks do not establish physical phone/tablet/controller acceptance, native-GPU frame-rate targets, full room/WAN or reconnect parity, prolonged soak, authenticated production behavior or owner playability signoff. The broader [feature-freeze gates](../CURRENT-STATE.md) remain open. This pass does not re-rate controls/combat or declare the Unleashed program complete.

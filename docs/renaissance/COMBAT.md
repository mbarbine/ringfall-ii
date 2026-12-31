# Combat and room qualification

The starting tree is [36360d7c3ef2388c12bf90bdb5ee55cedfca2832](https://github.com/mbarbine/plathorm-FRWF-2/tree/36360d7c3ef2388c12bf90bdb5ee55cedfca2832). These notes cover the current-rules match desk, R01 and R09 in the [qualification matrix](QUALIFICATION-MATRIX.md). A separate candidate receipt supplies the tested SHA, commands and outcomes. This document describes the implementation and fixtures. It does not award a qualification, identify the cause of a physical phone symptom or authorize publication.

## What changed

- **Control ownership.** A new keyboard, pointer or controller edge has one owner. Disabled, detached and reassigned controls lose their hold. Touch cancellation clears the final stale contact. An ordinary press survives a failed capture request. A controller replacement establishes its baseline even when the first observation comes from reading aim. Duplicate foreground events cannot clear the first attack. A failed neutral packet remains pending. An unsent action is never replayed on a replacement connection.
- **Visible attempts.** The current opening attack goes through the same first-moving-pose rule as a later attack. The display can show a delayed pose for one paint. Existing authority timing, eligibility, strike windows and animation lengths remain in effect. A room can select one actual sampled beat during interpolation. [Room presentation](../../src/room-presentation.js) expires the request after 110 ms, a lead of more than four ticks or a discontinuity. The old sample cannot build up a backlog.
- **Honest feedback.** Escape effort, pressure, a timed break, landing choices and adjustments to an existing hold receive their own [labels](../../src/input-effect.js). A mounted strike has its own physical press and contact beat within the original mount instance. The [mounted observer](../../src/mounted-action.js) requires the dated impact, matching limb, instance, receipt and recovery interval before crediting a follow-up. Old contact, controller repeats and a new strike cannot supply missing samples.
- **Joining and resuming.** [The room client](../../src/rooms.js) retires a closed stream immediately. It checks the current seat, viewer, match version, card seed on full frames, bounded pose and event rows, ordered ticks and terminal state before changing its interpolation base. A full refresh at a paused tick and an immediate forfeit remain valid. Command numbering stays monotonic across a rematch and starts over on a new physical connection. A reconnect must receive the admitted start within the existing recovery budget. Historical rules retain their decoders. No transport fields or replay encoders changed.
- **Sound.** Muting disconnects the current effects graph and attempts to stop each scheduled voice. A failing media element or source cannot prevent the remaining cancellation attempts. Page suspension and graphics loss silence pending feedback. A closed audio context can be replaced on the next eligible start.

## Reading a trace

The [open-floor study](CLEAR-LANES.md) separates the original rail lull from the explicit local path rule. The [timer study](ROOM-CLOCK.md) records independent service and progress observations for a private Brawl. The [scenery recorder](SCENERY.md) tests ordinary travel from the opening bell to the conditional events in both seats.

On localhost or 127.0.0.1 open `/?combatTrace=1&gameplayEvidence=1`. Start a normal card. After the exchange, the following calls return detached observations.

```js
const trace = window.frwfCombatTrace();
const rig = window.frwfVisualAudit();
const service = window.frwfGameplayEvidence(true).liveness;
```

The [trace](../../src/combat-trace.js) is opt-in and stays in memory. It keeps up to 128 local press rows, eight result records per press and 128 local hold records. Resetting the card starts a new identifier. Eviction is counted. The rig audit has its own 512-row ceiling. These reads perform no uploads, storage writes or command injection.

| Evidence | How to interpret it |
| --- | --- |
| `card, seat, pressId` | Identifies a local press. The same press number can occur in another seat or card. |
| `input` | Button, device class, local observation tick, browser timestamp, dispatch and optional reservation or translation. Queue time is local. |
| `queued, decision` | Authority receipt sequence, input tick, decision tick, status, action and reason. A held control or successful adjustment can end here. |
| `start` | Authority move and instance. Unnamed movement can own an instance with no move ID. For a mounted follow-up the terminal receipt is dated at contact. |
| `presentation` | First verified rig submission, frames, accumulated pelvis-relative motion and first measurable articulation. A stationary camera change cannot prove limb motion. |
| `window, results` | Observed contact window and explicit event numbers. Local results can include defender, reaction, rounded loss and raw adjacent-tick HP delta. A depleted training refill or explicit reserve rally is recorded separately. |
| `pose, hud, audio` | Pose at the exact result tick, local joint separation where available, first observed result label visibility and number of scheduled voices. Each is independent. Missing evidence remains absent or null. |
| `recovery, end, locks` | Observed return, transition or terminal result, with exactness when known. Reciprocal holds track ownership, release and the first invalid clock or ownership observation. |

Times ending in `Ms` use the observing browser clock. `cueAt` uses audio-context seconds. Authority advances in 60 Hz ticks. The p95 statistics use the nearest rank over the retained sample counts. `immediateStrikeP95Ms` includes ready-state Punch and Kick presses with unchanged dispatch, zero recorded queued ticks and no reservation. The general start metric also includes queued starts. Room latency includes transport and client scheduling. Neither number measures physical switch latency, server wall time, display scanout or speaker output.

Room diagnostics use the [admitted seat projection](../../src/room-input-readout.js) and a stable connection identity across changing frame objects. Only a received admitted frame supplies an authority heartbeat. Frame callbacks, input service, advancing room ticks and advancing poses are separate quantities. The local trace excludes tickets, URLs, seeds, other seats' input and state, raw commands, hidden choices, partner geometry and identity. Full local arena observations are unavailable in rooms. A projected public attack outcome is retained only for the admitted actor. No diagnostic flag changes who can issue commands.

The room focus case uses a disposable Chromium profile and an anonymous test pipe. [The focus fixture](../../tests/browser/native-focus.mjs) switches off the automatic Playwright focus override when Chromium receives the command. A second session cannot release the original session’s override. The host opens a second blank tab and returns to its real lobby. The guest uses a separate browser context. The test checks focus before, during and after the switch and requires a new neutral packet. The real room service still supplies every decision. Brawl measures seat ticks, completed render submissions and advancing poses independently. Full local arena capture remains disabled in rooms.

## Reproduction

Use a clean pinned checkout, original assets and the locked dependencies. Record full source and runtime identities. The focused unit and fitted-rig set is available independently of the longer browser and network runs.

```sh
node --test --test-concurrency=1 tests/renaissance-combat-*.test.js tests/renaissance-room-presentation.test.js tests/room-client.test.js tests/room-input-readout.test.js tests/room-projection.test.js tests/gameplay-standard-pointer-release.test.js tests/holly-combat-fidelity.test.js tests/keyboard-burst-trace.test.js tests/standard-gamepad-reconnect.test.js tests/standard-input-ownership.test.js tests/sound.test.js tests/visual-action-audit.test.js tests/visual-action-identity.test.js
npm run test:controls
npm run test:rooms
npm run renaissance:strikes -- --profile roster --out NEW_PRIVATE_DIRECTORY
```

The roster sweep covers one scheduled partner per actor and venue, both seats, Punch and Kick, hit, block and short range. The [complementary matrix](../../tests/renaissance-combat-matrix.test.js) stages the other 14 ordinary controls with Holly and Dale and both directions of Chelsea and Wrecking Ball in each seat and venue. Starting positions and reserve are explicit fixtures. The independent replay uses the same initial conditions. A contextual refusal must name its reason. A staged route does not establish that a person can reach every variation through the desk. The dedicated Holly cases measure fitted weighted hand vertices and attachment of her original cap. The scripted and freestyle mounted cases check separate contact events, recovery and hold release.

Run the browser cases against the real local Worker. For isolated evidence set `FRWF_QUALIFICATION_BROWSER_DIR` to a fresh `test-results/qualification-IDENTIFIER` path with an alphanumeric identifier. The runner writes the JSON report and attachments under that path. Keep raw artifacts private.

```sh
npm run test:browser -- tests/browser/renaissance-combat.spec.js tests/browser/combat-gameplay-integration.spec.js tests/browser/multiplayer-input.spec.js tests/browser/venue-audio.spec.js tests/browser/full-speed-liveness.spec.js
```

The first-Kick case uses keyboard and touch emulation on the alternate training drill. It records the opening sound-on contact followed by muted eligible Punches. Entry and contact copies are taken from the submitted canvas before composition. Copying pixels affects timing. Inspect the images alongside the rig and event evidence. Joint separation is a geometric witness with a specific limb and target. It cannot determine skinned surface penetration, lens obstruction, visual quality or audio quality.

The browser room cases exercise desktop host, touch host, immediate admission and a separate genuine lobby focus loss. A backend that cannot change focus does not pass that prerequisite. Automatic room screenshots and raw traces are disabled because invites can be present. The fixture keeps scoped decision and transport summaries. Static preview skips real Worker cases. The synthetic delivery test adds 250–550 ms one-way callback delay, jitter, dropped callbacks, duplicates and reordering before a full refresh. It tests client behavior after disrupted delivery, including the absence of fabricated receipts. The transport normally preserves WebSocket order. No compact packet alone can restore every lost historical event.

## Acceptance boundary

Keep per-case failed, blocked and unrun results visible. Cross-check the [testing expectations](../USER-TESTING-EXPECTATIONS.md), [coverage ledger](../GAMEPLAY-COVERAGE.md) and [testing contract](../TESTING.md). The physical phone, controller, native GPU, WAN, ten-minute continuous bout, thirty-minute rematch soak and human motion review require their own evidence. A short run, multiple shorter cards, synthetic clocks, CPU fitting or software rendering cannot supply those results. The original F00–F10 gates, owner review and deployment decision remain separate.

### Touch on a changing pad

On a local mobile Singles card, a thin inner rim on Guard marks an opponent's visible strike windup when the player is standing ready and has guard stamina. Neither an unchosen CPU action nor a room opponent's future input enters this indicator. The hint ends on contact, on a floor layout or when Guard is already held. It cannot guarantee a block. The pad slots, key bindings, hit tests and authoritative moves are unchanged.

The Quick Match trace stores unclaimed touch downs that reached the game outside its visible primary buttons separately. For example, on `606b521be2f584bdb7ce77466964678aa41063f4`, a knockdown on tick 504 retired the standing pad. The next OS gesture reached the game layer at tick 509. Counting resolution of the tap promise would have hidden this miss. The opening harness now waits in its existing 18-second preflight for the visible windup and fallen layout to clear. It still requires the first target read and native tap in five seconds, 32 ordered alternating down/up pairs, no misses or cancels, four advancing batches, the final clock target and the original total deadline. There is no retry, injected action or clock change. The first-Kick and ten eligible Punches exercise remains separate.

### An interrupted start can last one tick

In the `e47cfa6312e2b9567978b23bda860d16cf0cac38` ready-state run, two of 120 eligible starts lacked a presentation witness. Replaying just the ordinary presses from seeds 4012913734 and 3583458401 reproduced the opening exchanges. Vine Sweep Kick started on 445 and Yard Thrust Kick knocked the initiator down on 446. Crane High Kick started on 1058 and Low Punch caused hit stun on 1059. Neither attack ever reached age one.

The local paint path now preserves the initial pose if a visible rival is already attacking the same player. The ordinary age-one movement and authored contact latches still apply. A single start frame has no measured extension. The trace records an interruption only when an actual opposing hit coincides with the transition into stun or knockdown during anticipation. Missing presentations and missing articulation remain separately counted. The readout names the interrupted action alongside the current recovery instruction. See [the original-input fixture](../../tests/renaissance-interruption.test.js).

### Sleeve rotation in a front tie

A stable wrist can hide a severe twist of the upper arm and forearm. In a current front grip the sleeve arm now starts its final reach from the wrestler’s own bind orientation. The solver keeps the existing elbow and wrist points and blends the rotation using the original grip weight. The two joint directions, segment lengths and palm target remain inputs to the existing contact solve. No new phase, simulation rule, previous frame or network field is required.

Run `node --test tests/renaissance-sleeve-rotation.test.js` with Node 24. Add `FRWF_SLEEVE_ROSTER=1` for one exchange per distinct ordered pairing across the built-in roster. The test uses ordinary approach commands, measures local joint rotation and world hand rotation separately, and checks actual wrist travel and target residuals. Its loaded interval begins at grip age ten. The entry and first throw frame have separate measurements. These observations cannot establish a full hand or forearm clearance, a secure grip or production readiness. To roll back the correction, revert the sleeve alignment in `src/tie-pose.js`.

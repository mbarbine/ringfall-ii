# Contextual follow-through: objects, carries and contested climbs

This pass closes reproducible discovery and input gaps in existing moves. The [player guide](../controls.md#automatic-contextual-choices) explains the resulting controls. Native movement, cost, admission, contact, damage, release timing and recorded commands remain authoritative.

## Integrated source

The work began on [`a5d503a751c96983b7d1690811a5a640569b29da`](https://github.com/mbarbine/plathorm-FRWF-2/commit/a5d503a751c96983b7d1690811a5a640569b29da), preserving the previous contextual, mounted and rope-return work. Before final validation it integrated [`fdd966296f20374b096f912f8bc01abb3d286564`](https://github.com/mbarbine/plathorm-FRWF-2/commit/fdd966296f20374b096f912f8bc01abb3d286564), including the current [Kinetic recovery policy](kinetic-recovery.md).

All 31 upstream paths were preserved. The 25 text files were verified against their Git blob identities; six additional review images retain their exact index identities. The upstream tree is `8f99dbde1a4e7c4a6bab94d11d7c0a7236ad8fa7`. The local materialized baseline is `c37dce44852cfbaf91df6e1ccd9141a08164186f`, plus the explicitly recorded working changes. It is a source snapshot, not the upstream commit. The main-file merge retains both the upstream recovery wiring and this pass's contextual advice.

The final upstream check also integrated the aerial landing update [`7b3a91ff3f9745f2646521e8b185bf31557efc5d`](https://github.com/mbarbine/plathorm-FRWF-2/commit/7b3a91ff3f9745f2646521e8b185bf31557efc5d). Its 12 text files were verified against their Git blob identities. The only contextual overlap adds the distinct miss/block recovery cues; those cues and this pass's perch warning both survive the merge. The final upstream tree is `25d600d1639ebf6998db4e61fa1f292e6d47e471`, and the final local baseline is `39c2b60432d9b79e4c2b48af33a90fd4b7567cb7` plus the contextual working changes. The source changes triggered a new combined Node/rig gate, native landing matrix and rendered browser checks.

Final receipts hash 2,335 materialized source, test, tool, configuration and public asset files before and after execution; the earlier recovery-only receipts retain their 2,330-file source identity. The checkout preserves 204 unmaterialized peripheral/review entries in its index. It has the original runtime assets used by these checks. These are scoped checks, not a full-checkout release qualification.

## Reproduced gaps and repairs

| Situation | Observed gap | Resulting behavior |
|---|---|---|
| Moving past a loose prop | A pickup label could be drawn within 1.25 m, but neutral braking moved the fighter out of range before admission. | The neutral offer reserves one tick of residual travel. A narrow boundary shows a settle-footing cue. |
| Walking between two props | “Pick up chair” could acquire the bin after movement changed which eligible object was closest. | Discovery also reserves the advertised object's identity against other eligible loose props. |
| Primary Action with steering | A neutral shortcut could be valid while the primary retained movement and left pickup range or changed lift priority. | Primary captions use their own movement envelope; the valid neutral shortcut remains available. |
| Falling rival in a crowd | An actual third-party uppercut moved an earlier-seat rival into lift range before the next player's pickup. Gear then lifted that rival. | A shallow-copy preview of native `recoverBalance` checks that known earlier-seat displacement without mutating live state. |
| Low-reserve ordinary carry | A release could queue although maintenance would exhaust the hold before tick 38. | The named release is disabled with a specific reason. An already queued release can still be canceled. Paid grip carries retain their zero-reserve releases. |
| Guard slide to a named choice | The same named move worked with two fingers but releasing a Guard touch over it issued no command. | Guard release resolves `call1`–`call4` through the normal contextual resolver while the physical Guard hold still exists. |
| Focused button activation | Space on a focused contextual button became global Jump; click-only Guard could not be held. | Focused buttons retain native Space/Enter activation. Click-only Guard toggles an independent hold, cleared on blur, reset and inactive menus. |
| Nearby perched opponent | Native neutral Grab could begin a pull, but no contextual choice exposed it. | **Pull off ropes** appears for the actual neutral target, legal reserve, range, floor, table clearance and perch instance. |
| Climber under threat | A committed collar reach still left the climber with generic aerial advice. | An owned incoming reach produces a warning while preserving the eligible dive and climb-down choices. |
| Switching to archived rules | Modern disabled/ARIA metadata could remain attached to an archived shortcut bank. | The renderer wrapper clears its presentation metadata when switching renderers. Archived source bytes and recorded commands remain unchanged. |

The movement envelopes are conservative. A narrow boundary can briefly request settling even when one particular exact movement would succeed. They do not predict another player's future input or prevent legitimate interruptions.

## Native semantics and control ownership

The neutral pickup row and the primary Action retain separate target, movement and stamina previews. A pending call is checked again against its painted identity before dispatch. An unavailable, disabled, hidden or stale destination cannot silently become a different move.

Shared readiness uses the current match's native recovery policy. A marked `recovery-v1` action cannot fund itself with passive recovery on its admission tick. Unmarked cards and training preserve their previous recovery path. Guard and running drain still apply. The new discovery layer does not alter those rates or debit stamina itself.

The perch pull is the existing neutral Grab and `grapple_miss` reach. Ten stamina is admission reserve; the reach retains its existing zero move cost. On the qualified fixtures it produces one `perch-takedown` after the native reach interval, with no direct health loss. The warning follows the particular challenger action and climber perch instance, including relevant third parties in Tag and Royale. Separation, interruption, dismount, a fresh climb or expiry clears it. A warning does not promise that an escape will beat contact.

Named Guard-slide choices keep their explicit command modifiers. For example, **Irish whip** remains the native running, unguarded Grab command even when selected from the guarded bank. Compatibility clicks, pointer cancellation, lost capture and already-held destinations do not add a second action. Focused Space/Enter leaves ordinary global/custom bindings available away from buttons.

## Integrated validation

The final combined Node command uses `--test-concurrency=1` and 30 distinct files. The earlier 412-pass gate and intermediate agent runs overlap this gate and are not added to its total.

| Check | Observed result |
|---|---|
| Object, perch, input, shortcut/revalidation, archive-switch, carry, corner, rope, ground, Kinetic recovery/rig, aerial landing and visual/evidence suites | **417 passed**, zero failures, skips or cancellations; 25.50 seconds elapsed; source unchanged during execution |
| Native aerial landing matrix | **1,584 trials passed**: 1,056 hits, 176 blocks, 176 misses and 176 counters; 667 prop breaks; source unchanged |
| Production build | Passed; Vite reported 2.58 seconds, with the existing large-chunk warning |
| Modern boundary | Passed for nine entrypoints |
| Archive inventory | 6,936 original file entries verified against the recorded archive tree |
| Perch control browser component | **16 passed**: 12 geometry/touch/native-pull cases and four warning-removal cases; source unchanged |
| Final normal gameplay in Chromium, after the aerial integration | **Two journeys passed** in 180.04 seconds: chair pickup/placement through touch and focused controls; single-finger Guard-slide Flip elbow, contact and recovery; source unchanged |

The Node checks include both seats, both ring venues and all four corners; ordinary and kinetic movement profiles; exact reach and stamina boundaries; actual uppercut knockback; native paid and ordinary carries; third-party interruptions; stale calls; current/archived renderer transitions; existing rope-return and mounted/ground integration; and fitted Kinetic bodies. No global `npm test` or full release qualification is claimed for this pass.

The component verifier checks **390 × 844**, **844 × 390** and **375 × 667**, both challenger seats, with More open and closed. It measures visible bounds, minimum 44 px targets, unobstructed centers, no control overlap and complete text. Real touchscreen taps pass through `Input`, `attachCalls`, `Input.sample` and the native stepper. It also uses a real Punch to interrupt the reach and a real Action to dismount. Every pull has one native outcome and no direct HP loss. Its simulation clock is explicitly stepped on a staged native-climb fixture; it does not load `main.js` or initialize WebGL.

## Normal gameplay and rendered motion

`tests/browser/context-follow-through.spec.js` enters through the ordinary match desk in training, using Chad and Dale, a **390 × 844** emulated phone and performance graphics. It never writes match state. CDP sends native browser touch events for the Guard drag; focused buttons receive actual Space/Enter presses. The existing evidence API reads the native match and rendered poses.

The Yard journey picked up and placed the chair twice. A single finger slid from Guard onto **Set chair** for the first placement. Focused Space picked it up again, focused Guard held the alternate bank, Space selected **Set chair**, and Enter released the Guard toggle. Exactly four unique presses produced four started `prop` receipts, two pickups and two placements. Ownership and bracing matched each stage; all three uses remained; neither wrestler lost health; no Jump or extra attack started. The final report contains 312 rendered samples.

The Dome journey moved to a corner, held a touch on Guard before climbing, selected **Climb corner**, then slid that same finger onto **Flip elbow**. The native `aerial_elbow` started at tick 806 with its own action instance. Five distinct rendered samples from ticks 806–835 measured **5.323 m** of pelvis travel and **0.520 m** of relative-joint articulation. Rigid translation or rotation cannot satisfy that articulation metric. One somersault takeoff and one `dive-hit` were recorded, followed by recovery. The receiver's health changed from **100 to 80.92568**; both wrestlers were ready in the final report. The report contains 175 rendered samples and exactly two started actions, climb and attack.

Both journeys reported zero invalid gameplay samples, runtime/page/asset faults, missing or duplicate impacts, invalid loss or loss on a miss. Receipt latency was zero native ticks for the six starts; this does not measure device-to-display latency. The largest rendered-frame gaps were **1,747.9 ms** and **1,853.2 ms**, both within the existing five-second liveness assertion. These are software-rendered checks, not evidence of acceptable hardware frame rate.

Seven gameplay screenshots and the separate staged warning screenshot were inspected. The flip screenshots show post-contact and recovery states, with their actual before/after tick brackets. The sampled poses establish flight articulation; the screenshots are not labeled as exact impact frames.

## Evidence and failed attempts

The final logs and before/after source manifests are under `test-results/context-follow-through/`. The Library visual-review package preserves the earlier pages and adds this pass's evidence with its original identities.

- `contextual-audit/pickup-baseline.*` records the two original failing pickup cases. `primary-carry-baseline.*` and `downed-target-baseline.*` preserve the native semantic mismatches.
- `context-input-followthrough/baseline*` records two passing and four failing input cases before repair. The first candidate reused preparatory press IDs in two fixtures; native authority correctly rejected them. Those failed records remain. The corrected intermediate input run passed 67 checks on its original `a5d503a…` source and is not relabeled as final-source evidence.
- `context-follow-through/perch-red/` preserves the two failing missing-discovery/warning assertions. `perch-focused-1/` retains the earlier 14-pass run and its eight verified source copies. The integrated suite includes the additional recovery-policy boundary.
- `context-follow-through/browser-1/` records a launcher failure before gameplay: a direct Playwright CLI invocation did not put Vite on the server PATH. The standard npm browser script supplies that PATH; no game logic or timing changed to address the launch.
- `context-follow-through/browser-2/` preserves the earlier two successful journeys in 229.83 seconds on the recovery-only integration. The final `browser-3/` rerun exercises the combined aerial landing and contextual changes; its 180.04-second result and measurements are reported above. The repeated runs are not added together.

The environment is Linux, Node **24.24.0** and Chromium **158.0.8127.0**. Browser rendering and physical-device acceptance are distinct from the staged component evidence. Original captures, failures and source receipts are retained rather than overwritten.

## Reproduction and limits

```sh
# Repository root: targeted controls and existing native outcomes.
node --test --test-concurrency=1 tests/object-context-boundaries.test.js tests/object-context-calls.test.js tests/perch-context-calls.test.js tests/arena-context-calls.test.js tests/context-call-input.test.js tests/call-pad-revision.test.js tests/context-call-revalidation.test.js

# Normal game entry, actual touch drag and focused native button activation.
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/context-follow-through.spec.js

# Separate staged DOM/input/native-stepper check; does not render gameplay.
node tools/verify-perch-pad.mjs test-results/perch-pad-component --screenshot
```

Set `FRWF_CHROMIUM` to an available Chromium executable when necessary. This environment uses `/tmp/chromium`; `/usr/bin/chromium` points to an unavailable installation. Set `FRWF_SOFTWARE_COMPOSITOR=1` for the recorded software-rendering mode. Use a fresh output directory to retain earlier component records.

Physical phones and controllers, Safari, native-GPU frame rate, WAN/room play, long-session thermal behavior, full roster/context combinations, live deployment gameplay and complete release certification remain outside this scoped evidence.

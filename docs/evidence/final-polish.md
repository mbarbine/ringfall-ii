# Final stabilization polish

**Verification completed with one unresolved touch-opening case.** On the `0057f9` candidate, all 173 targeted native tests and the build/inventory checks passed; four of five selected browser cases passed. Integration on `e729566` adds 54 passing native checks. The final `31db431` candidate passes 24 cloth/garment/observer tests, the expanded 434-case controls gate, modern boundary, build and inventory checks. These counts overlap and are retained by stage. On the earlier `866497a` candidate, 25 distinct selected browser cases passed and one touch-opening case failed. Results retain their actual source scope. They do not close the original freeze report or repair the FIFO recording-compatibility difference.

## Source and local changes

The final integration base is `31db4312a777396099bd836b4f175bea21919e67`, Git tree `1c6138604b1a8e96e3f6f982aaa42b03becd1601`. It preserves the concurrent arena work at `e7295662a68cfe66165c0dfcbf0c4ca81e385acd`, tree `42c35677949fa9681068441966fd0224bac001b1`, subsequent garment-contact work, and the user's merge of [PR #110](https://github.com/mbarbine/plathorm-FRWF-2/pull/110). `0057f902b73b819b942e69f26d2becb7ae4443e3`, tree `d4537960189e760c81b56307cd9bb08eba2ca192`, remains the exact combat/browser qualification base below. Separate refresh receipts record the 52-file `0057` refresh, 14-file `e729` refresh and 18-text-file `31db` refresh, preserving all ten local polish files and the documentation-hub link. Earlier receipts retain the `54efee → 7f0121 → 866497a` history.

The **only new runtime change made by this polish** is the read-only `kineticPolicy` metadata field in `src/gameplay-evidence.js`. It reports observed options, including `null` for an unmarked card, without selecting a policy or changing authority. Its unit test covers unmarked, recovery-v1, response-v2, timing-v3, return to unmarked, compact/full reports, reader mutation, and reset.

`src/main.js` remains exact upstream source. The Escape-repeat repair from [PR #107](https://github.com/mbarbine/plathorm-FRWF-2/pull/107) and all four upstream focus-test bodies are preserved. Concurrent startup, face, arena, garment, research, deployment-verification, and timing-v3 work is retained, including [PR #109](https://github.com/mbarbine/plathorm-FRWF-2/pull/109) and the user's merge of [PR #105](https://github.com/mbarbine/plathorm-FRWF-2/pull/105). Fresh local cards now use upstream timing-v3; the earlier browser receipts correctly retain response-v2.

Other local changes provide browser source identity, the native-input kinetic journey, scoped software-renderer observation budgets, and touch progress diagnostics. No queue selector, archive repin, recording migration, or gameplay timing change was added by this polish.

The project is a Git-blob-verified materialization, not a Git clone. Source manifests pin tested files and their base/tree. Runtime, tests, assets, configuration, and the four native documentation fixtures were restored; omitted unrelated documentation/media are not represented as a full checkout. `source-identity.mjs` cannot substitute an enclosing workspace's Git HEAD for project identity. Materialized runs use explicit `FRWF_EVIDENCE_REVISION` and `FRWF_EVIDENCE_SOURCE_MANIFEST`; missing project Git metadata is recorded without manufacturing identity. Dependencies came from the exact lockfile with Node **24.24.0** and npm **11.21.3**.

Artifact paths below are relative to the retained **`evidence-polish/` directory outside the repository**. Receipts, source manifests, raw logs, failed runs, and browser attachments remain separate from this report.

## Native qualification and historical scope

| Source and retained evidence | Completed result |
| --- | --- |
| `6dc6d2` versus `16ebb8`, `kinetic-parity-main6dc-complete/receipt.json` | **239/239 PASS**, 23,445 complete-state comparisons, 562,464 explicit steps, and 1,584 `resumeAt` replay ticks. This predates FIFO. |
| `6dc6d2`, `native-main6dc/receipt.json` | **Interrupted, exit 130:** 3,128 completed passing cases, zero reported failure lines. The eight subsequent gates were not run. |
| `54efee`, `native-main54/receipt.json` | **PASS:** 5,616 unit tests, zero failures/cancellations/skips, then 252 CPU bouts across seven formats. All eight follow-up gates exited 0: controls, modern boundary, art, archive, legacy, timing, contact, rooms. Controls recorded 411 passes; rooms included build and local Worker integration. |
| `866497a`, `native-main866-delta/receipt.json` | **39/39 PASS**, zero failures/cancellations/skips, across follow-through, kinetic presentation, crowd, gamepad, ringwear. Modern boundary passed with nine entrypoints. |
| `0057f9`, `native-main0057-delta/receipt.json` | **173/173 PASS** across 19 files, zero failures/cancellations/skips; 85.79 seconds for the test stage. Modern boundary, FIFO audit, four signature fixtures, production build, and built-asset inventory also exited 0. |
| `e729566`, `native-mainE729-delta/receipt.json` | **54/54 PASS** across the four changed arena/crowd/referee/signage files plus observer tests, zero failures/cancellations/skips. Modern boundary, final production build and exact asset inventory all exited 0. |
| `31db431`, `native-main31db-delta/receipt.json` | **24/24 PASS** across cloth-contact, ringwear and observer tests; **434/434 PASS** in the expanded controls gate. Zero failures/cancellations/skips. Modern boundary, final build and asset inventory exited 0. Counts are separate stages with overlapping coverage. |

The full pipeline belongs to `54efee32cda566a44bf12b94fda73b206be449d2`, tree `0e54b0cb28c23f89defc6047697b5cb4acb95c1b`, plus the polish pinned in that receipt. **It was not rerun in full on the later bases.** The reviewed `54efee → 866497a` increment preserved authority sources while changing startup/device handling and presentation. The subsequent `866497a → 0057f9` increment includes upstream authority changes gated by serialized timing-v3; its targeted tests and replay audit are recorded separately.

The `0057f9 → e729566` increment changes only four runtime presentation modules: official attention/kit, supporter count reactions, recorded-outcome signage and apron winner captions. Review found no authority, host/input, archive, dependency or build-configuration change. Its four changed native test files plus the observer suite were executed after refresh. The upstream arena report's separate 161-test/five-browser claims are not included in this pass's executed totals.

The `e729566 → 31db431` increment adds post-pose garment-contact/fold correction and expands `test:controls` from 72 to 75 files. The cloth routines write actor-owned render buffers; the authority, host/input, archive and lockfile blobs remain unchanged. The added controls targets cover FIFO continuations, device bursts and timing-v3. Fresh tests include real garment sequences and record nonmutation, private buffers, seeks and archive reset. The cloth solve adds render CPU work: the retained `0057f9` browser/liveness receipts do not measure its performance and are not relabeled as final-source browser qualification. Any post-publication browser run must retain its own published revision and detached receipt.

The historical 239-case comparison used complete-object deep equality without projections, tolerances, or normalized expectations. It covers bounded CPU/deliberate cases, serialized modes/native inputs, and takeovers, excluding host entry and rendering. Diagnostic V8 serialization hashes are not claimed to be byte-identical. Earlier failures remain: `kinetic-parity-final/receipt.json` has 237 passes and two invalid two-ID tag fixtures that failed before stepping; `kinetic-parity-main6dc/receipt.json` records inventory preflight failure before any cases ran. The completed run used legal four-ID tag teams without replacing those failures.

### Latest targeted checks and fitted observations

The 19-file `0057f9` selection covers kinetic timing/recovery/response, movement/CPU, queue/input/guidance, observer metadata, release inventory, ropes, table recoil, object calls, continuity, fitted presentation, and ringwear. Commands and exact source blobs are retained in `native-main0057-delta`.

`signature-fixtures.log` records four full-rig, normal-motion timing-v3 fixtures. Nova/Chelsea rear lifts in both seats measured **263 mm** minimum head separation against a predeclared 250 mm minimum. Britt/Wrecking Ball front lifts in both seats measured **299 mm** maximum head step and **211 mm** hip step against predeclared 320/230 mm limits, with 18 support samples each. All four reached their own signature impact and preserved match state during pose evaluation. This is not a complete signature sweep, browser proof, or human motion approval.

All three production builds passed, with Vite's large-chunk warning retained. The `0057f9` inventory verified **231 files / 128,060,800 bytes**; `e729566` verified **231 files / 128,060,960 bytes**; final `31db431` verified **231 files / 128,070,007 bytes**. Each includes 23 distinct entry assets and exact copying of public files. Their separate `built-asset-inventory.log` files retain all hashes from `readDeploymentAssets('dist','public')`. This is local build/inventory evidence, not verification of deployed bytes or publication.

## FIFO replay and older-recording compatibility

Both FIFO audits completed. Exit 0 means current-source replay passed and older-source comparisons were recorded; it does **not** mean older-source parity passed.

| Source / receipt | Current-source replay | Older-source comparison | Explicit steps |
| --- | --- | --- | ---: |
| `866497a`, `fifo-replay-main866/receipt.json` | **6/6 PASS**, 624 complete-state comparisons: unmarked, recovery-v1, response-v2 × both seats | **4/4 CHANGED**, 416 comparisons: unmarked/recovery-v1 × both seats | 1,648 |
| `0057f9`, `fifo-replay-main0057/receipt.json` | **8/8 PASS**, 832 complete-state comparisons: the same three policies plus timing-v3 × both seats | **4/4 CHANGED**, 416 comparisons: unmarked/recovery-v1 × both seats | 2,060 |

The fixture uses actual `createMatch`/`step`, seed 424, close start, opposing Guard, Punch presses 1/2/3 on ticks 1/2/3, then directional Fly press 4 on tick 4. Options/input tape survive JSON round trip, and complete states are compared without projection or tolerance. Verified source blobs and lossless divergent/final state captures are retained. All older-source cases first diverge at **tick 4**: current FIFO preserves and starts all four presses; `16ebb8ade0f544f4b890ed9c3d1f702504ff86a8` cancels pending presses 2 and 3 when Fly replaces the tail. This is an authority difference.

The older source implements neither response-v2 nor timing-v3; those older-source comparisons are not applicable. These bounded audits do not qualify every pre-PR105 recording, seed, sequence, takeover, transport, or browser input. The historical pre-FIFO parity pass does not erase this divergence.

`fifo-compatibility-recommendation.md` proposes an independent serialized queue selector: absent selects exact pre-PR105 behavior; fresh cards explicitly select FIFO. That repair, preservation through recordings/takeovers/rooms, and its qualification remain unimplemented. Unmarked FIFO-era recordings are intrinsically ambiguous: identical saved rules/options/seed/input envelopes can refer to different queue implementations. Kinetic policy cannot reliably identify their origin. Future classification needs trustworthy external provenance, the original recording, and replay verification.

## Browser results on `866497a`

The runs used Chromium **158.0.8127.0**, built static preview, one Playwright worker, and SwiftShader. Each source manifest identifies `866497a4447de8822d42b3589ddd5b268a9b822a+final-polish` and the exact test revision used.

| Retained run | Actual result |
| --- | --- |
| `browser-core-main866` | **7 PASS, 1 FAIL:** four focus and three startup cases passed; the initial kinetic scheduler missed the reply window. |
| `browser-selected-main866` | **16 PASS, 1 FAIL:** five launchers, keyboard Quick opening, expressions, both arena-life cases, referee, two native-audio checks, three first-bell cases, and rotation passed. Touch Quick opening timed out at 180 seconds. |
| `browser-final-main866` | **2 PASS:** revised kinetic input scheduling and the separate full-speed liveness journey. |
| `browser-touch-main866` | **FAIL:** touch opening timed out again with a 360-second software-only outer budget. |

Across 26 distinct selected cases, **25 passed and one remains failed**. Initial kinetic and both touch failures are retained; reruns are not extra distinct passes. First-bell regressions pin only booking RNG seeds 1/133 through normal UI. Audio checks use the production module with native offline Web Audio, not physical listening. Startup cases deliberately deny dependencies/capabilities; the missing-dependency test needs built preview. Kinetic and liveness use ordinary unseeded bookings without clock advancement or match-state injection.

### Held Escape and focus

Historical `0042add` baselines reproduced two failures: held Escape resumed Pause from tick **49 to 64**, and repeating Escape after closing Controls resumed Pause from **109 to 124**. `held-escape-baseline/receipt.json` and its journey summary retain both. The upstream `!e.repeat` guard preserves native Controls dismissal and fresh Escape behavior. All four upstream focus cases passed on `866497a`, including the combined held-key regression. Those transitions do not establish the cause of the original freeze.

### Kinetic cue, queued reply, and rendered outcome

The initial test observed five legal Dodge cues at age 14 but delivered native K **0.68–1.13 seconds later**, after Dodge ended. Those Kicks started directly instead of queuing. Attempt 5 was interrupted by the CPU: Q arrived during stun and was rejected as busy. Original source, traces, and failure remain in `browser-core-main866`.

The revised test pre-arms a one-shot DOM-cue notification to Node, which sends native K while Q stays held. The callback is fenced to the page/frame and attempt; submitted input completes before cleanup/rearming. Observers read diagnostics/DOM. Qualification still requires the visible cue and Dodge at the actual trusted, nonrepeat keydown, one queued receipt, one start within 1–6 ticks, matching press/action identity, articulated motion, and one legitimate outcome. Notification alone cannot pass it.

The rerun qualified on its **first attempt**: native K arrived at tick **81**, Dodge age **15**, with the visible cue; press 2 queued at **82** and started `switch_air_kick` at **83**, action instance 3. Four rendered samples supported that action, articulation **0.6805**. One hit on defender 1 occurred at tick **95**, loss **1.38**. Page errors, tracked asset failures, runtime faults, invalid evidence, duplicate impacts, and loss-on-miss counters were zero. The all-card maximum frame gap was **5.393 seconds**, so this pass is not cold-start, latency, or liveness qualification. Raw evidence/screenshot are under `browser-final-main866/decoded-attachments`.

### Bounded active-combat liveness

The separate liveness case observed **601 authority ticks / 10.017 simulated seconds over 89.879 wall seconds**, approximately **6.687 ticks per wall second**, at configured 1×. It retained 34 observations and nine articulated post-opening strike instances. Maximum observation gap was **4.586 seconds**, maximum sampled render gap **1.643 seconds**; active heartbeat checks remained within five seconds. Page errors, tracked asset failures, runtime faults, invalid evidence, duplicate impacts, and invalid/missed damage were zero.

Startup is separately marked **unqualified**, with a pre-observation frame gap of **5.678 seconds**. Motion warnings remain in the raw report. The pass establishes bounded active progress, not real-time 60 Hz, cold start, physical-device performance, a long soak, or closure of the reported freeze.

### Touch failure and observation budgets

Touch failed at 180 seconds and again on an isolated 360-second rerun. The latter's retained snapshot shows a normal **Queen of England pinfall**, **44 simulated seconds / 21 hits**, and **4:17** clock. This demonstrates substantial progress but does not satisfy the 32-input journey or identify the pending operation. It produced **no custom finally telemetry attachment**; raw Playwright report/log/screenshot/error context remain in `browser-touch-main866`.

The distinct Quick launcher baseline on `0042add` passed automatic startup but exhausted its final 18-second observation at 4:55; the failure page later showed 4:54. Only that launcher's final post-input wait now allows **60 seconds with `FRWF_SOFTWARE_COMPOSITOR=1`**. Normal rendering and pre-input startup retain 18 seconds; the `<294` target is unchanged. This launcher passed on `866497a`.

The final Quick-opening harness restores the original **180-second outer budget** and bounds each native touch tap at **five seconds**. It writes incremental NDJSON before and after each native input and each existing clock read, so a global timeout cannot erase the last requested operation. One bounded read-only failure snapshot captures the overlay, clock, controls, and hit targets. Primary failures survive diagnosis, attachment, and teardown errors. Four per-batch clock assertions and the final clock assertion retain 18 seconds each and all 32 native inputs; early match completion cannot substitute for success. The earlier unsuccessful 360-second experiment remains in the evidence.

The fresh `browser-opening-main0057` run passed the keyboard case: **32 completed native inputs**, all four batch clock checks, final clock **293 seconds**, and no page errors. The touch case failed in **25.4 seconds**, on its **first Kick**, with zero completed native tap calls. Playwright had already confirmed the button visible, enabled and stable, scrolled it into view, and reached **performing tap action** when the five-second action deadline expired. The failure snapshot shows **4:58**, hidden overlay, visible/enabled primary controls, and each center hit test reaching its intended button. Both incremental NDJSON and summary attachments survived.

This latest observation does not support a hidden post-pinfall control as its cause. Native call completion was not observed; the report does not establish whether a touch event reached gameplay authority, identify a browser-engine defect, or prove the original freeze. No forced tap, fabricated event, bypassed visibility check, or early-result pass was substituted. The retained first-bell and rotation passes cannot replace this unresolved 32-input route.

## Latest browser and publication evidence

| Final evidence on `0057f9` | Status |
| --- | --- |
| Fresh local kinetic journey requiring observed `timing-v3` | **PASS** in `browser-final-main0057`. First attempt: trusted K at Dodge age 14/tick 80; press 2 queued at 81 and started `front_kick` once at 83, instance 3. Four rendered samples, articulation 0.9639. One short miss at tick 104 with zero loss; a legitimate miss satisfies outcome attribution without guaranteeing contact. |
| Fresh full-speed liveness | **PASS** in `browser-final-main0057`: 617 authority ticks / 10.283 simulated seconds over 98.726 wall seconds, 6.250 ticks per wall second, 34 observations and four fresh articulated strike instances. The original 30-second/600-tick requirements and five-second thresholds are unchanged. |
| Fresh desktop arena-life journey | **PASS** in `browser-final-main0057`: native Kick, approach, real grapple and Slam with event-linked venue/crowd presentation. Actual throw/impact evidence and both screenshots retained. |
| Fresh Quick-opening keyboard and touch diagnostics | **1 PASS / 1 FAIL** in `browser-opening-main0057`: keyboard completed all 32 inputs; touch first native tap exceeded its five-second deadline. Original failure, call log, DOM diagnostic, screenshot and incremental progress retained. |
| Publication to main and published-source verification | Exact published commit/tree, expected-parent update, remote read-back, hosted checks and serving observations belong in the detached `publication.json` receipt and evidence-bundle README, avoiding a self-referential commit SHA in this file. |

The three latest browser cases passed with Chromium 158.0.8127.0, SwiftShader, one worker and built static preview; the receipt pins `0057f902b73b819b942e69f26d2becb7ae4443e3+final-polish`. Liveness maximum active frame/input/authority/render heartbeat gaps were 1.572/3.126/1.570/1.559 seconds; the maximum observation gap was 4.968 seconds. The retained pre-observation frame gap was **6.267 seconds**, explicitly unqualified startup evidence. The kinetic all-card frame gap was 4.191 seconds. Both journeys recorded zero page errors, tracked asset failures and runtime-error logs; their evidence-integrity assertions passed. Screenshots show actual rendered combat and recovery, without establishing hardware frame pacing or complete motion acceptance.

The completed latest native/build and browser checks have the distinct scopes above. No whole-suite, hosted-release, or production acceptance claim is made by this source report; publication and serving evidence is recorded separately.

## Remaining acceptance limits and hosted checks

The original approximately five-second freeze remains open. Measured startup gaps and unresolved touch remain visible alongside successful active-combat checks. Physical devices, hardware timing, sustained soaks, and production acceptance are not established.

Hosted GitHub Actions was blocked before runner startup on [run 50973743721](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50973743721), source `16ebb8`. Visible annotations identify failed account payments or a spending limit; the exact account condition is unestablished. `hosted-ci-diagnosis.json` retains that observation. No billing settings changed or rerun was triggered during diagnosis. Local qualification does not make that hosted run successful.

The separate `6dc6d2` Cloudflare check was a **branch preview**: build passed, then `wrangler preview` failed with error 10067 at the 500 Durable Object namespace limit, 484 owned by previews. `cloudflare-preview-diagnosis.json` retains the observation. It does not establish failure of main production deployment; no previews, namespaces, settings, or billing data changed.

PR #105 is merged and preserved. Its earlier hold recommendation is historical, its bounded older-recording divergence remains reproducible, and the serialized boundary remains unimplemented. This report does not change `docs/CURRENT-STATE.md` or declare the feature freeze closed.

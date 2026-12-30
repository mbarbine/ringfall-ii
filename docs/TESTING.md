# Testing, Playwright and release evidence

## Project Renaissance

Use the [qualification matrix](renaissance/QUALIFICATION-MATRIX.md) with the original qualification plan. The additional local commands and scope limits are documented for [combat and rooms](renaissance/COMBAT.md), [graphics](renaissance/GRAPHICS.md), [motion and retention](renaissance/MOTION-PIPELINE.md), [physics](renaissance/PHYSICS-CONTRACT.md), [training and inference](renaissance/LEARNING.md) and [performance](renaissance/PERFORMANCE-BASELINE.md). Run `npm run test:renaissance` for a focused component pass. A local observation cannot supply an F receipt or a human decision.

## Dockyard regression gate — December 29

The mandatory `npm test` runner now includes `tests/dockyard/*.test.mjs` alongside the existing root tests and required tool suites, under the same checkout lock and serial Node execution. It checks that the episode, native, response and decision suites exist before starting. Additional Dockyard `.test.mjs` files are discovered automatically. Any failure prevents the downstream fight card; nested deployment runs preserve their caller's lock.

```sh
# package.json — focused Dockyard checks
npm run test:dockyard
npm run test:dockyard:python
```

The first command runs the Node component suites with the real fitted roster assets and Git source identity. The second runs the existing Python unittest discovery separately, honors `PYTHON` with a `python3` fallback, and requires the optional pipeline environment and FFmpeg described in the [Motion Lab guide](../tools/dockyard/README.md). Python is not an implicit dependency of the ordinary Node gate. Browser, public-route, native-device and full release checks remain separate. See the [December 29 reconciliation](CURRENT-STATE.md#december-29-main-reconciliation-and-dockyard-test-gate) for source pins and scoped results.

## December 26 modernization checks

Run `npm run test:refinement` (offline cohort analysis, transactional scheduling, exact-checkout runner) and `npm run test:platform-audit` (read-only provider fixtures). On the integrated runtime branch additionally run `npm run test:infra` and the original mandatory build, native, browser, visual, room, replay, device and soak commands. The scoped reruns passed 9/9 refinement and 39/39 infrastructure; the most recent exact PWA component rerun was 204/205, with one prior-pack preparation failure and a diagnostic-only 205/205 repeat. Keep both results. Neither fixture coverage nor provider builds establish full release acceptance. The six-hour ledger, evidence schema and promotion boundary are in [AI refinement and scheduling](AI-REFINEMENT-AND-SCHEDULING.md). Full-scope development is approved, but F00–F10 user invitation and independent runtime promotion remain gated.

## Engineering acceptance before user testing

The [user testing guide](USER-TESTING-EXPECTATIONS.md) specifies setup, input, repetition, visible result and failure conditions for U01–U20. Before inviting the full pass, all F00–F10 engineering batches must reach **accepted, pending user testing**. Physical-device results, the user's judgment and final release authorization remain distinct pending gates; this does not close or replace the original charter/program qualification.

Run the finite evidence-accounting check with the exact candidate and a detached receipt:

```sh
# tools/check-stabilization-batches.mjs
npm run check:stabilization -- --revision <full-candidate-SHA> --receipt /absolute/path/candidate-receipt.json --json
```

The [machine-readable contract](evidence/stabilization-batch-contract.json) enumerates eleven batches, 36 batch checks, all 539 existing move IDs, five move criteria and sixteen mandatory stages. Each evidence record identifies its exact revision, observation time, scope, case IDs, evidence layer, artifact digest, source references and result. Conditional events and aliases must identify their initiating action; they are not omitted or counted as extra independently selectable moves. An unrelated passing record cannot mask a failed or skipped requirement.

Exit 0 means the submitted engineering receipt is consistent and complete; exit 1 means acceptance is held; exit 2 means invalid input, source identity or evidence. Omitting `--receipt` reports HOLD without inventing a receipt. The CLI requires a clean checkout of the exact revision for real receipt accounting and checks local artifact digests and committed source references. HTTPS references are syntax-checked, not fetched. Reviewers still verify their contents and the truth of every attestation. A synthetic fixture passing the checker is a tooling test, not game acceptance.

| Command | Scope | Result boundary |
|---|---|---|
| `npm run check:stabilization -- --revision <SHA> --receipt <file> --json` | Exact-candidate F00–F10 engineering receipt | Accounts for the sixteen stages, 36 batch checks and complete 539-ID ledger; it does not run those stages |
| `npm run qualify -- --revision <SHA> --receipt <file>` | Local orchestration plus original 38-group charter receipt | Executes its thirteen-stage plan and retains local evidence; it does not establish stabilization handoff |
| `npm run qualify -- --scope program --revision <SHA> --receipt <file>` | Same local plan plus 62-group program receipt | Includes phases 11–20 accounting without changing the freeze or authorizing production |

The local wrapper's plan and the stabilization stage inventory have different purposes. Preserve separate evidence for reciprocal policy checks, combat review, replay and both endurance stages, plus every required batch and move criterion. A `local-checks-passed` wrapper result does not submit or pass the stabilization receipt. Report **accepted batches / 11**, **complete IDs / 539** and **passed stages / 16** from that candidate's checker output; these are engineering evidence measures, not percentages of game implementation, visual realism or user satisfaction.

Do not invite user testing from aggregate counters, old screenshots, different graphics presets, a staged pose atlas or unavailable runs. For performance comparisons preserve graphics, render dimensions, animations and effects. Capture measurements without competing geometry/native suites or another renderer workload, and record the browser backend. Software Chromium does not certify native-GPU, physical-touch, controller, thermal or WAN behavior.

[Mesh traversal, fitted bodies and garment intersection checks](evidence/mesh-physics.md#reproduce) cover the current rules 39 traversal policy.

[Extreme kicks and compressed grapples](evidence/extreme-contact.md) covers the 36 remaining garment flags and consecutive contact ticks.

## Full-quality frame and room-input diagnostics

The [December 24 performance/multiplayer receipt](evidence/performance-multiplayer-2026-12-24.md) separates exact-output CPU optimization, real browser presentation, actual loopback transport and native/physical-device evidence. The [profiling guide](PERFORMANCE-PROFILING.md) defines the optional phase, draw, elapsed-query and renderer-label fields and their limits. Metrics do not control quality or authority time.

### Selected traversal compiler: scoped source qualification

Local pin **`41c21740b1174326e59d9422939f24ea1bdcf563`**, tree **`6b0c4db0b6187b606a918f4d8f280c3569e6b38b`**, adds `src/cloth-sweep.js` traversal compilation, `tests/cloth-sweep-program.test.js` and its fixed reference JSON to parent `dd10b0f9`. The runtime module SHA-256 is `469c38187a4906017e525b7206b67cd46ff69061444065b84f7de649a85da06d`, identical to the isolated measured candidate. This changes garment runtime; the completed `327f84cd` full suite remains historical. The new [exact-source integration receipts](evidence/performance-multiplayer-2026-12-24.md#exact-source-integration-receipt--41c21740) record targeted passing checks, not a full-suite rerun. Later preview publication and the bounded native observation are recorded in the [delivery/native addendum](evidence/performance-multiplayer-2026-12-24.md#delivery-and-native-addendum--5c57e7cb). They do not supply a matched FPS improvement, endurance or physical-phone acceptance.

The isolated experiment passed eight focused semantic comparisons and **362 complete original-rig pose/contact comparisons**. Its final portable suite passed **nine tests**, including a valid balanced **8,192-face** disconnected tree that triggers entry-budget fallback during construction without running collision passes. The fixed reference covers feature/root/contact/pass order and complete numeric bytes, including same-tick changes, rewind, quiet transitions and asymmetric self/pair/self use. It does not require dead leaf visits to remain unchanged.

```sh
# tests/cloth-sweep-program.test.js
node --test tests/cloth-sweep-program.test.js
```

The integrated pin passed **58 geometry/contact tests** (39,229 ms, including the portable compiler cases), **25 input/metrics tests** (2,053 ms), a separate **362/362 original-rig equivalence comparison with zero mismatches** (43,130 ms), edge build/dry-run (10,721 ms), local inventory (1,233 ms), modern-boundary checks (290 ms) and **five actual-client room-input checks** (7,080 ms). Every `compiler-41c21740-{geometry,input-metrics,equivalence,edge,inventory,modern,input-rooms}.json` wrapper records clean, unchanged source/tree before and after. Durations are stage runtimes, not input latency or new performance measurements. Build `56ac2139ee6ddb4ef27dc749` verifies 248 static files / 130,144,739 bytes and 246 offline files / 130,053,541 bytes locally; remote delivery/bytes remain separate.

The isolated five-scene run lowered full-pose means **3.92–6.20%** across 830 measured poses per source and 24/25 round means; rear-hold p95 worsened **2.94%**. These bounded CPU results are not a native FPS or statistical-significance claim. Do not add the self-sweep phase to a nested shell-refit duration. The exact-source equivalence rerun supplies output agreement, not a second timing comparison. Keep applicable browser/native observations and the historical failed journeys separately scoped.

Construction adds **1.580–6.407 ms** to measured constructor medians and **286,344–419,628 bytes** of persistent program buffers per measured garment. The **1 MiB** cap applies only to added start/end/code typed buffers; temporary `size`/`raw` arrays, JavaScript spare capacity and peak construction memory are additional and unmeasured. The hierarchy compiles lazily at a first finite-tick solve and recompiles after reduced/nonextended policy clears `m.sweep`; first-use measurements are sequential calls with preloaded rigs, not cold browser joins. Supported factories keep indices and welded representatives immutable. Future topology changes must rebuild the hierarchy; the fallback guards do not make arbitrary post-construction mutation safe.

### Room transport and actual-browser evidence

`npm run test:rooms` builds once and runs both the established HTTP/WebSocket scenarios and `tests/rooms-input.integration.mjs`. The latter uses the real `joinRoom.sendInput()` sender and independent v4 sockets to check the host's first post-join Punch after a lobby neutral, both seats' independent press IDs, automatic guest resume with preserved host ownership and the existing public projection. Its observer records outgoing numbers without creating them. Opponents may see ordinary started-action receipts; their queued commands, private choices and input queues remain hidden. It verifies a newly spawned local Worker, keeps persistence isolated and writes a bounded receipt without room tickets or raw invite URLs. This extends the existing room stage; it does not add another acceptance denominator or claim keyboard/touch rendering coverage.

For a focused transport run against an already built candidate, set `FRWF_ROOM_INPUT_OUTPUT` to a new absolute receipt path and run `node tests/rooms-input.integration.mjs`. `FRWF_ROOM_INPUT_WORKER_ROOT` can select a separately verified immutable baseline; the receipt records client and Worker source identities independently.

The actual browser cases are `tests/browser/frame-timing.spec.js` and `tests/browser/multiplayer-input.spec.js`. The frame-timing case keeps High detail, normal motion and the full 1600 × 1000 buffer, checks optional stats and pause/resume, and retains its mandatory **10-second screenshot** and **5-second post-Resume readout visibility** deadlines. It subsequently opens Controls through the Paused overlay for the stats-off check and requires resumed clock progress with the readout hidden. The retained `9b53dcfd` run exceeded the screenshot deadline and then failed the post-Resume visibility assertion; later stats-disable assertions were not reached. Both failures remain part of that result.

The multiplayer file keeps two separate journeys: ordinary immediate guest admission, and admission after a genuine lobby focus loss plus a new neutral packet. They share the same three keyboard/touch attack cycles and unchanged **10-second terminal-decision** deadline. The focus journey additionally requires observed host focus true-to-false and a new neutral packet; a headless backend that keeps every page focused fails that prerequisite. Passing ordinary admission cannot qualify focus or automatic recovery. Both journeys use independent desktop/emulated-touch contexts and the real local Worker, pressing the host's first attack before waiting for the guest's renderer to finish loading. Continuous trace screencasts/snapshots are disabled for these focused cases; actual screenshot, input and startup deadlines remain explicit. A static preview skips multiplayer and cannot qualify room behavior. Physical Mac/phone, WAN, sustained-play and native-GPU gates remain distinct.

The clean local **`dd10b0f9d9a90360085766a423de4103b2802ebf`** run completed with **zero passes, two failures and zero skips**. It changed only the multiplayer fixture from parent `9b53dcfd` and was unpublished at that run; the earlier verified engineering-preview checkpoint is `9b53dcfd`, observed December 24 at **22:40:12 UTC / 17:40:12 EST**. The strict case failed genuine focus/new-neutral before guest admission or attacks. The ordinary case admitted both v4 seats and observed host Punch `pressId 1`, transport sequence 3, but no terminal decision within 10 seconds; guest touch and later cycles were not reached. The earlier `327f84cd` Node/card and local socket results keep their original source pins and do not make either browser case pass. `followup-gates-dd10b0f9.json` retains the separate attempts and narrow native UI observations. The later `41c21740` compiler's scoped integration passes do not relabel either browser failure.

The separate `room-authority-diagnostic-dd10b0f9.json` pins the same frontend/fixture plus a deliberately modified local logging Worker. That Worker admitted host Punch `pressId 1`, transport sequence 2, at tick 1475 and produced started receipt sequence 1 at tick 1476, **20 ms after ingress**. Its 73-character measurement is JavaScript `e.data.length`, not a general UTF-8 byte count. The fixture's latest host sample was still tick 1164, so its observed sample history did not yet contain the decision tick. This distinguishes authority processing from the observer's progress in that run; it does not locate delay within socket delivery, application/browser scheduling, CDP or observer scheduling, and it does not prove a GPU cause. Logging can affect timing, the browser deadline still failed, and the diagnostic is not a clean-source pass, a hit, physical-input latency, a full six-action journey or resolution of the original phone report. Preserve client/Worker hashes independently and keep capabilities/private payloads out of curated evidence.

## Progressive web app qualification

The December 24 [fast-entry and adrenaline contract](FAST-PLAY-AND-ADRENALINE.md) adds U19/U20. Its component tests cover authority thresholds, ordinary-input activation, exact expiry, costs, saved reserve, historical cards, normalized booking and private network state. Actual-browser tests must use native disclosure controls for the reorganized desk. The replay case uses the retained ordinary-input fixture at High detail and unchanged resolution, including the visible countdown, mandatory capture, expiry and continued progress; an unavailable or failed capture remains a failure. Host/join UI routing and local Worker HTTP/WebSocket integration are distinct from actual two-device WAN acceptance.

The [PWA guide](PROGRESSIVE-WEB-APP.md) defines current/emerging support, local versus connected features and update/storage ownership. [U18](USER-TESTING-EXPECTATIONS.md#u18--installation-offline-play-and-updates-f09-f10) is an additional F09/F10 acceptance family. It does not replace the existing finite receipt, 539-move accounting or full-program gates.

The mandatory local `npm test` includes the existing PWA client, worker and secondary-entrypoint tests through `tests/*.test.js`, and explicitly includes `tools/tests/pwa-build.test.mjs` once in the same locked run. The mandatory unfiltered `npm run test:browser` already includes all three PWA browser spec files. The focused commands below are available for scoped reruns; they are not additional duplicate stages in the sixteen-stage qualification inventory. A runner that stops at an earlier failure has not executed its later stages.

```sh
# package.json — PWA component, worker and build contracts
npm run test:pwa
# tests/browser/pwa.spec.js, pwa-update.spec.js and pwa-secondary.spec.js
FRWF_STATIC_PREVIEW=1 npm run test:pwa:browser
```

Use the actual production build because development serving intentionally does not register the worker. The normal Playwright configuration builds and starts its server. Run it in the same process/network environment as its browser; do not point an isolated browser at an unreachable preview started in another tool environment. Keep renderer diagnostics and CPU-heavy qualification suites out of the same measurement interval.

| Layer | What the receipt must establish |
|---|---|
| Build | Deterministic complete asset inventory; actual original bytes/digests; required static shell closure; manifest/icon/screenshot references; missing dependencies fail the build; no source-art transformation |
| Worker | Coherent documents/assets; no API/mutation/WebSocket caching; integrity/version rejection; media byte ranges; partial/quota/eviction recovery; cancellation; unrelated cache/save preservation; denied and failed activation release; concurrent clear/download/update ownership |
| Client | User-gesture installation, bounded registration lookup/retry, current status and mutation ownership, deferred launches, idle leases, explicit reload, persistence denial and wake-lock races |
| Secondary entrypoints | Render Lab loading/cancel/disposal and GPU bout/end/export ownership; Archive availability follows admission/update locks while desk return stays reachable; Exhibition preserves received routes and app controls through show loading/capture; actual idle lab pages consent through the delivered worker |
| Real browser | Visible/keyboard-usable desktop and narrow layouts, original-quality full download and offline reload, actual local input/render progress, API failure remaining an API failure, cache eviction/removal, and a two-release/multiwindow update journey |
| Physical browser/OS | Actual Home Screen/Dock/Windows installation, native UI/share/launch behavior, WCO system controls, Safari/Firefox fallbacks, touch, power/visibility lifecycle and storage pressure |

The detached stabilization receipt must explicitly map F09's `pwa-automated-contracts` check to candidate-specific **source and component** evidence, and `pwa-browser-lifecycle` to actual **browser** evidence. The first check requires `pwaContractFailures = 0` and `pwaContractSkipped = 0`; the second requires `pwaBrowserFailures = 0` and `pwaBrowserSkipped = 0`. Missing checks, required layers or measurements hold F09 and therefore F10. These counters supplement positive execution evidence: identify the actual case IDs, source files, build/inventory identity, reports and artifact digests. An unrelated aggregate pass or zero counters alone cannot establish the required observations; reviewers still match the declared cases to the attached reports.

Account separately for desktop metadata/layout, narrow install fallback, complete original-quality offline reload and Kick start/frame progress, eviction/removal, multiwindow update, and idle Render Lab/GPU Arena maintenance. Preserve each case's limits: a storage sentinel is not a complete progression migration, an idle lab is not an active renderer qualification, and simulated install guidance is not OS installation. F10's guide must identify the remaining named browser/OS/device cases. User testing, physical-device acceptance and release approval remain explicitly pending; the engineering checks do not declare all U18 cases passed.

For every browser case retain the source SHA, inventory build ID, URL, browser version/backend, CSS viewport, drawing-buffer dimensions, graphics/effective-quality setting, normal/reduced motion, shadows, network state, worker controller/active/waiting state, cache inventory and exact pass/fail/not-run result. Keep page errors, failed critical assets, screenshots, trace or joined action receipts as applicable. The readonly loopback `frwfPwaEvidence()` snapshot supplements the ordinary gameplay/arena observers; it is not itself a passing result.

The [December 24 recovery receipt](evidence/pwa-recovery-2026-12-24.md) adds three production-page journeys: one stalled registration lookup with visible recovery and a retained Quick route; one actual CacheStorage read held across normal removal; and an Exhibition received link dismissed, delivered again and followed with native Enter. The registration fixture must first establish a visible Match desk and hidden game while admission is blocked, then require the game to appear before checking that its loading overlay has cleared. A known build ID alone does not establish admission. Archive's native disabled state follows the same admission/update lock as its existing navigation guard; normal offline downloading still permits navigation and Match desk remains reachable.

Keep status and operation-order coverage in the component layer: delayed reads after newer reads/progress/removal, retired downloads after cancel-and-clear, retired clears after a newer download, and old cancellation replies after peer-window removal. Exact own-clear identity must preserve its legitimate completion in either channel order. Booking and capture must never restore or disable controls owned by the separate app aside. These fixtures must retain their reproduced failure and corrected result; they do not replace actual browser or device evidence.

Exhibition's browser fixture injects LaunchQueue consumer delivery, not native OS launch behavior. It retains its mandatory 10-second screenshot requirement. If capture fails, record that failure, continue the later dismissal/navigation observations where possible, and rethrow the original capture error; later working interactions do not turn the case into a pass. The existing original-quality offline screenshot and recovery deadlines also remain unchanged.

The offline gameplay fixture downloads the real complete inventory, disconnects the browser, reloads the real page, verifies cached media ranges and API behavior, enters the existing Ten kicks drill, presses K and requires an actual started Kick receipt plus advancing fitted frames. It retains High detail (`cinema`), normal motion, shadows and the full 1600×1000 drawing buffer for its 1280×800 desktop setup. Its successful route does not establish full-duration smoothness or native-GPU/device performance.

The update fixture serves two coherent versions of the real built app. Its second HTML includes an inert marker and updated inventory; simulation and graphics code remain identical. It must prove that an active game in another window blocks activation, a hidden idle page can consent, the Archive window can reach Match desk, no page reloads automatically, old documents cannot start a new game after activation, and an explicit reload obtains the new build. Record an absent, timed-out or failed branch honestly. Unit-only failure recovery and physical installed-window behavior remain separate evidence.

Keep a first-install interruption, offline-pack cancellation/resume, failed download, cache eviction, and post-update incomplete-pack case in the acceptance set. A previously full old pack cannot certify new-build readiness. No notification permission, file handler, share-target import or queued combat delivery is expected; those workflows are not declared by this pass. Physical Safari/Android/Windows/Firefox/WCO and preview-API checks remain pending until performed on named devices. No full user test or release is invited from this section.

## Expanded cinematic and platform evidence

[Quality rubric and matched reference review](CINEMATIC-QUALITY-BAR.md) · [Cross-host conformance strategy](COMBAT-SIMULATION-PLATFORM.md) · [Spatial device acceptance](SPATIAL-AR-ARCHITECTURE.md). Future SDK tests must demonstrate same-tape deterministic parity across two host prototypes; optional AR requires actual supported-device, consent, tracking-loss/fallback and replay equality. Keep all original gates, record not-run, do not substitute comparative videos for real gameplay.

## Proposed end-to-end qualification flow

![Proposed performance and release evidence architecture](architecture/png/20-release-quality.png)

[Future tooling and performance recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [Architecture atlas](architecture/README.md). Current gate limitations remain open; this diagram is a proposal.

Qualify the actual game, not just selector arithmetic. Use a full authorized checkout, original GLBs, npm lockfile and installed dependencies; source retrieval alone cannot test the complete application. The owner-directed December 24 policy runs acceptance locally and uses the deployment wrapper's `--fast` mode in Cloudflare. The retained Actions definitions specify Node 26.15.1 with npm 12.2.3 and `npm test` parity on Node 24; both workflows were observed manually disabled on December 24. Package minimum is ≥22.19. Record the actual local runtime. No fake pass, missing asset replacement, blind baseline regeneration or skipped mandatory stage presented as green.

## Reproducible runbook

`npm test` and every mode of `./cloudflare-deploy.sh` share an exclusive
`.frwf-checkout.lock` directory. A second run exits before it can reinstall
dependencies under an active test. The full deploy keeps the lock while it
runs its own suite. Use separate worktrees for parallel runs. Standalone
`npm ci` and direct `node --test` commands bypass the lock, so run them
sequentially. If a process was killed, confirm no test or deploy is still
running in this checkout before using `rmdir .frwf-checkout.lock`.

```bash
git status --short
git rev-parse HEAD
npm ci
npx playwright install chromium
npm run check:modern
npm run test:controls
npm test
npm run test:legacy
npm run verify:archive
npm run verify:art
npm run build
npm run test:timing
npm run test:contact
npm run test:rooms
npm run test:gameplay-evidence
npm run test:browser
npm run test:fight-lab
npm run test:fight-lab -- --policy variety --gate
npm run test:fight-lab:reciprocal -- --gate
npm run test:show
npm run audit:unleashed
```

Record SHA, clean/dirty tree, Node/browser, lockfile, asset digests, command, exit code, duration, counts/skips, seeds, settings, raw artifact and reviewer. Failed/missing evidence blocks applicable acceptance. Collect unrelated safe evidence after failure without marking unrun stages pass. Full suite includes card. Run existing roster/ground/standing/grip tools per [tool catalog](../tools/README.md). No deployment implied.

The two Fight Lab gate commands above exercise the existing offline `variety` comparison. They do not activate that policy in production or certify the default live `brain-v1` behavior; that still requires its own integration journeys. Keep `--gate` so a failed comparison produces a failing process result.

Also run the original `npm run test:fight-lab` diagnostic and preserve its full `pressure`, `variety`, and `counter` reports, including failed comparisons. That report does not replace either gated command.

## Local combat review

After installing dependencies and Playwright Chromium, run `npm run test:combat-review` from the repository root. Set `CHROMIUM_PATH` to use an existing compatible Chromium executable. The command checks the [audit](research/combat-atlas/README.md#what-remains-open), fixture limits, stale controls, generated sheets and fitted poses. The [corner test](../tests/corner-cable-contact.test.js) checks the wrist positions of four fitted wrestlers at all four posts against the cable coordinates, including a supported step and hand release. Then it exercises the offline viewer and real input queue in Chromium. It stops on the first failed stage and never rewrites evidence. Use `npm run test:controls` for the broader controls suite.

The isolated browser fixtures use the shortcut DOM, simulated starting positions and the normal match stepper. Full match entry, live rooms, real devices and visual signoff remain separate checks.

### Standing hand strikes and kicks

Run `node --test tests/standing-strike-detail.test.js` to check the 60 Hz pose solver against the contact landmarks recorded on [31c255fe](https://github.com/mbarbine/plathorm-FRWF-2/commit/31c255feb5c926caf8d242321d7afc91f26e6a38). The main fixture uses Chad and Dale in the Dome, seed 17. It sends 10 hand and 11 kick commands through local input and records clean, guarded and out-of-range outcomes. A further 18 takes exercise seat two with Wrecking Ball and Chelsea on light rigs.

Run `node tools/standing-strike-review.mjs > strikes.json` to export the main fixture. Each take includes the input, selected action, match event, first ready frame and both sets of world-space joints in millimetres. Frame zero is the input tick. Subtract `started` from the event tick to locate the resolution. At 2.8 m three inputs select a different kick, so compare the actual `action` and outcome before matching poses.

Review the active wrist or ankle, opposite guard, knee bend and return to stance. The fixture checks joint travel and timing. Use the rendered gameplay tests for mesh clearance, silhouette and real control delivery. Run `npm run test:timing` separately for the roster combo and block checks.

### Strike mechanics and headbutt fit

Open the [matched strike review](evidence/reviews/FRWF2-Strike-Mechanics.html) offline. Compare the Chad–Dale roundhouse at contact on tick 15 and during recovery on ticks 22 and 24. The two takes use the same keyboard route, 1.38 m start and fixed camera. The research queue reflects unresolved comparisons in [the semantic review](research/combat-atlas/semantic-review.csv) at capture time.

```sh
node --test tests/strike-delivery.test.js tests/presentation-lifecycle.test.js
node tools/headbutt-fit.mjs
node tools/capture-strike-mechanics.mjs test-results/strike-mechanics
FRWF_REVERSE=1 node tools/capture-strike-mechanics.mjs test-results/reverse high,other,tall
```

The roster check plays the existing headbutt at 1.10 m in both directions for every distinct pairing. It measures joint spacing and boot support at first damage. The boot check accounts for sole pitch around an estimated forefoot pivot. It cannot certify mesh clearance. The focused tests also cover guards, misses, wrist roll, kick recovery, limb lengths and replayed impact particles.

The capture tool uses the checkout in the working directory. To capture a baseline, run the same script by absolute path from a checkout of [80f9659d](https://github.com/mbarbine/plathorm-FRWF-2/commit/80f9659d247e87726423a16d96d4522bffd1d026) with dependencies installed. Use a separate output directory. Compare equal action IDs, contact ticks and camera sides. Each JSON file holds WebGL frames every second simulation tick and at first contact. Keep raw captures in test-results. Full-speed device review and the full geometry sweeps remain separate.

### Strike identity and full geometry sweeps

The strike delivery test also runs a continuous exchange from each seat. Ten discrete Punch commands must produce ten distinct presented action instances in order. The defender guards presses 2, 5 and 8. A repeated observation of the same event page must preserve identity and count health loss once. Both fighters get time to return to standing. This test does not measure rapid input buffering or browser frame rate.

```sh
node --test tests/strike-delivery.test.js tests/impact-evidence.test.js tests/visual-action-audit.test.js tests/visual-action-identity.test.js tests/turkey-dome.test.js
FRWF_GEOMETRY_SWEEP=close node --test --test-name-pattern='^different heights' tests/rig-contact.test.js
FRWF_GEOMETRY_SWEEP=1 node --test --test-name-pattern='^different heights' tests/rig-contact.test.js
```

The close sweep checks the selected high kicks at 0.74 m. The 1.10 m sweep covers eligible quick and heavy strikes. The spear uses a separate torso contact check. Each sweep reports its expected pair and strike counts at startup and progress after complete pairings. Require a successful exit with the full contact count before recording a pass. Run browser timing checks separately from these CPU-intensive sweeps.

For parallel bone measurements with restartable checkpoints, run both commands below. Use the full-gear tests above for cloth behavior.

```sh
node --test tests/rig-geometry.test.js
FRWF_SWEEP_WORKERS=4 node tools/rig-sweeps.mjs
```

The parallel runner selects the live mesh traversal policy. It uses the original fitted GLBs and the same warmup, simulation steps, poses, hit windows, joint lengths and gap checks. It omits final garment deformation. The parity test compares every named bone matrix at every sampled tick, then exercises known close-arm and knee failures with garments enabled. Neither the sweep nor that sample qualifies fabric or skin clearance across the entire cast.

Each completed ordered pair gets a checkpoint in `test-results/rig-sweeps/<digest>/`. The digest covers source, runner, locked dependencies, Node environment and fighter models. A failed pair produces no checkpoint. Repeating the command validates earlier results and retries missing pairs. Require exit 0 and a summary covering 506 ordered pairs at **each** distance, 19,734 close contacts and 127,512 standard contacts. Delete the matching result directory to force a fresh run. Each range also reports the worst pairing and strike. Its SHA-256 covers the range, roster-ordered pairs, strike IDs and row-major distances rounded to micrometres. See [the paired physics review](evidence/paired-physics.md) for the results.

### Guard, block, slip and duck

Fresh local singles store `guardPolicy=read-v1`. Unmarked recordings and online rooms retain their controls. Training can show the new reactions while keeping each drill's inputs. Angles below are relative to the line between the two fighters.

| Input in local singles | Expected response |
| --- | --- |
| Hold Guard or tap repeatedly | Ordinary cover costs stamina and balance. A short tap covers five ticks even while the timed catch is on cooldown. Attacks and running cancel that short buffer. |
| Tap Guard without a direction before contact | Catch an eligible strike during the eight-tick window. Release and press again after the 30-tick cooldown to rearm. |
| Tap Guard with a sideways push | A strong lateral input with three to six ticks left slips a deflectable strike in open space. A softer or earlier sideways catch can redirect. |
| Tap Guard while pushing away | Duck under a high swing on the same timing. Rising punches and descending heels still require a block. Against a low kick, away or down can check the shin. |
| After a confirmed slip or duck | Queue one Punch, Kick or Grab after the strike passes. The ordinary Dodge button keeps its independent action. |

Run `node --test tests/guard-response.test.js tests/guard-motion.test.js` to check both seats, rotated exchanges, returns, stamina, old cards, varied body sizes and world-space joint travel. These tests use fixed 60 Hz command sequences. They check wrist and boot landmarks and do not measure every mesh or clothing contact.

Run `node tools/capture-guard.mjs` with Playwright Chromium installed. Set `FRWF_CHROMIUM` to select a local binary. The input fixtures deliver keyboard, two-finger touch and simulated RB commands to the browser input adapter. Separate WebGL takes replay scripted commands from staged stances through the match stepper and fitted actors. The tool writes per-tick WebP data and event records in `test-results/guard`. Inspect the retracting fist as well as initial clearance. Use `FRWF_REVERSE=1` for the opposite camera, `FRWF_RIG=reduced` or `FRWF_RIG=light` for alternate rendering, and `FRWF_QUICK=1` for five landmarks per take. Physical devices and full match entry require their own checks.

### Ground entries and Quick Match touch delivery

The [changing pad witness](renaissance/COMBAT.md#touch-on-a-changing-pad) distinguishes a missed coordinate from a captured or admitted command. The standing preflight waits for the visible incoming strike and ground layout to clear before requesting each one-shot touch. A down outside the buttons on the game surface fails the test, including one that lands after the layout changed.

Run `node --test tests/ground-control-preview.test.js tests/ground-review.test.js tests/primary-touch.test.js` to check both seats, stamina boundaries, invalidated shortcuts, rope clearance, guarded lifts, apron alignment, local ground choices and the touch deadline. The combat review command also replays [32 defended takes](research/combat-atlas/README.md#ground-controls-and-defended-takes) and checks receiver joints against the original eight attacks. Keep the 66 unresolved catalog IDs separate from the recorded comparisons.

Run `npm run test:browser -- tests/browser/quick-match-opening.spec.js` to exercise the real Quick Match entry path. The touch test reads the center of the visible, enabled primary button at every press and checks the topmost element there before sending one native touchscreen tap. The target read and tap share five seconds. A hidden or covered control, a slow target read or a missed deadline fails the run. The harness never retries a press.

A software Chromium run at 390 × 844 recorded a trusted down and up on Kick while the original locator call timed out waiting for completion. The direct touchscreen path still requires the 32 ordered trusted pairs, matching pointer IDs, zero cancellations, no retained pointers, four clock advances and the final clock target. These observations measure delivery and clock progress. A landed attack needs its own match receipt and contact evidence.

### Chair and bin thrusts

On fresh local singles and training cards, pick up the chair or bin and
press **H** or tap **Thrust** within 1.5 m. Check each held action separately.
Guard + Punch still selects overhead. The old chair style name alone cannot
identify the contact.

- Run `node --test tests/object-context-calls.test.js tests/portable-next-command.test.js tests/object-strike-contact.test.js` for refusal, replay, both seats, response, grip and mesh checks.
- Run `npm run test:browser -- tests/browser/object-context-actions.spec.js --grep thrust` for the keyboard chair and touch bin journeys. Each must show one named strike, an articulated pair, health loss, recovery and a separate throw.
- Run `FRWF_CAPTURE_VERB=thrust node tools/capture-portable-contact.mjs test-results/thrust-p1` and repeat with `FRWF_CAPTURE_SEAT=1` and a different output directory. The isolated views use the native command clock. The middle frame for a dodge records the miss event.
- Review [the current coverage and limits](research/combat-atlas/README.md#portable-thrust-controls). The 32 historical route labels remain intact.

### December 22 bin contact and native touch evidence

[Bin sweep contact qualification](evidence/bin-contact-2026-12-22.md) records the
matched baseline/candidate geometry, continuity and full-input evidence. Run
`node --test tests/object-strike-contact.test.js tests/bin-final-use-presentation.test.js tests/portable-next-command.test.js tests/segment-triangle-distance.test.js tests/prop-presentation.test.js`
for the exact selected-leg triangle distance, unchanged chair controls, shared
clock envelope and first legal follow-through command. The 120 mm centreline
limit is separate from skin/cloth separation and a convincing low Guard.

`tools/capture-portable-contact.mjs` captures both shipping props through native
pickup, hit/Guard/miss and recovery frames. Use `FRWF_CAPTURE_SEAT=1` for the
other attacking seat and `FRWF_CHROMIUM` for an installed Chromium. The
`object-context-actions.spec.js` journey now includes the actual **Bin sweep**
shortcut alongside chair sweep and bin overhead. It retains native pickup,
placement, strike, recovery and subsequent throw assertions.

The Quick Match opening test requires all 32 native inputs and the original
clock checks. Its passive touch observer records trusted pointer/touch order,
matching pointer identities, cancellation, held pointers and event timing.
The opening tests retain action traces, sources, attachments and ordinary
test screenshots, with per-action trace screenshots and DOM snapshots
disabled to reduce capture load during input measurement. Diagnostic reads,
attachment work and cleanup have deadlines. A legitimate
match result before input 32 remains a failed opening gate. Quick Match uses
its default singles/standard/normal/Dome settings; advanced desk selections do
not change that entry path. Software Chromium is not physical-device or
normal-frame-rate acceptance.

The hosted Game acceptance workflow runs `npm run test:combat-review` once on
browser shard 1, after the existing Chromium install. The gate still stops on
failure and does not regenerate evidence.
Both native jobs have a 90-minute budget after the full local baseline took
more than 63 minutes including its 252-match fight card. Browser jobs retain
15 minutes; all existing test commands and individual deadlines remain.

### December 22 control and motion checks

The local Node 24.24.0 pass used the [712126f8 baseline](https://github.com/mbarbine/plathorm-FRWF-2/commit/712126f8e7372a895ccfb894714a15b642298397) and the accompanying changes. Chromium 158 ran the built match desk at 960 × 540 with software rendering. Run the same scenarios from a checkout with the standard dependencies and Chromium installed.

```bash
FRWF_STATIC_PREVIEW=1 FRWF_SOFTWARE_COMPOSITOR=1 npm run test:gameplay-evidence -- --grep 'real keyboard strikes|normal climb|real grapple'
```

- Four keyboard presses produced four distinct rendered actions in the timing drill.
- The initial climb recorded boot support alone. Changing the arm pose and moving the hand targets farther along each cable restored hand and boot support in the climb test. A voluntary dismount reached ready with no takedown.
- A serial screenshot and several reads consumed the live grip before the Slam click. The test now checks the label, visibility, closed tray, contact and screenshot concurrently before clicking once. In the throw drill the advertised Underhook Arch matched the `underhook_suplex` receipt at tick 356, eight pose samples and one impact at tick 409 with 17.12 HP loss. Move selection varies by matchup. The atlas uses a different opponent and setup.

These runs check visible actions and recorded events. Software rendering introduced long frame gaps. Normal-speed motion, finger placement, physical devices and hosted acceptance remain open.

## Playwright and actual gameplay

[Arena life](evidence/arena-life-2026-12-21.md) separates `arena-life.spec.js` (ordinary desktop/touch throw-drill input), `arena-referee.spec.js` (ordinary Quick Match) and `venue-audio.spec.js` (native offline audio). The loopback evidence flag also exposes detached `window.frwfArenaEvidence()` snapshots. `tools/arena-life-native.mjs` and `tools/arena-life-browser.mjs` record seeded CPU bouts with selected review cameras; those captures are not normal-input journeys or frame-rate benchmarks.

[Kinetic recovery checks](evidence/kinetic-recovery.md) use `node --test tests/kinetic-recovery.test.js tests/kinetic-weight.test.js` for fixed-clock behavior, input recordings and fitted bodies. Run `node tools/kinetic-balance.mjs` separately for matched CPU openings and full singles bouts.

[Contextual action discovery](evidence/contextual-actions-2026-12-21.md) covers the object, carry, rope, aerial and responsive-control pass. Its committed specs are `object-context-actions.spec.js`, `arena-context-actions.spec.js` and `context-layout.spec.js`. They use normal application entry, actual inputs and read-only evidence; the existing table-carry and phone/tablet rotation cases provide integration regressions.

[Contextual follow-through](evidence/context-follow-through-2026-12-21.md) covers moving pickups, carry reserve, contested climbs, Guard slides and focused button activation. `context-follow-through.spec.js` uses normal match entry, native browser touch drags and focused Space/Enter presses. `verify-perch-pad.mjs` is a separate staged, paused-tick DOM/input/native-stepper check; it does not qualify normal gameplay or rendered combat. Each run retains its actual source identity, including failed baselines.

[Configuration](../playwright.config.js): one worker, 180-second timeout, 960×540, port 4187. The default builds and starts local Wrangler. Apple Silicon Macs use ANGLE Metal so brief contact windows can be sampled. Other hosts use SwiftShader. Set FRWF_SWIFTSHADER=1 to reproduce software rendering on a Mac. Static preview only for render-only checks, not rooms/API. FRWF_CHROMIUM optional executable; FRWF_SOFTWARE_COMPOSITOR=1 for SwiftShader with software compositing; FRWF_RECORD_VIDEO=1 in gameplay evidence spec enables review video (measure performance separately). Record the renderer with evidence. Headless Metal does not qualify physical device input.

```bash
npx playwright test --list
npm run test:gameplay-evidence
FRWF_STATIC_PREVIEW=1 npm run test:gameplay-evidence -- --grep 'corner aerial'
npm run test:browser -- tests/browser/visual-action-qualification.spec.js
npm run test:browser -- tests/browser/gamepad-stall.spec.js
npm run test:browser -- tests/browser/graphics-recovery.spec.js
npm run test:browser -- tests/browser/multiplayer-input.spec.js --grep "room authority and neutral input"
npm run test:browser -- tests/browser/match-entry-regression.spec.js
npm run test:browser -- tests/browser/showground-route.spec.js
npm run test:browser -- tests/browser/venue-audio.spec.js
npm run test:rooms
npx playwright show-trace path/to/trace.zip
```

Use actual keyboard/touch/gamepad events via normal match-desk route. Poll fresh press identity, actionInstance and actual relative limb motion; join the authoritative outcome, HP/cost and recovery. A button label, queued status or screen capture does not prove an action moved or hit. Test guard, evade, invalid timing, reversal and failed grapple. Attach JSON with tick brackets, local screenshots/trace, console/page/asset failures. Screenshot may not be exact impact tick. Loopback-only ?gameplayEvidence=1&visualAudit=1 exposes read-only window.frwfGameplayEvidence(true) and window.frwfVisualAudit(). No public diagnostics exposure. [Actual spec](../tests/browser/gameplay-evidence.spec.js), [fresh strike helper](../tests/browser/fresh-strike.mjs), [observer guide](UNLEASHED-GAMEPLAY-EVIDENCE.md).

Proposed test outline (not a drop-in passing fixture):

```js
// After a real match-desk helper establishes an eligible attack:
const before = await page.evaluate(() => window.frwfVisualAudit());
await page.keyboard.press('k');
// Poll a new pressId/actionInstance and its own rendered limb motion.
// Join started / resolved outcome, HP and cost, and legal recovery.
// Assert zero unexplained runtime faults; retain revision + trace.
```

CI shards three ways; verify current workflow rather than assume job success. Text/JSON artifacts retained 7 days (acceptance) and 14 days (live); raw screenshots/traces remain local. Curated review library is separate from raw test artifacts. Check complete workflow output, not only a green-looking status.

## December 23 input ownership and camera evidence

Run the two [focus/queue ownership cases](../tests/browser/focus-queue-ownership.spec.js) against a clean, pinned candidate and its original built assets:

```bash
# tests/browser/focus-queue-ownership.spec.js
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/focus-queue-ownership.spec.js
```

The public **Training camp → Ten kicks** and **Open Gym → Ten kicks → Your turn** routes use five separate native Punch edges, then the visible Pause and Resume controls. The fixture must observe at least two queued authority commands at the actual trusted Pause click, hold the paused tick, and retain one `canceled / ownership` terminal receipt per withdrawn press on the first resumed tick. It then verifies recovery, a fresh moving Punch with a new action instance, one guarded contact with reconciled chip loss, and no old command restarting through final capture. Keyboard and pointer delivery use Playwright and native CDP; there is no DOM-dispatched combat input or match-state assignment.

Keep the existing **15-second recovery horizon**, High detail (`cinema`), **1×**, normal motion, shadows, **1280×800 CSS viewport** and **1600×1000 drawing buffer**. Record the actual renderer, source identity, native receipts, JSON attachment, screenshot frame interval and failures. The read-only observer performs work and the fixture makes no performance or physical-focus claim. These two controlled first-seat paths do not close physical-device, second-seat, real focus-return or broader endurance coverage. [The polling-batch results](evidence/evidence-polling-2026-12-23.md) and [earlier enhancement results](evidence/evidence-enhancements-2026-12-23.md) distinguish execution from remaining qualification.

### Polling without repeated fitted-history export

The loopback-only gameplay evidence surface has three report modes. Each returns detached data and fresh authority, graphics and liveness observations; none can alter a match or drive its clock.

| Call | Retained presentation data | Event and input history |
|---|---|---|
| `window.frwfGameplayEvidence()` | Complete bounded `frames` history | Complete bounded `events` and `receipts` |
| `window.frwfGameplayEvidence(true)` | Latest fitted `lastFrame`, with lifetime counters | Existing compact behavior; event/receipt arrays omitted |
| `window.frwfGameplayEvidence('poll')` | Same latest fitted frame and counters as compact | Complete bounded `events` and `receipts` added |

All modes retain existing metadata, authority state, coverage, gap maxima, percentile values, audit summaries, warnings, faults, issues and integrity/missing-record totals. Polling omits historical fitted frames, not input identities or adverse outcomes. Frame/draw percentiles are recalculated after a valid frame append or reset; unchanged-frame reads reuse only those scalar values. Authority, receipts, faults and liveness must still change when no new frame has been presented. Full and compact calls keep their previous meaning.

The ownership fixture reads one polling report and passes that detached value into the chain observer's `snapshot(report, {includeGameplay:false})`. Its artifact stores that report once under `full`; the field name is retained for existing fixture consumers, but repeated observations use the frame-free polling projection. Pause/Resume captures also use polling reports. The fixture copies boundary history for its actual Pause assertion and final export, and collects the complete original gameplay report at finalization. Final exports preserve every retained boundary. No report or percentile cache may conceal a new fault, a new receipt or increasing liveness age.

The chain observer's `frameCoverage` identifies `sampled`, `firstIndex`, `lastIndex`, `forwardGaps` and `missingFrames`. The first captured index starts the observer's coverage; earlier indices are not claimed. A forward jump after that start increments the missing-sample count and records `presented-frame-observation-gap` in `issues`, which the ownership fixture's existing healthy-result assertion rejects. Repeated reads of one presented index do not create additional samples. Reversed indices and nonadvancing renderer frames retain their original failures.

These are **observer coverage gaps**, not a measurement of game-dropped frames. Zero gaps means no sampled presentation index was skipped between the reported endpoints. A game can still progress too slowly while every produced frame is observed. Judge actual liveness and deadlines separately, retain the independent authority/render/input/frame channels, and keep screenshot frame intervals distinct from exact-frame evidence.

Run the focused projection and observer contract checks with:

```bash
# tests/gameplay-evidence.test.js and tests/chain-observer.test.js
node --test tests/gameplay-evidence.test.js tests/chain-observer.test.js
```

The observer tests use VM DOM/rAF doubles. They verify bookkeeping, detached data, identities, gap reporting and cleanup; they do not establish real input delivery or gameplay. Run the unchanged browser journey separately. When reproducing the recorded software-compositor pair, add `FRWF_SOFTWARE_COMPOSITOR=1` to the existing browser command and record that environment. Do not mix its results with a default-compositor capture as a before/after performance comparison. A report-construction benchmark is likewise separate from browser frame rate and responsiveness.

### Joining presented camera evidence

The detached `window.frwfArenaEvidence().cinema` record describes the cue staged by the actual draw and published only after its final presentation delegate returned and advanced the renderer frame. Consumers must require `current === true`, then join **tick, poseTick, seed, venue and rules** to the arena presentation stamp and **renderFrame** to the actual renderer frame. Require `renderFrame > renderBefore`. Authority can already be ahead of the presented pose; do not equate the live authority tick with an interpolated presentation tick.

Use `owner === 'arena'` before attributing an exchange cue to the Arena camera. `called` distinguishes a selector call from a gated layer; `applied` distinguishes an actual contribution from a null cue. An authored shot has its own name/slot. Portrait and tabletop delegates own other cameras and cannot claim the discarded Arena adjustment. A failed redraw leaves prior evidence explicitly historical even at the same tick. A screenshot spanning different renderer-frame stamps is an interval, not an exact-frame proof. The [component tests](../tests/cinema-evidence.test.js) verify these boundaries; all nine cinematic situations still require their actual original-quality browser observations.


## Evidence layers

| Layer | Requirements |
|---|---|
| Component | Exact module, boundary cases, disclose stubs |
| Authority | Actual stepper and normal commands, both seats, outcome/HP/cost/recovery and replay |
| Rig | Actual fitted GLBs, palm/boot/head landmarks and support, contact and floor clearance |
| Browser | Normal route, receipt + motion + outcome, no page/asset faults, independent liveness |
| Physical | Real keyboard, controller, multi-touch, remap/focus, iOS Safari/Android and desktop engines, native GPU/fallback and thermal |
| Human | Normal-speed FRWF creative/playability review, sample size, device, scores, adverse observations |
| Network/ops | WAN, ordering, reconnect, leases, room/show soak, exact production and rollback |

Fresh local cards submit the equipped arena while the loading screen still offers Match desk. A nonblocking GPU fence lets the browser finish first-use uploads and shader work before starting play. Polling stops on cancellation, context loss, a failed wait or a 12-second deadline. The deadline is a fallback for unresponsive drivers. Replays, takeover branches and live rooms retain their existing clock paths. Run `node --test tests/opening-frame.test.js` for cancellation and fallback checks.

The graphics recovery check forces real WebGL context loss in Quick Match for over five seconds. It checks that the local clock, damage timeline and rendered-frame counter stay held across input, that restoration resumes play, and that a second loss preserves a manual pause. A lost room client releases input while the server remains authoritative. Local evidence includes graphics loss and restoration counts. Forced loss distinguishes a silent renderer failure from a delayed animation callback. It cannot identify the cause of an uninstrumented player report.

On local Performance cards, a frame interval over 250 ms leaves a 45 ms input window starting on the next frame callback. The game keeps polling controls and uses its existing stalled-input policy during this window. A different card, pause, lesson, replay or room cancels the yield. Ordinary frame intervals do not trigger it.

Performance mode requests a single-sample framebuffer when the game first creates the WebGL context. Select the preset before entering the arena to measure this path. Browser context attributes persist through subsequent settings changes until a reload. Adaptive, high-detail and spectator starts retain antialiasing.

Freeze protocol: reproduce the original ~5-second stall; separate simulation progress, render progress, frame callbacks, input-service completion, UI/audio exceptions. If the browser cannot report, use external timeout/trace. Same-tick render heartbeat is not articulation evidence. Capture CPU/GPU, settings, exact rig and input history. Root cause and fix required, not merely containment. Verify 10-minute active match and 30-minute repeated rematch; hosted 24-hour exhibition separately. Measure 60 Hz authority, eligible ordinary press-to-start p95 ≤100 ms, queue/capture and pose/display/device latency separately; 60 FPS desktop balanced and 30+ mobile targets are not currently verified.

## Local qualification wrapper and remaining gate limits

Candidate wrapper: `npm run qualify -- --revision "$(git rev-parse HEAD)" --receipt /absolute/path/receipt.json`. Run from a complete clean checkout with dependencies and original assets. The receipt may also live under ignored test-results; keep it detached from the candidate. The wrapper acquires the same checkout lock as npm test/deploy, verifies HEAD and git status before and after every subprocess, and passes a byte-pinned receipt copy to the existing checker without shell interpolation. Output is a unique ignored test-results/qualification-*/receipt.json with each planned stage recorded as pass, fail or not-run; an invocation that fails preflight produces no qualification receipt. It does not deploy. A successful run is local-checks-passed, never release authorization.

The browser stage writes its artifacts to that run's `browser-artifacts/` and its JSON report to `browser-report.json` beside the qualification receipt. The wrapper records the raw report's byte count and SHA-256, rejects a successful browser process without a retained nonempty report, and rechecks that identity before completing local qualification. Playwright cleanup is confined to the run's browser artifact directory, preserving the input receipt and earlier runs. Ordinary Playwright runs use `test-results/playwright/` and `test-results/browser-report.json`. Retained report identity supports review; each case's actual observations and failures still need inspection.

The existing [38-group matrix](evidence/unleashed-gates.json) covers phases 0–10, including future charter requirements. Preserve every original group. The implemented [phase 11–20 extension](evidence/unleashed-program-gates.json) adds 24 groups (62 combined). Opt in with `--scope program` on the checker or wrapper; default charter behavior is unchanged. Program accounting is separate from freeze exit and production approval. The implemented [stabilization checker](#engineering-acceptance-before-user-testing) accounts for the freeze handoff. G10 remains open for exact-candidate execution, complete integrated receipts, artifact review and the later owner gate. Reciprocal, physical-device, creative, soak and authenticated production checks remain separate obligations. The checkers do not independently establish the truth of a submitted attestation.

Explicit checker invocation:

```bash
node tools/check-unleashed-gates.mjs --revision "$(git rev-parse HEAD)" --receipt path/to/actual-receipt.json --json
```

No fabricated records or automatic approval. [Coverage](GAMEPLAY-COVERAGE.md), [gap ledger](CURRENT-STATE.md), [Cloudflare](CLOUDFLARE-ARCHITECTURE.md).

### Fast deployment and Cloudflare challenges

`--fast` is an option of `cloudflare-deploy.sh`, not Wrangler. As directed on
December 24, it runs no unit, gameplay, browser, art/archive or room acceptance
suites. Those run locally with exact-revision evidence. Installation, the
production build, mandatory PWA outputs, copied-public-file integrity, upload
and served-version/asset confirmation still run. The default wrapper keeps
its full checks; `--skip-tests` remains compatible. None of these modes records
unrun acceptance as passed.

Run the deployment contracts locally with `npm run test:deploy`. These tests
execute the real shell wrapper against isolated npm/Node/Wrangler stubs and
exercise the real PWA builder and release verifier with local fixtures. They
do not publish or qualify the complete game. A real wrapper preflight is
`./cloudflare-deploy.sh --fast --dry-run` from a complete checkout; it installs,
builds and bundles without publishing.

`./cloudflare-deploy.sh --fast` never touches the custom domain. Bot
management can challenge a scripted verifier on frwf2.ja1.io, so fast
confirmation runs only against https://plathorm-frwf-2.phear.workers.dev,
which serves the same production Worker. It fetches `/api/release` there
and requires the metadata to name the Worker version ID from the Wrangler
log, the package version and the current rules; then it fetches the entry
pages (`/` and `/exhibition.html`) and requires every JavaScript module
they name to answer with a JavaScript content type. The fast receipt lists
the Worker, version, rules, origin, build time, entry pages and module
list; it carries no byte hashes. Byte-exact verification of the full
static build remains the full receipt's job, below. Check the custom
domain separately before claiming public availability.

Every deploy mode compares the public files with their copies in `dist` before
upload. After publication, full and skip-tests deployments verify against
frwf2.ja1.io: the verifier checks the type and SHA-256 of every
served file, including the HTML, lazy modules, character models, portraits,
audio, `sw.js`, `pwa-assets.json` and `manifest.webmanifest`. The manifest must
be served as `application/manifest+json`, matching `public/_headers`; an HTML
fallback or altered bytes fails confirmation. It checks the Worker version
again after the last file. The `assets` list
and `entryAssetDigest` cover entry dependencies as before. Use `staticFiles`,
`staticBytes` and `staticDigest` for the complete inventory. Workers consumes
`_headers` as configuration. The verifier ignores macOS `.DS_Store` files.

Each complete check transfers roughly 128 MB before compression. Four requests
can run concurrently. The check confirms delivery from the verifier’s location.
Run `npm run test:browser -- tests/browser/desk-startup.spec.js` for the
separate browser checks covering roster startup, a missing dependency,
persistent HTTP 403, manual retry and match entry with restricted devices.


### Replay tape and retention foundations

Run `npm run test:replay` for the scoped command tape, reconstruction and retention suite. See [Replay integrity, retention and refinement](REPLAY-RETENTION-AND-TRAINING.md) for the distinction between component evidence and native/browser/room qualification.

### Graphics recovery candidate

Use the local Worker with a single browser test worker. Run `node --test tests/graphics-recovery.test.js tests/recovery-entry-regression.test.js`, the graphics recovery browser spec and the two-seat room recovery case above. Keep real out-of-memory or creation errors distinct from an injected `WEBGL_lose_context` event and a refused replacement. Capture the trigger, held tick, replacement pose, room progression, first post-restore input, saved and active quality and manual pause. A failed replacement must leave the original canvas, notice, retry and exit usable. Also refuse the initial graphics context on a fresh booking and once while joining a room. Require the same booking seed, one deliberate retry, retained room connection, current frame and one fresh Kick. A normal browser restore must win if it arrives before commitment. On a fresh booking confirm the selected quality returns. A GPU signal only establishes command completion. Physical display and touch checks remain separate. To withdraw this candidate revert its surface handoff, dialog and associated tests together. No recording migration is needed.

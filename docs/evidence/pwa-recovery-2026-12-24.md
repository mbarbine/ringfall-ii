# FRWF2 PWA recovery and inventory stabilization

December 24, 2026. Engineering receipt for the PWA recovery stabilization batch.

**Final runtime `45692798` passes all 130 scoped PWA component tests, the modern boundary, the local production build and the Worker dry run. Its completed browser run records 10 passes, two failures and zero skips. Both failures retain the unchanged 10-second capture deadlines; no non-capture failure remains in that run.** Art, archive-inventory and legacy checks passed on parent `49364e1f`; the files governing those checks are unchanged by the final follow-up. The first candidate's browser result remains eight passes and four failures, separate from the base's eight passes and one failure. The two failed captures keep browser qualification incomplete; this receipt does not close full release or user-testing acceptance.

Evidence paths below identify files inside the accompanying Library evidence archive, under `evidence/`. They are code references, not repository-relative links. Raw browser captures, traces and local logs belong in that evidence archive; they are not committed with this receipt.

Raw evidence package: `FRWF2-PWA-Recovery-45692798.zip`. Paths beginning with `evidence/` refer to that package.

## Candidate identity and scope

| Item | Exact identity |
|---|---|
| Repository | `mbarbine/plathorm-FRWF-2` |
| Base main | `5d1116e8529ce48f1a4da54c7db1e109e988f874` |
| Base tree | `d03203bd0f57511a0f7580fc8d7af56467c4b7ad` |
| First candidate / final parent | `49364e1fd9880618070854d85c426a926ecaebc0` |
| First candidate tree | `ae6eb1c374606838b40774a882d19e900a1a764a` |
| Final runtime | `45692798f3b200f9d7dd35a89dcb40321ebf6713` |
| Final runtime tree | `f61f6611cbded88392495976eeb9692424ae9232` |
| Final local PWA build | `f7a6b53aec14e3d30b6f43af` |
| Final inventory SHA-256 | `0f862b94b843b8d903e2335d97f89686ba1cda76fdf14c3790edcf1c8943abe8` |
| Validation working tree | Clean in both final validation summaries |

The cumulative runtime change from base main touches exactly 12 files:

| Area | Files |
|---|---|
| PWA controller and worker | `src/pwa.js`, `src/pwa-worker.js` |
| Main navigation lock presentation | `src/main.js` |
| Exhibition controls and presentation | `src/exhibition.js`, `exhibition.html`, `src/pwa.css` |
| Component regressions | `tests/pwa.test.js`, `tests/pwa-worker.test.js`, `tests/pwa-secondary.test.js` |
| Browser journeys | `tests/browser/pwa.spec.js`, `tests/browser/pwa-update.spec.js`, `tests/browser/pwa-secondary.spec.js` |

The simulator, renderer, original asset bytes, fixed 60 Hz authority, graphics quality, gameplay timing, dependencies and deployment configuration are unchanged by these commits. Existing browser deadlines remain intact. The additional tests exercise PWA recovery, inventory freshness, main navigation ownership and explicit Exhibition navigation.

The local tree was reconstructed with exact GitHub blobs and hash-verified existing files. Runtime source and test materialization is complete. **780 paths are unmaterialized in total: 779 documentation artifacts and the `heritage` submodule.** Their index identities are retained; absent bytes were not recreated. Consequently, the archive check establishes the manifest/tree inventory contract, not verification of the missing heritage checkout's file contents. Source: `evidence/source-materialization.json`.

## Reproduced defects and changes

### Registration lookup could hold startup indefinitely

A stalled `navigator.serviceWorker.getRegistration('/')` left admission in its checking state, hid recovery, and made another attempt reuse the unresolved task. The controller now gives this lookup the existing bounded request deadline, retains startup ownership on failure, and exposes an explicit fresh recovery attempt. A retired lookup cannot adopt an old worker, overwrite a newer admission attempt or act after disposal. The initial route remains queued and is consumed once after successful admission.

Three new regressions failed before the fix and passed afterward. Evidence: `evidence/pwa-window-review/registration-deadline-results.json`, its adjacent `registration-deadline-before.log` and `registration-deadline-after.log`, and `evidence/handoff-review/source-review/registration-stall-probe.mjs`.

### An in-flight worker inventory could outlive removal

The reproduction held an already-read original GLB response while normal cache deletion completed. A fresh scan correctly reported shell-only storage, but the old scan then reported the complete deleted pack as ready. The worker now observes a removal revision around its scan, retries changed snapshots at most three times, and reports a recoverable busy result if no stable snapshot is available. Active removal never reports ready. Settled deletion attempts advance the revision even when deletion fails; reads remain responsive rather than waiting indefinitely behind a stalled deletion.

Regressions cover successful deletion, failure after deletion, a pending deletion and repeated concurrent mutations. Existing serialized removal/download barriers remain in force. Evidence: `evidence/handoff-review/source-review/worker-inventory-validation.json`, `evidence/handoff-review/source-review/status-clear-race-probe.mjs`, and adjacent `worker-inventory-before-fix.log` / `worker-inventory-after-fix.log`.

### Retired window status replies could restore stale state

A held fully-ready status reply could arrive after a completed clear and restore readiness. Overlapping status requests and responses from a replaced controller had the same stale-presentation risk. The controller now binds each status read to its worker and read revision. Only the latest current read may update inventory or display a read failure. Accepted authoritative state, maintenance transitions and controller changes invalidate older reads. Stale responses, errors and timeouts are silent; current download progress and exact terminal ownership notifications remain effective.

Evidence: `evidence/handoff-review/client-status-before/validation.json` and its adjacent before/after logs. The saved pre-fix source for this stage already contains the registration deadline change; it is not presented as an untouched base revision.

### Late mutation replies could overwrite newer work

Independent probes reproduced three distinct orderings: a DOWNLOAD reply after confirmed cancellation and completed removal restored full readiness; an old CLEAR reply arriving after a newer download replaced ready inventory with partial inventory; and an unowned CANCEL reply arriving after peer-window removal restored deleted-pack readiness.

The controller now separates mutation presentation generations from exact operation-completion ownership. Retired download progress, success and error paths cannot mutate current state. Confirmed cancellation releases only its own task slot, and an old finalizer cannot clear a newer task. Peer maintenance boundaries retire old mutation presentation. Exact own-clear worker/request/client identity preserves the legitimate same-generation final reply even when `CLEAR_FINISHED` arrives first. Tests cover identity in either order, later identity arrival, stale errors/timeouts and matching completion receipts.

Evidence: `evidence/handoff-review/mutation-before/validation.json`, `evidence/handoff-review/peer-mutation-before/validation.json`, their before/after logs, and `evidence/pwa-window-review/final-peer-review.json`. The latter records the three original orderings with the corrected expected state and exit code zero. Counts from these development runs overlap the pinned suite below.

### Exhibition could retain an unusable received shortcut

An active or paused Exhibition retained a received route without a usable explicit route-preserving exit. The page now presents a native “End show and open received link” anchor and a dismiss button. The anchor retains the validated complete route, has a minimum 44 px target and visible focus treatment, and refreshes ownership before click or auxiliary-click navigation. Admission or maintenance blocks prevent navigation; active play is never ended automatically. Dismissing or opening a link clears only its exact launch-owned waiting message, preserving unrelated maintenance and errors.

The review also reproduced global booking and recording selectors disabling or restoring PWA-owned controls. Booking/capture now snapshots and restores only controls in the show regions. App recovery, reload and received-link controls keep their own state. Evidence: `evidence/pwa-window-review/exhibition-launch-results.json` and `evidence/pwa-window-review/exhibition-control-scope-results.json`, each with adjacent red/green logs. Independent read-only review of control ownership, navigation and accessibility found no additional concrete blocker; rendered and device acceptance is separately qualified below.

### Archive looked available while admission still blocked its route

The first candidate browser run exposed a pre-existing mismatch between the main Archive button's enabled appearance and the existing navigation guard. The retained trace shows an active worker and known build while admission was still checking and `updateLocked` was true. The visible Archive button accepted a click that `switchPage` correctly refused, leaving the desk displayed.

The main entry now uses the controller's `onUpdateLock` callback to reflect that lock in Archive buttons. It preserves the existing programmatic route guard, keeps Match desk available, does not queue a rejected navigation, and permits ordinary download-time navigation. Two regressions execute the extracted real main-entry navigation with the actual PWA controller and MessageChannel: admission with a known build, and clear/activation/committed-update ownership. Both failed before the callback; all 15 secondary-entrypoint tests passed afterward. Sources: `evidence/browser-validation/candidate-49364e1f/archive-preclick-admission.json`, `evidence/pwa-window-review/archive-navigation-results.json` and its adjacent before/after logs. The final actual-browser two-release journey subsequently passed, including Archive navigation and update/reload ownership.

## Pinned local validation

The three commands in `evidence/final-candidate-validation/summary.json` exited zero on clean final runtime `45692798`. The earlier six-check record remains at `evidence/candidate-validation/summary.json` for parent `49364e1f`. The parent passed 128 PWA components; the final adds two Archive regressions and passes 130. These are successive runs, not additive totals.

| Check | Revision and result | Evidence |
|---|---|---|
| `npm run test:pwa` | **Final: 130 passed, 0 failed, 0 canceled, 0 skipped**: 62 controller, 45 worker, 15 secondary-entrypoint and 8 builder tests | `evidence/final-candidate-validation/pwa-components.log` |
| `npm run check:modern` | Final: nine entrypoints; current-only constructor and input scheduler boundary passed | `evidence/final-candidate-validation/modern-boundary.log` |
| `npm run check:edge` | Final: production Vite build and `wrangler deploy --dry-run` passed; local packaging evidence | `evidence/final-candidate-validation/build-worker-dry-run.log` |
| Built asset/inventory verification | Final: all copied original public files match; all 242 offline digests verified; embedded inventory equals sidecar | `evidence/final-candidate-validation/built-inventory.json` |
| `npm run verify:art` | Parent: 136 original runtime files, 24 selected venue assets and 15 responsive venue images verified | `evidence/candidate-validation/original-art.log` |
| `npm run verify:archive` | Parent: 6,936 original manifest entries verified against tree `7ea89ff24b109c988fe3afce9edde899d7d955c2`; missing heritage bytes remain outside this result | `evidence/candidate-validation/archive-inventory.log` |
| `npm run test:legacy` | Parent: both sample paths match the public rules-38 archive under rules 1–37; ten historical snapshot scenarios agree | `evidence/candidate-validation/legacy-boundary.log` |

The final follow-up changes only `src/main.js`, the two browser fixtures and the secondary-entrypoint test file. The original-art, archive and legacy governing scripts/data/assets are unchanged from the verified parent; those checks were not represented as fresh final-commit executions.

The final build contains **242 complete offline files / 129,628,142 decoded bytes**, including **20 mandatory shell files / 5,461,453 bytes**. The served inventory has **244 entries**. For provenance, the first candidate built `17004972abb41a2b456db814` with 129,628,046 offline bytes and 5,461,357 shell bytes; the final main-entry change produces the new build identity above. The build retains its existing large-chunk warning. Dry-run success supplies no deployment, live-serving or native graphics result.

**The normal full `npm test` command and the 252-booking CPU workload were not rerun on either scoped candidate.** The earlier 6,383-test and 252-booking receipt belongs to the previous pinned runtime and is retained as historical evidence only. Those counts are not transferred or added to the final candidate's 130 component results.

## Actual browser execution and its limits

The available diagnostic browser is Chromium **158.0.8127.0**, from cached `@sparticuz/chromium@158.0.1`, driven by Playwright **1.66.1** on Node **24.24.0**. WebGL reports **ANGLE Vulkan / SwiftShader Device (Subzero)**. This is software rendering, not the pinned Chromium 161 runtime or native-GPU qualification. See `evidence/browser-validation/browser-environment.json`.

| Run | Revision | Result |
|---|---|---|
| Existing nine browser cases | Base main `5d1116e8` | **8 passed, 1 failed, 0 skipped** |
| Targeted offline-match retry with existing `FRWF_SOFTWARE_COMPOSITOR=1` | Base main `5d1116e8` | **1 failed**, same final screenshot boundary; no quality or deadline change |
| First expanded 12-case suite | First runtime `49364e1f` | **8 passed, 4 failed, 0 skipped**; original result retained |
| Final expanded 12-case suite | Final runtime `45692798` | **10 passed, 2 failed, 0 skipped, 0 flaky**; exit code 1 |

Both baseline failures occurred at `page.screenshot` for `offline-local-match.png` after its unchanged **10,000 ms** deadline. The failed case had reached the final screenshot after the preceding offline-readiness, media-range, original-quality match and fault assertions. The retained final attachments show a live offline game; this does not convert the failed case into a pass or identify the cause on a physical device. Sources: `evidence/browser-validation/baseline/summary.json`, `evidence/browser-validation/baseline/pwa-browser.log`, `evidence/browser-validation/baseline-software-compositor/summary.json` and its adjacent log.

The first candidate's four failures remain in `evidence/browser-validation/candidate-49364e1f/summary.json`, `failure-detail.json`, the completion log and retained traces:

| Failure | Observed boundary | Follow-up |
|---|---|---|
| Exhibition received shortcut | Mandatory panel screenshot exceeded its configured 10-second capture deadline before dismiss/repeated-delivery steps were reached | Preserve that capture gate; defer propagation only to collect the subsequent real user actions |
| Two-release update journey | Archive remained hidden after an enabled Archive button was clicked during admission | Fix the pre-existing button-lock presentation described above; retain the route guard |
| Registration recovery | The fixture incorrectly expected the game overlay visible while the Quick route was deliberately deferred on the desk | Correct the fixture to require desk visible, game and overlay hidden, then game visible and overlay hidden after recovery |
| Offline local match | Final match screenshot exceeded its unchanged 10-second capture deadline | Retain the failed case and its evidence; no quality or timeout change |

The first run's complete persisted report and completion log were recovered after the runner connection was lost; the tests were not restarted to reconstruct its result. Eight passes include the held real CacheStorage read across normal removal. No later fix retrospectively changes that first run's four failures.

The two browser fixture corrections are separate from the Archive product fix. Registration keeps the admission lock, zero-frame, explicit recovery, route identity and original-quality assertions. Exhibition retains the exact original screenshot exception, records capture status and completed interaction steps, executes actual dismissal, repeated LaunchQueue delivery and native Enter, then rethrows the capture exception if later steps otherwise succeed. A later interaction failure would also fail the test while the receipt retained the capture failure. After navigation it requires game visibility before the unchanged 60-second overlay-hidden assertion, preventing the initially hidden overlay from satisfying the post-start gate early. Screenshots are still required, and no deadline was lengthened or failure converted to a skip.

The batch adds three actual-page journeys: deliberate registration-lookup stall and visible recovery with a retained Quick route; one held real CacheStorage read across normal removal; and a received Exhibition shortcut followed through a native keyboard link. Fault scheduling is deliberately injected. The Exhibition case injects LaunchQueue delivery and does not certify an operating-system installation or shortcut. Existing full-quality assertions and deadlines are retained.

### Completed final browser observations

The final suite took **346,570.278 ms (5 minutes 46.570 seconds)**. Its complete report is `evidence/browser-validation/candidate-45692798/summary.json`, with the completion log, traces, decoded attachments and `functional-observations.json` in the same directory. The exact runtime and clean-tree state are retained in the attachments. Individual durations below are test wall times, not game performance measurements.

| Final journey | Recorded result |
|---|---|
| Registration stall and recovery | **Passed, 33.885 s.** The admission deadline retained the route and exposed recovery; the visible recovery action started the same Quick game. Late lookup completion did not reset it. The final gameplay attachment records two sampled frames through tick 7, with empty fault/error arrays, cinema quality, normal motion, a 1600×1000 drawing buffer and shadows enabled. |
| Archive and two-release update ownership | **Passed, 28.339 s.** Archive navigation succeeded after admission. A busy peer prevented replacement, idle activation did not reload documents automatically, and the explicit new-build reload completed. |
| Held real cache read across removal | **Passed, 16.585 s.** Inventory was initially 242/242; both completed removal and the released older read reported shell-only 20/242 with `ready: false` and `shellReady: true`. |
| Exhibition received shortcut | **Failed, 81.771 s, solely at the mandatory capture boundary.** The receipt confirms foreign-route rejection, the 44 px explicit target, dismissal with stale-message removal, repeated delivery, native Enter navigation to `/?quick=1&source=pwa-shortcut`, visible game entry, hidden loading overlay and an empty page-error array. The original panel screenshot exception was then rethrown; the configured deadline remains 10,000 ms (the thrown error reports 9,992.511 ms). |
| Offline local match | **Failed, 63.033 s, solely at the final 10,000 ms screenshot.** Before capture, the test completed the full-inventory, 206 media-range/16-byte response, cinema quality, 1600×1000 drawing buffer, shadows, actual keyboard Kick, advancing-frame and no-fault assertions. The final attachment records the complete 242-file / 129,628,142-byte pack while offline, 18 sampled gameplay frames through tick 102, and a started `heel_calf_kick` receipt at tick 24. Page errors, failed assets and gameplay faults are all empty. |

All other final cases passed: the two idle secondary entrypoints, slow removal with existing and newly opened windows, prior-generation pack removal, desktop manifest/control layout, narrow-screen install guidance, and eviction/preservation. The final browser result remains **10/12 passing**, because the two required captures failed. Short frame samples and completed functional steps neither supply sustained-play evidence nor replace those missing captures.

### Direct review of four captured screens

The root reviewer directly inspected four actual final-candidate screenshots, recorded in `evidence/final-candidate-validation/visual-review.json`: the desktop PWA panel, 390 px phone guidance, a peer window during pending removal, and registration recovery. The desktop controls and incomplete inventory were readable without visible clipping. The narrow layout wrapped guidance and stacked full-width primary actions. Pending removal kept its recovery action readable and conflicting controls visibly disabled. Registration recovery showed an explicit error, an enabled “Check pending operation” action and disabled conflicting storage actions.

These are static observations of the four captured states. They do not establish physical iPhone installation, native-GPU performance, animation, sustained play, or the missing Exhibition/offline-match capture results. No merge, deployment, live-serving identity or final release approval is asserted by this validation receipt.

## Remaining qualification gates

The following remain open after the scoped fixes: native-GPU verification; retained G01 Training/Open Gym recovery at its unchanged 15-second horizon; physical keyboard, gamepad and touch; real installation and launch behavior on supported devices; original-quality sustained active play and repeated rematches; live rooms, WAN behavior and soak testing; full registry/modes/persistence and production serving identity; and the complete **F00–F10** handoff. F09 still requires both component and actual browser lifecycle evidence, and the wider F10 release gate remains open.

No full user-testing pass or release is invited by these scoped results. The remaining capture failures require resolution and matched verification alongside the wider qualification gates, with original quality and acceptance deadlines preserved.

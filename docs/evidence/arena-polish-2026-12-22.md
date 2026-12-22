# Arena polish: referee, crowd and signage

December 22, 2026 · owner-directed polish · package 0.5.1 / rules 39.

## Scope and source

This follows the [arena life pass](arena-life-2026-12-21.md) with six reproduced presentation corrections. The initial verified comparison baseline is `6faf754cf636c8d9d19180893850d39109f8d774`, tree `d3db592efe55b94ba80dccfa864e3f5d3ca0ced1`. Before publication, main advanced to `0057f902b73b819b942e69f26d2becb7ae4443e3`, tree `d4537960189e760c81b56307cd9bb08eba2ca192`; that becomes the final parent. Its table-recoil timing, corrected gear/ground labels and research changes were preserved without conflicts. The final integrated checks include the new table-material and object-context regressions. Main had advanced by 33 commits since the earlier arena implementation; the intervening Kinetic, input, face, clothing, crowd-culling and startup work is retained. No open PRs were found at the start of this pass. The commit containing this record identifies the implementation.

Initial authenticated GitHub retrieval and Git-blob matching supplied 2,637 repository blobs, including all runtime, tests, tools, configuration and original public assets. Omitted files were 825 documentation/review assets; this was a verified materialization, not a complete authenticated clone. The local bookkeeping commit is not a remote source identity. Publication uses the exact parent tree, preserves unrelated blobs and checks the expected main head without force.

The changes leave combat authority, commands, costs, damage, native counts, event ownership, roster assets and archives intact. The independent source and component reviews did not identify a concrete regression in the final referee or signage diffs.

## Reproduced corrections

| Area | Before | Corrected behavior |
|---|---|---|
| Referee uniform | Vex's underlying green/cyan kit colors leaked below the striped cuff | Only the official instance receives a charcoal kit/trim palette; Vex, geometry, face shader and live iris bindings remain intact |
| New training scene | A previous count crouch could keep the referee visible for the first snapped practice frame | Modern unpinned snaps clear stale crouch before visibility; continuous count-to-standing easing and historical transition behavior remain |
| Referee gaze | Iris compensation subtracted a head turn that count and reduced-idle poses did not apply | Compensation follows the applied turn, including partial rises |
| Count allegiance | The pinned wrestler's worried supporters also received counting emphasis and a counting stroke | Only count-aligned modern spectators count; worried supporters retain their concern pose; historical unlabeled cues retain their earlier behavior |
| Failed aerial signs | Native `dive-miss` and `block` records could select idle venue branding | Existing aerial/finisher categories and actual outcome records select MISSED/BLOCKED; routine jab failures stay quiet and official calls keep priority |
| Apron results | WINNER sat between fixed first/second-seat nameplates even when the third/fourth wrestler won | The center caption names the actual winning wrestler/team; draw/practice wording and contract scores remain visible with measured text fitting |

The referee regressions use the actual fitted GLB and native cover/count. All three new assertions fail on the unchanged parent and pass on the candidate. The iris reproduction changes from approximately −0.274930 to −0.608112 in the controlled 45-degree gaze case, matching the pose's actual head contribution.

The crowd regression uses real CPU seed 89 in Dome. Dale covers Chad; count event 86 occurs at tick 3704. At ticks 3734 and 3750, the native pin remains active. At 3750, concerned sample 65's forward-arm angles change from approximately 0.425/0.740 to 0.425/0.427; counting sample 131 is unchanged. Original-GLB buffer comparisons show only worried count poses change. Placement matrices, shirt identities, counting/anticipating samples, reduced-motion buffers and complete native state hashes remain identical. Full/compact active counts stay 175/67 in this uncropped component probe; visible scene counts depend on camera culling.

Aerial fixtures position the wrestlers near a corner, then use the native climb, launch, run-away and Guard commands. Four existing aerials × two seats × hit/miss/block provide 24 outcome cases inside the Node suite. Rewind, expiry, complete state nonmutation and official-call priority are checked. These controlled fixtures are not ordinary browser journeys. Four-player apron results, custom long names and contracts are separate instrumented-canvas fixtures.

## Executed verification

| Layer | Actual result |
|---|---|
| Integrated Node rig/component/regression run | **161 passed across 20 files**, zero failures/skips/cancellations; 63.558 seconds |
| Ordinary browser gameplay | **3 passed**: desktop throw drill, phone-emulated throw drill and ordinary Quick Match |
| Native browser audio | **2 passed**: room/impact distinction and mute cancellation; spatial prop contacts |
| Complete Playwright process | **5 passed**, zero skipped/unexpected/flaky results; 303.491 seconds including production build/startup |
| Native CPU authority parity | **6 complete bouts across five venues**; complete records and full-state digests identical before/after |
| Final native renderer review | **11 current views, four matched baseline comparisons, two silent 45-frame clips**; no page/asset errors; complete match nonmutation and detached reports checked |
| Modern source boundary | **Nine entrypoints passed** |
| Original art | **136 runtime files, 24 selected venue assets and 15 responsive images verified** |
| Archive inventory | **6,936 original entries verified** against preserved tree `7ea89ff24b109c988fe3afce9edde899d7d955c2` |
| Production build | **Passed** through the Playwright static-preview startup |

These are separate measurements. Component reruns overlap the integrated suite, and aerial cases are nested within its tests; they are not added to the 161. Stills and film frames do not count as player journeys or reviewed move IDs.

After independent review, the development-only camera helper was corrected and the intervening main commit was integrated. The final 2,395-file source manifest covers runtime, public assets, tests, tools and build configuration. It remained unchanged during the final integrated Node, browser, native-bout and renderer runs. Earlier 119-test/18-file results and earlier capture-helper identities remain separately preserved under `pre-upstream`; they are not reported as final-source verification.

### Ordinary controls and renderer

Desktop and phone-emulated throw journeys each recorded exactly three started player actions with distinct press IDs: Kick, Grab and Slam. Kick missed short, movement entered reach, and the visible named Slam produced a native hit. Recorded hit loss was 18.07 on desktop and 16.17 on the phone-emulated run. Both reports contain zero duplicate or missing impacts, invalid losses, losses on misses, page/asset errors or runtime faults. Ordinary training kept the official hidden.

Desktop used keyboard Kick/Grab and movement plus the visible Slam control. The phone-emulated run used touch Kick/Grab with keyboard-assisted positioning. Screenshot presentation-tick brackets were 82.60–133.00 and 344.35–394.75 on desktop, and 162.60–213.00 and 493.35–543.75 on phone. The game continued during capture; these are not exact contact instants.

The Quick Match journey entered normally, pressed Punch, and did not fix the random seed or inject match state. Native authority advanced from 31 to 236, with 21 retained renderer samples. Its visible official tracked the exchange and its capture spans presentation ticks 185.00–235.80. Count, shoulder-up and result gestures are established separately by rig and native-CPU review evidence.

### Native renderer review and camera corrections

Current views include native count tick 3734, near-fall tick 4625, and the actual final result at tick 5260 with disposable result presentation tick 5308. The count is reviewed at compact/high-detail density and with reduced motion. Four before/after comparisons use the same final review-camera helper on the unchanged parent runtime and candidate.

The review tool had moved its camera after the normal draw calculated fog and visibility. It now recomputes haze, restores equipment visibility and resolves rope/scene occlusion from the chosen review eye. Result review uses the rendered disposable finish frame. This corrects the diagnostic view, not the production camera. Earlier camera captures are retained with their own helper provenance and are excluded from the final four-comparison count.

Film timing follows the selected source's actual near-fall receipt rather than a fixed historical tick. Both silent clips contain 45 renderer frames from native ticks 4535–4711, four simulation ticks per frame at 15 fps playback: 1× simulation time. They include actual count 2 at tick 4568 and shoulder-up at 4595. This is an encoded review of the real renderer, not measured live GPU performance. Per-frame telemetry is retained with the encoded films; the duplicate raw PNG sequences have a manifest and remain local intermediates.

### Native parity bookings

| Venue | Seed | Final tick | Result |
|---|---:|---:|---|
| Dome | 17 | 2884 | Submission, winner 1 |
| Dome | 89 | 5260 | Pinfall, winner 1 |
| Turkey Dome | 29 | 6687 | Pinfall, winner 0 |
| Yard | 31 | 7102 | Knockout, winner 0 |
| Underground | 71 | 4457 | Submission, winner 1 |
| Backstage | 103 | 4405 | Pinfall, winner 0 |

## Evidence integrity and corrections

The saved review includes source manifests, changed source, native records, matched renders, films, input receipts and post-publication observations. The original arena report and media retain their earlier source identities.

Playwright's default output cleanup removed initial component scratch logs before they were copied. The crowd and signage baseline/candidate evidence was therefore executed again against the unchanged parent and frozen candidate, outside that cleanup directory. Each recovered receipt is explicitly labeled a new rerun and includes unchanged before/after source manifests. The original signage fixture failure omitted `closeStart:true`; that fixture error is reproduced in isolation, and its unavailable original full-run log is not presented as preserved. The final integrated run passed independently.

## Reproduction

Run with the locked dependencies and actual public assets in an authorized checkout. The local browser executable is host-specific.

```sh
# tests/ — integrated arena and adjacent renderer checks
node --test tests/arena-runtime.test.js tests/arena-signage.test.js \
  tests/referee-direction.test.js tests/signage-render.test.js \
  tests/crowd-count.test.js tests/crowd-personality.test.js \
  tests/crowd-gallery.test.js tests/crowd-attention.test.js \
  tests/contact-crowd.test.js tests/front-row.test.js \
  tests/kinetic-presentation.test.js tests/physical.test.js \
  tests/prop-clearance.test.js tests/sightline.test.js \
  tests/phase-maturity.test.js tests/fight-sense.test.js \
  tests/face-performance.test.js tests/venue-radiance.test.js \
  tests/table-material.test.js tests/object-context-calls.test.js

# tests/browser/ — actual application entry and input
FRWF_STATIC_PREVIEW=1 FRWF_CHROMIUM=/tmp/chromium \
FRWF_SOFTWARE_COMPOSITOR=1 npm run test:browser -- \
  tests/browser/arena-life.spec.js tests/browser/arena-referee.spec.js \
  tests/browser/venue-audio.spec.js --trace=off

# tools/ — native receipts and selected review cameras
node tools/arena-life-native.mjs
FRWF_REVIEW_POLISH=1 FRWF_REVIEW_FILM=1 node tools/arena-life-browser.mjs
npm run check:modern
npm run verify:art
npm run verify:archive
```

Store evidence outside Playwright's output directory before another run. `FRWF_REVIEW_ROOT` anchors both the rendered source and its native-bout receipt; `FRWF_REVIEW_OUT` selects a separate output folder. The loopback lab is excluded from the production build.

## Boundaries

Execution used Node 24.24.0, Three 0.188.0, Vite 8.4.5, Playwright 1.66.1 and Chromium 158.0.8127.0 with SwiftShader/software compositing. Native views are 1100 × 700; player journeys are 960 × 600 and 390 × 844. Tests establish their scoped source behavior and recorded views. Physical-device input, native-GPU responsiveness, network play, long soak, retention and post-deployment live gameplay remain unverified.

No complete release qualification or full native test suite was run. Cloudflare and hosted CI are observed after committing and recorded separately in the saved publication receipt; a local pass does not establish hosted job success or served production gameplay.

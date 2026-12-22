# Referee, crowd and signage

December 21, 2026 · owner-directed arena quality pass · 0.5.1 / rules 39.

## Scope and source

This pass completes the existing arena presentation around the match: an official who distinguishes the call, spectators who take sides and remember recent exchanges, and signs that retain their own voices. It adds no combat moves, penalties, damage, stamina rules, input scheduling or authority randomness.

Initial review and visual baseline: `a13cefe6af26798f60f443dce63e935cdba2734a`, tree `5226453ef7507fe27d98d0be9140b64528257f2b`. Before final qualification, main advanced to `16ebb8ade0f544f4b890ed9c3d1f702504ff86a8`, tree `ff022ed8162c32ce17de9a207564ff5cf6a2a55d`. Its covered-header focus repair and documentation were retained. The separate held FIFO proposal was not merged.

Authenticated GitHub retrieval and exact Git-blob matching supplied the runtime, tests, tools, configuration, lockfile and actual public assets. This was a verified materialization with local bookkeeping Git, not a complete authenticated clone; the local bookkeeping commit is not a remote source identity. Omitted baseline files were documentation/review media. The saved evidence includes executable source manifests, changed source, command logs and original failing runs. The commit containing this record identifies the implementation.

## Referee behavior

- Registered count contacts keep their native clock. A two-finger shoulder-up signal requires the matching cover's actual second count; an earlier escape gets a neutral shoulder-up release.
- Rope escapes, interrupted counts, released holds, submissions, eliminations, equipment cautions and final decisions have distinct priorities and gestures. A quick follow-up jab does not erase an important ruling.
- The official follows the participant named by the native event. An elimination watches the removed target; a fan run-in watches the live visitor rather than the benefiting wrestler; a draw keeps a neutral subject. Tag results identify the team while following the credited winner.
- Visible movement informs a bounded lane-clearance adjustment. The official watches the exchange without reading hidden future commands or affecting fighter collision/authority.
- Reduced motion retains meaningful calls and held gestures. Ordinary training retains its existing hidden-official policy outside counting/crouch situations.

`refereeCall()` rebuilds from a bounded event window. Call selection, snapped poses and clock-driven count contacts can be reproduced on a seek. Continuous travel retains the existing time-step interpolation; this pass does not claim that continuous referee paths are identical across arbitrary render rates.

## Crowd behavior

Spectators retain seeded preferences, section allegiance, personal timing and different tastes. Nearby supporters can agree without making every neighbor identical. A new booking can vary those identities; seeking the same booking reconstructs them without using the match RNG.

The recent event history reduces novelty for repeated attacks and recognizes reversals after observed pressure. Resolved outcomes determine the response: a block is not a clean hit, a missed attack can frustrate its supporters, and a shoulder-up produces relief on one side and disbelief on the other. Distance and personal delays prevent the entire arena responding on one frame. Tag partners share allegiance; battle royal spectators retain individual favorites.

The fully rigged front row and instanced terraces use the same reaction meanings. Compact density retains directed reactions. Front-row clip sampling restores its last evaluated source quaternion before adding reaction offsets, so a repeated paused tick cannot erase an unchanged animation track or accumulate offsets. Sign bearers keep their sign controller and their body allegiance matches the placard.

At the sampled Dome near-fall, Performance rendered 67 gallery instances: 24 relief, 17 disbelief, 17 still counting and 9 worry. High detail rendered 175 instances with the same reaction model and more distant arrivals. These are scene-specific instance counts, not a performance benchmark or the game's population limit.

## Signage and layout

The house board, apron strips and ribbons share one observed-outcome model. Actual counts, shoulder-up, rope saves, scored falls, final results and elimination subjects agree across displays. A blocked or missed spectacle cannot advertise a landed finish. A lamp, rail or pallet break cannot advertise a table break. Tag results name the winning team and its members.

Five sign bearers keep distinct supporter, tactician, local, dry and enthusiast voices through idle moments, reversals, near-falls and results. Local lines include “THE VALLEY SHOWED UP,” “NEIGHBORS HAVE QUESTIONS,” and “FRONT ROW / EXPERT.” Stable voices and delayed responses provide variation without inventing match events.

Text uses measured glyph widths, bounded font reduction and truncation at readable minimum sizes. It no longer uses horizontal canvas compression. Texture uploads follow changed displayed content instead of repeated scan animation; the component check observes one house-board paint across 60 unchanged frames, then one additional paint for a registered count. Reduced motion and zero crowd energy settle signs and disable the audience camera bulb while retaining text.

Rear ring walls and posters now sit behind the last audience row. Smaller rear ribbon screens moved up and outward, with mounting braces, so their housings clear both spectators and the main board. The original assets and archive bytes are unchanged.

## Executed verification

| Evidence layer | Actual result |
|---|---|
| Integrated Node regression/rig/component run | **99 passed across 15 files**; zero failures, skips or cancellations; 32.535 seconds |
| Ordinary browser journeys | **3 passed**: desktop throw drill, phone-emulated throw drill, normal Quick Match |
| Native browser audio | **2 passed**: room/contact distinction and mute cancellation; spatial prop contacts and mute |
| Complete five-test Playwright process | **5 passed**; zero skips, unexpected failures or flaky results; 142.488 seconds including build/startup |
| Seeded native bouts | **6 completed** across five venues; baseline and candidate final complete-state digests identical |
| Native renderer review | 17 principal scene/view/settings captures, two additional reverse views, and two silent 45-frame clips; no page or asset errors |
| Modern source boundary | Passed; nine entrypoints |
| Original art | Passed; 136 runtime files, 24 selected venue assets, 15 responsive images |
| Archive inventory | Passed; 6,936 entries checked against the preserved original tree |
| Production build | Passed through static-preview startup; entry assets recorded with exact hashes |

These are separate denominators. Repeated runs, overlapping tests, film frames, screenshots and input journeys are not added into one coverage total. The canvas typography/scheduling tests use an instrumented canvas; actual lettering is separately captured in Chromium. Gallery/front-row/official rig tests use the actual imported GLBs.

### Ordinary player input

Both throw-drill journeys used normal application entry and actual browser controls. Each recorded exactly three player starts: Kick, Grab and Slam, with distinct press IDs. The first Kick missed short; after movement into reach, the named Slam produced one native hit. Recorded hit loss was 17.12 on desktop and 18.07 on the phone-emulated run. There were no duplicate impacts, missing impacts, invalid losses, losses on misses, page errors, watched asset errors or gameplay runtime faults.

The desktop used keyboard Kick/Grab, movement and the visible named Slam button. The phone-emulated run used touch Kick/Grab and the visible choice, with keyboard-assisted positioning. It is not physical touch-device acceptance. Screenshot brackets are preserved because gameplay continued during capture: desktop recovery 82.60–133.00 and slam 336.35–386.75; phone recovery 161.60–212.00 and slam 492.35–542.75. Those brackets are presentation ticks, not claims of a single exact contact frame.

The ordinary Quick Match used a native opening Punch without fixing its random booking seed or injecting state. Authority advanced from tick 31 to 232, 35 rendered frames were recorded, and the visible official tracked live fighter subjects with finite hand and position data. Its screenshot spans presentation ticks 181.00–231.40. The sampled official call was normal watch; count, near-fall and result gestures are established by the separately labeled native-bout and rig evidence.

### Seeded bouts and selected-camera review

| Venue | Seed | Final native tick | Native result |
|---|---:|---:|---|
| Dome | 17 | 2,884 | Submission, winner 1 |
| Dome | 89 | 5,260 | Pinfall, winner 1 |
| Turkey Dome | 29 | 6,687 | Pinfall, winner 0 |
| Yard | 31 | 7,102 | Knockout, winner 0 |
| Underground | 71 | 4,457 | Submission, winner 1 |
| Backstage | 103 | 4,405 | Pinfall, winner 0 |

The local development lab creates each native bout and steps the real simulation. It may select a review camera, but does not inject combat events, damage or outcomes. Each draw checks that the complete native match remains unchanged. The same baseline and candidate native runs produced identical final-state SHA-256 values, recorded in `native-bouts.json`.

The two silent Dome clips cover native ticks 4544–4720 at four simulation ticks per captured frame, encoded at 15 frames per second: 1× simulation time, not measured live GPU frame rate. They include the recorded second count at 4568 and shoulder-up at 4595. Final-result views use native result tick 5260 with presentation tick 5308 through the existing disposable post-result staging path. These review cameras and post-result poses are explicitly labeled.

### Corrections retained in the evidence

The first browser launcher invoked Playwright directly and failed to find `vite` in its web-server shell. Running through the repository's npm script supplied the normal tool path. The next run completed both throw journeys but failed a test expectation that the official would appear in ordinary practice; the test was corrected to preserve the existing training policy, and a separate Quick Match test was added. The final five-test run passed. No game behavior was changed to satisfy that erroneous expectation.

Independent review also found that the development lab returned live nested metadata. Its report now returns a structured clone, and a browser probe mutates only the returned events/result/board/sign copy and verifies that subsequent reports are unchanged. A startup timeout exposed a misplaced Playwright timeout argument; the harness now uses the actual options position and writes failure diagnostics. The confirmation run passed. Selected reverse review cameras were recentered on the real pair to avoid cropping the count; that is a review-camera correction, not a game-camera change.

All `src/`, public assets and existing regression source retained identical hashes from the integrated run through final qualification. Later changes were confined to browser test expectations/new coverage, local review-harness metadata/diagnostics/framing, and documentation. Both source snapshots and those differences are retained instead of attributing earlier test-helper bytes to the final helpers.

## Reproduction

Run from a full authorized checkout with the locked dependencies and actual assets. Use the installed Chromium executable for the host.

```sh
# tools/arena-life-native.mjs — native bouts, no renderer
node tools/arena-life-native.mjs

# tests/browser — actual player input and native offline audio
FRWF_STATIC_PREVIEW=1 FRWF_CHROMIUM=/tmp/chromium \
FRWF_SOFTWARE_COMPOSITOR=1 npm run test:browser -- \
  tests/browser/arena-life.spec.js tests/browser/arena-referee.spec.js \
  tests/browser/venue-audio.spec.js --trace=off

# tools/arena-life-browser.mjs — selected native CPU review cameras
FRWF_REVIEW_FILM=1 node tools/arena-life-browser.mjs
# Optional detached-report and reverse-camera confirmation:
FRWF_REVIEW_CONFIRM=1 node tools/arena-life-browser.mjs
```

The renderer lab is loopback-only and excluded from the production Vite entrypoints. `FRWF_REVIEW_ROOT` and `FRWF_REVIEW_OUT` allow an independently materialized baseline and a separate output directory. Film encoding uses `ffmpeg`. The saved review package preserves raw records, originals, clips, source identities and the exact integrated Node command.

## Qualification boundaries

Execution used Node 24.24.0, Three 0.188.0, Vite 8.4.5, Playwright 1.66.1 and Chromium 158.0.8127.0 with SwiftShader/software compositing. Native review views are 1100 × 700; player journeys are 960 × 600 and 390 × 844. This establishes the recorded source behavior and selected rendered views, not physical-device input, native-GPU frame rates, WAN/room behavior, retention or a complete release qualification. No claim that players will never become bored is measurable from these tests.

No new move census, full native suite, extended freeze/rematch soak or hosted exhibition soak was run. The original general freeze remains a separate unresolved program issue. Cloudflare/hosted CI and the actually served production revision require post-commit observations; local passing results do not turn an unexecuted hosted job into passing CI.

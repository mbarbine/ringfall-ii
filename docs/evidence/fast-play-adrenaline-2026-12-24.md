# Fast entry, supplied royal portraits and adrenaline — December 24, 2026

## Scope and base

This is the owner-authorized next stabilization/polish batch after merged [PR #129](https://github.com/mbarbine/plathorm-FRWF-2/pull/129). Development started on `7ffd66a57f611f2672d0518d8b0d628f3eb22de8`, tree `044da1a8bd4a686e1c9ef333fa07d5525f0b18bc`. Before pinning, the pass incorporated documentation-only main `4df7944264f2bfa69a2ef195faeac8c615461409`, tree `c4bc58f53c76ded63d2857fc3e87e8709ace2d37`, preserving its deployment and preview-capacity findings. The [implementation guide](../FAST-PLAY-AND-ADRENALINE.md) and U19/U20 in the [user test specification](../USER-TESTING-EXPECTATIONS.md) define the exact feature and compatibility contract.

The source simplifies entry around Play now and Play with friends, retains all existing modes/options/practice routes, uses the two supplied image files without changing their bytes, and implements a recorded version-one adrenaline policy. Defaults are one activation across the match, recipient health ≤25%, fatigue ≥75%, opposing health ≥50%, a seeded 0–2-second eligible wait and 10 seconds/600 ticks of fatigue immunity. Opponent fatigue does not affect eligibility.

## Integration defects corrected during the pass

- Shared matchup hashes now open their enclosing setup section, including cold entry and subsequent hash navigation.
- New tuning survives Quick play and saved matchup links. Unknown policy versions are refused by the saved-booking reader.
- Scripted practice does not inherit the new ordinary-match preference.
- Rematch and Timeline → Same seed preserve the booked policy, including an older card's absence of the policy.
- Highlight snapshots retain activation phase; sparse ring-boundary interpolation keeps the effective stamina and countdown consistent.
- Private host tuning survives authoritative booking, reconnect and rematch. New ranked bookings receive server-owned defaults; pending draws and preserved reserve are omitted from public snapshots.

## Development evidence before source pinning

The landing runs were executed in the isolated development checkout, with the above base and uncommitted candidate changes. They do not claim a clean pinned revision. Raw reports and screenshots are retained under `evidence/landing/` in the handoff bundle.

| Executed run | Actual result | Scope |
|---|---|---|
| Initial landing browser pass | 5 passed, 0 failed | Desktop/mobile layout, original options and host/join controller paths |
| Expanded browser pass | 10 passed, 0 failed | Landing, saved-card links, original royal/Online Tag prefetch, desktop/phone PWA controls |
| Final focused landing pass | 2 passed, 0 failed | 44px phone links and existing stalled-registration recovery |
| Landing component set | 28 passed, 0 failed | Navigation, invitation parsing, duplicate submit/admission, Quick options, PWA secondary ownership |
| Result/practice integration regressions | 2 passed, 0 failed | Actual menu builders/callbacks preserve old bookings and practice |

These sets overlap. Their counts are not additive unique coverage. The browser host/join tests use a mocked transport and are separate from the actual Worker integration below. The existing recovery case resumed its retained Quick route at cinema, 1600×1000 drawing buffer, shadows enabled and normal motion, with advancing frames and no page errors; it does not qualify sustained gameplay.

The deterministic ordinary-input recording starts without health/reserve edits, earns the boost at tick 2270 and expires at tick 2870. Authority regressions cover thresholds, costs, both slots, four-player eligibility, saved reserve, checkpoints, damage, ending and once-per-match behavior.

The adrenaline browser attempts are retained separately. The first failed before execution because the direct runner did not provide Vite on the server PATH. The second completed one settings pass and one replay harness failure: saved replays deliberately do not populate the live-input evidence collector. The corrected third run completed **one pass, one failure and zero skips** in 142,487 ms. Settings persistence, disable and reset passed with a reviewed screenshot. Natural playback reached tick 460, short of activation at 2270, within the unchanged 90-second deadline. Cinema, 1600×1000 drawing buffer, normal motion, 1× playback and shadows remained enabled; no page errors or graphics loss were recorded. The activation/countdown/expiry visual stage was not reached. Software-rendering progress does not establish native-device performance or a successful full-playback result.

## Pinned source and merge

The clean candidate is [`25026e8e1e3c4cdf1a31b850479bc12a8904adb9`](https://github.com/mbarbine/plathorm-FRWF-2/commit/25026e8e1e3c4cdf1a31b850479bc12a8904adb9), tree `b3e3f89f3f40cba19e9149e9135ff28ae2db03f4`. The owner merged [PR #130](https://github.com/mbarbine/plathorm-FRWF-2/pull/130) on December 24 at 2:52:16 p.m. EST as [`103e6f01bd475c9401825e9509c742c6585db7ce`](https://github.com/mbarbine/plathorm-FRWF-2/commit/103e6f01bd475c9401825e9509c742c6585db7ce). The merge has the identical tree. Candidate qualification and deployed-source identity therefore refer to the same recorded source bytes; the merge does not turn an incomplete or failed test into a pass.

## Pinned local qualification

All seven stages completed on clean candidate `25026e8e1e3c4cdf1a31b850479bc12a8904adb9` using Node **v24.24.0**. The driver checked the exact HEAD and clean worktree before and after every stage. `evidence/pinned/qualification.json` records the commands, times, exit statuses and source identity; each stage's named `.log` is retained beside it in the handoff bundle.

| Command | Result | Duration | Scope |
|---|---|---:|---|
| `npm test` | Passed, exit 0 | 3,820.897 s | 6,494 Node tests; 0 failures, cancellations or skips; all 252 CPU bookings (seven formats × 36). |
| `npm run check:modern` | Passed, exit 0 | 0.349 s | Nine current-runtime entrypoints and the constructor/input-scheduler boundary. |
| `npm run verify:art` | Passed, exit 0 | 0.598 s | 136 original runtime files; 24 selected venue assets; 15 responsive venue images. |
| `npm run verify:archive` | Passed, exit 0 | 0.431 s | 6,936 original file entries against tree `7ea89ff24b109c988fe3afce9edde899d7d955c2`; manifest scope. |
| `npm run test:legacy` | Passed, exit 0 | 7.604 s | Both sample paths under rules 1–37 and ten historical snapshot scenarios agree with the rules 38 archive. |
| `npm run check:edge` | Passed, exit 0 | 12.206 s | Production build and Wrangler dry run completed. |
| `npm run test:rooms` | Passed, exit 0 | 88.007 s | Actual isolated local HTTP/WebSocket Worker integration completed. |

The Node portion took **3,610,001.932 ms**; the complete `npm test` command, including CPU bookings, took **3,820.897 seconds**. Its CPU table retains all 36 completed bookings for standard, ironman, ironman-5, brawl, tag, royale and best-of-three. These are simulation and fitted-rig regression results; they do not stand in for a full browser/device gameplay pass.

The final local offline inventory, build **`b3c29d93c70d588ba26b0e7f`**, verified **245 offline files / 130,044,975 bytes**, including a **20-file / 5,478,817-byte shell**. The service worker's embedded manifest matches the sidecar. All **196 public files** were copied byte for byte; both supplied royal photographs match their uploads, public copies and built copies and are included in the offline inventory. `evidence/pinned/assets.json` retains their hashes and exact scope. Offline-inventory totals exclude the generated manifest/service-worker files and are separate from the hosted static totals below.

Development suite counts remain attached to their original uncommitted source state and are not relabeled as clean-candidate runs. Repeated suites overlap; their counts are not additive unique coverage.

The new actual Worker assertions cover private host tuning at two- and four-player start, public unused records in full/compact packets, booked tuning after same-isolate reconnect, server defaults for new ranked bookings, and retained tuning plus `used:false` after a unanimous rematch. The network scenario does not consume adrenaline before reconnect or rematch. Consumed `used:true` to fresh `used:false` reset, active full/compact projection without private fields, exact sampled activation/expiry and highlight seeking are separate component checks.

Full JSON/structured-clone continuation preserves the private reserve and once-per-match gate in the authority tests. It does not establish Durable Object restart recovery. Live rooms retain their match in memory; after a started room loses that state, the existing server path rejects it as `410 room-interrupted` rather than inventing seats, progress or a result.

## Additional custom-policy browser check

The single external case on clean candidate `25026e8e` completed **0 passes, 1 failure, 0 skips and 0 flaky results** in Chromium **158.0.8127.0**. The case took **34,202 ms**; the complete reported run took **65,983.788 ms**. `evidence/adrenaline-tuned/run1/browser-report.json`, `observed-summary.json`, the raw receipt, `trace.zip`, preflight and postflight records are retained in the handoff bundle.

The test used the actual Controls panel to choose **two seconds** of immunity, own-health threshold **100%**, fatigue threshold **1%**, opposing-health threshold **50%** and **zero random wait**. It then entered through **Play now** and sent an ordinary visible Jump. There were no health, stamina, clock or seed writes, replay substitution, renderer reductions, retries or deadline extensions. The CPU remained active. The naturally selected booking seed was `424493574`; human slot 0, King of England (base `atlas`), received the boost.

| Retained diagnostic observation | Result |
|---|---|
| Ordinary player Jump receipt | Started at tick 41 |
| Earned adrenaline event | Tick 42; exactly one activation event retained |
| First visible `Adrenaline · 2s` DOM/layout sample | Tick 43; stamina meter described fatigue immunity |
| Visible `Adrenaline · 1s` DOM/layout sample | Tick 105 |
| First hidden badge sample | Tick 167; selected policy predicts expiry at tick 162 |
| Later normal stamina meter | 96% at the hidden-badge observation |
| Gameplay progress | Tick 67 → 167; recorded frames 10 → 22; final phase live |
| Arena progress | Authority tick 86 → 167; render frame 70 → 88 |
| Largest recorded frame gap | 4,217.6 ms |
| Largest authority-progress gap | 4,094.4 ms |

The active-game `page.screenshot` exceeded its unchanged **10,000 ms** deadline. The call log reached “fonts loaded”; the trace puts that at 225.634 ms after capture began and the failed call at 10,017.303 ms. It provides no subsequent RAF/capture-stage boundary, so the stalled stage cannot be localized from this log. There is no active-game PNG, and the trace inventory contains no screencast frames or image resources from which one could be recovered.

The screenshot failure occurred before the later countdown, expiry and post-expiry continuation assertions. Those assertions **did not execute**. The diagnostic observations survived the test's `finally` block; they are narrower observations, not a passing browser test or frame-by-frame visual proof. Ticks and frames advanced, so a continuous freeze was not observed across the whole interval, but the multi-second gaps are material. This run does not prove a capture-only problem or smooth uninterrupted gameplay.

The retained conditions were **cinema**, a **1280×800 viewport / 1600×1000 drawing buffer**, pixel ratio **1.25**, shadows enabled, normal motion and asserted **1× speed**. There were no recorded page errors, runtime faults or graphics losses. Those facts do not cancel the failed capture or qualify performance.

The pristine desktop landing capture completed successfully before the match. Manual review confirms both supplied photographs, the prominent Play now/Play with friends actions and legible collapsed sections without overflow. It is saved as `pinned-landing-desktop.png` inside the run's case directory. Source remained clean `25026e8e` before and after; the complete 248-file build manifest hash remained `c4f3b891629ca50fb72e50d363ce630749204a5024cb18cbabc65a51b7aa4076`.

This is a **shorter custom-policy case**. It does not replace the earlier failed default-policy saved-replay case or qualify the default ten-second HUD/countdown/expiry sequence, native-GPU performance, physical devices or sustained play. The earlier corrected default-policy run remains one pass, one failure and zero skips, with activation not reached within its unchanged deadline.

## Branch preview failure

The [candidate preview check](https://github.com/mbarbine/plathorm-FRWF-2/runs/159666514935) completed unsuccessfully on December 24 at 2:36:28 p.m. EST. The authenticated Cloudflare dashboard showed a successful `npm run build`, with 26 new and 221 existing static assets, followed by failure of `npx wrangler preview` with error **10067**. The account had all **500 Durable Object namespace slots occupied**, of which **485 were preview-owned**. `evidence/cloudflare-preview.json` records this failed preview and its source identity. No namespace deletion or successful preview is claimed.

That earlier preview failure is separate from the later successful production deployment below. It is not a production-build failure, and production success does not erase the preview-capacity problem.

## Production deployment observed after merge

The authenticated Cloudflare dashboard records successful production build `13e438b6-61da-42df-95d0-fc8faf4cc62b` from merged source `103e6f01`, using `./cloudflare-deploy.sh --fast` and Node `26.15.1`. The deployed Worker version is **`85ca8f82-96f9-4fb2-8c39-b146a8ca5f1a`**. Its deployment verifier confirmed **247 static files / 130,135,851 bytes** through **[workers.dev](https://plathorm-frwf-2.phear.workers.dev)**, with package version `0.5.1` and rules `39`. The build timestamp is December 24 at 2:54:05 p.m. EST. `evidence/cloudflare-production.json` retains the authenticated observation, exact source/tree identity and hosted verification details.

The production static digest is `b1b6e460a5ca9403a146ca605e6005be61ec4e9ac1059bbe52277649c9b621a8`; the entry-asset digest is `cf45b0ec64ac70ac960b579c94b4a1ed13bab675cc36a3b077eb7d2c6397724c`. These are deployment-verifier results, distinct from the local qualification inventory.

The custom domain remains **unverified**: its `/api/release` request returned **HTTP 403 with a Cloudflare challenge**. Successful workers.dev serving does not establish custom-domain identity, gameplay performance, WAN continuity, physical-device acceptance, rollback readiness or full engineering/release acceptance. Observing the deployment made no new resource changes.

## Remaining gates

No complete **F00–F10 engineering handoff** is established by this batch. The scoped owner authorization, merged source, targeted tests and successful workers.dev deployment do not independently close the retained freeze/recovery, complete stages/move evidence, full visual review, original-quality endurance, physical input/installation, WAN/soak or owner-acceptance requirements. They do not invite the full user pass or establish an overall stability percentage.

The connected Mac Browser tool reported that the originating context was unavailable. A later retry returned the same limitation, retained in `evidence/native-browser-retry.json`. Cached Chromium 158 uses SwiftShader software graphics. Native-GPU evidence and physical touch/controller coverage remain absent. The default ten-second adrenaline HUD/countdown/expiry visual stage remains unqualified because the original playback did not reach activation; any later custom-policy result has its own narrower scope. Custom-domain serving and the broader production acceptance/rollback requirements remain open despite the verified workers.dev deployment.

The isolated checkout preserves the complete recorded Git tree and current source/runtime assets, while inheriting sparse omissions of historical documentation and the heritage submodule. Original-art and archive-manifest checks describe their retained-file scope, not absent heritage bytes. Required complete-checkout and exact-candidate acceptance stages remain subject to their own receipts.

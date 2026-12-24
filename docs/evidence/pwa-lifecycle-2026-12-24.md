# PWA lifecycle stabilization — December 24, 2026

## Candidate and scope

Runtime candidate: [`bdd2f9ec`](https://github.com/mbarbine/plathorm-FRWF-2/commit/bdd2f9ecb3db84a47ed05cc44f4ec2a82311ec49), based on merged main [`fa027745`](https://github.com/mbarbine/plathorm-FRWF-2/commit/fa02774558c9f72763f3c0798053d26ccc5412a3). The runtime tree is `e60436d5b8563d334dceffd7e20f8695dcebe7e9`. Every changed blob and the assembled tree matched the authorized GitHub object before the clean local validation began. No remote branch pointed at this candidate during these tests. Any accompanying documentation-only commit leaves these runtime/test bytes unchanged.

This is a scoped F09/F10 stabilization candidate. Browser qualification is blocked in the available environment, so it remains a draft and does not close an engineering batch, invite the full user pass, or authorize release. The existing combat recovery, native GPU, device, live-room and sustained-play requirements remain open.

## Reproduced defects and resulting behavior

The immutable main baseline failed five targeted cases covering repeated same-URL shortcuts, prior-generation optional storage, slow removal and stalled download ownership. Independent controlled probes also reproduced competing-clear completion, activation timeout/readiness, late-window admission, restart admission before recovery, and a delayed registration-lookup race. Original failure receipts and the three later captured-source runnable probes are retained in the detached evidence archive; component fault injection is identified explicitly. The early five-case baseline receipt identifies the immutable source revision but does not include a standalone historical copy of its test harness.

- **Launch intent:** the first matching installed-launch notification is consumed once because the initial URL already chooses the route. Later explicit launches of that same URL work again. Quick, Gym, room, film, Royal, Rush, Levels, Wild and layout routes retain their existing precedence and wait for startup admission without being discarded.
- **Removal:** any nonempty FRWF2 optional generation can be removed even when the newest build contains only its shell. All shell generations, local saves/settings and unrelated caches remain outside the removal operation. Peers refresh inventory after completion.
- **Operation ownership:** clear/activation locks stay held after reply deadlines until the owning operation finishes or explicit recovery confirms it. Worker execution, token and initiating client/request identities prevent a rejected competing request from releasing another operation. Interrupted retries retain their recipients and uncertainty.
- **Update readiness:** old documents require their own explicit reload; the reload control waits for the captured worker to activate or control the page. Once that activation finishes, an old document's local reload requirement does not prevent a compatible freshly updated page from starting.
- **New windows and worker restarts:** startup checks controlling, active and waiting workers. A late page acknowledges its lock before enrollment, and completion racing enrollment is replayed. Peer-held maintenance is checked after worker restart, even before a surviving page invokes recovery. Ordinary active matches without such barriers do not block independent windows. Registration scheduling waits for this lookup/check.
- **Download timeout:** the controller retains the actual worker and request identity and explicitly cancels that job; a stale cancellation cannot cancel a different newer download.
- **Entrypoints:** Exhibition defers its first show and keeps recovery/reload controls reachable while show controls are inert. Main-route startup and desk prefetch use the shared guard. Existing GPU Arena/Render Lab guards inherit admission.

Older windows that cannot acknowledge the completion protocol must finish their sessions, close every FRWF2 window, and reopen the app if explicit recovery cannot establish readiness. Ordinary reload can still serve an older coherent document. No automatic reload or force activation is introduced.

## Executed validation

| Check | Source state | Result |
|---|---|---|
| Normal `npm test` Node suite, including required PWA builder contracts | Clean pinned runtime | 6,383 passed; 0 failed; 0 cancelled; 0 skipped; 0 todo |
| Subsequent `npm run test:card` stage | Same clean pinned runtime | 252 completed CPU bookings: 36 in each of seven formats |
| Focused PWA client/worker/entrypoint regressions | Pre-pin, matching final source hashes | 96 passed; zero failed/skipped/cancelled |
| `npm run check:edge` | Clean pinned runtime | Production Vite build and Worker deployment dry run exited 0 |
| Built-byte/inventory verifier | Clean pinned runtime | All original public copies, inventory digests and embedded worker inventory match |
| Modern, original-art, archive and legacy-authority checks | Clean pinned runtime | All four commands exited 0 |
| PWA Playwright `--list` | Clean pinned runtime | 9 tests discovered across 3 files; execution not performed |
| Actual PWA browser journeys | Environment blocker | No browser executable; official download HTTP 403; no current browser acceptance |

Node **24.24.0**, npm **11.21.3**; dependencies installed from the lockfile. The source checkout includes the runtime, original public assets, tests, tools and required documentation, verified against the base Git blobs. Large historical documentation/evidence was not fully materialized. This is not a claim of a fully hydrated history.

The 96 focused client/worker/entrypoint tests ran before pinning, on the identical final runtime/test bytes, using MessageChannel, VM CacheStorage and actual-entrypoint extraction fixtures. Their source hashes match the pinned runtime. Counts overlap with the full suite and are not added together. The final full run includes the PWA builder contract exactly once through the normal `npm test` runner; its missing-file preflight prevents Node discovery from silently skipping that required contract.

The local production inventory is build `1f7c1e4db6f2ea49a698c792`: **242 offline files / 129,625,415 decoded bytes**, including **20 shell files / 5,459,853 bytes**. The separate deployment-output manifest covers **244 served-file entries**; `_headers` is configuration, not an offline asset. Public originals match their output copies byte-for-byte, every PWA digest/size is valid, and the embedded worker inventory equals `pwa-assets.json` (SHA-256 `f522cf0ff35a29aa33c40447072e70ef6795447516d5926f62f4f68e96c262f5`). Chunk composition accounts for the inventory-count change from the previous pass; no original artwork was removed.

Build/preservation commands overlapped the full functional suite. Recorded command durations are execution observations, not isolated performance benchmarks. The Worker command was a dry run and establishes no deployment or serving result.

Original asset preservation, deterministic authority and graphics configuration remain separate from actual rendered-performance acceptance. This batch changes PWA lifecycle/startup integration and qualification, without claiming to solve the retained combat freeze or supply a native-GPU result.

## Browser evidence and remaining gate

The new real-browser definitions cover a delayed actual CacheStorage deletion with existing and late Quick windows, and removal of an older pack after a coherent shell-only update. They use the actual production build and public controls, with named storage faults. The late Quick case allows normal post-clear asset repopulation; the separate quota-controlled case checks removal, shell retention and preservation sentinels. Sentinels do not establish a complete progression migration.

The browser executable is missing. The official Playwright Chromium download returned HTTP 403; the system Chromium wrapper has no backing executable. Connected-browser access lacked its originating context, and the permitted cloud browser could not reach the loopback fixture. Syntax/list discovery is not execution. There are no new browser screenshots, visual acceptance, physical installation or operating-system shortcut results for this candidate.

F09 now explicitly requires `pwa-automated-contracts` source/component evidence and `pwa-browser-lifecycle` browser evidence, with zero failed/skipped checks. Missing required layers or metrics hold F09 and F10. The sixteen-stage inventory and existing whole-program obligations remain intact. User testing, physical-device acceptance and release approval stay pending.

The next engineering gate is candidate-specific PWA browser execution and review on an available local runner: `FRWF_STATIC_PREVIEW=1 npm run test:pwa:browser`. This scoped command does not replace the retained unfiltered browser/program stages or original-quality recovery/native-GPU work. Cloudflare continues to use the existing `cloudflare-deploy.sh --fast` policy; this pass does not change deployment settings or production resources.

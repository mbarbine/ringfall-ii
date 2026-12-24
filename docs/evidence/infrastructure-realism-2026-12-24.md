# FRWF2 infrastructure, realism and stabilization audit

December 24, 2026. Baseline: `b1f125d7a36c9ed2082195bf81d57494839ec39e`, tree `d3f2f0a9ea5742da0b8e9f7edc16a52342379c73`; package 0.5.1, rules 39. This is the consolidated record for the infrastructure, crowd and documentation batch. It does not replace the F00–F10 acceptance contract or record a release approval.

## Publication and latest observed deployment

[PR #129](https://github.com/mbarbine/plathorm-FRWF-2/pull/129) was prepared as a draft, then merged by `mbarbine` at **14:11:19 EST / 19:11:19 UTC** while the audit continued. Main became `7ffd66a57f611f2672d0518d8b0d628f3eb22de8`; its tree `044da1a8bd4a686e1c9ef333fa07d5525f0b18bc` is identical to reviewed PR head `eafa37e1b1e880603a73450b12c740b8289eefff`. The assistant did not perform that merge. Publication did not supply the missing engineering acceptance receipt.

Cloudflare production build `4a314293-7278-43fe-b436-c81a04026e07` succeeded, and the authenticated deployment view showed Worker version **`019734d6-8144-4602-8951-576b81c79e7e` at 100% traffic**. Its downloaded log records **244 static files / 129,718,632 bytes** verified through workers.dev at 19:13:17 UTC. The production build used Node 26.15.1. Offline comparison of that retained receipt with the local configuration-build inventory matches the complete static digest, entry-asset digest, all 26 listed JavaScript/CSS entry assets, and PWA build ID `10d0bc806995bb3585413cc8`. This compares recorded build evidence; it does not perform a fresh serving fetch. The custom-domain confirmation again remained unverified after a Cloudflare challenge. This is deployment-time asset verification plus an observed traffic assignment, not sustained-play, native-GPU, WAN or rollback acceptance.

The later production Settings snapshot confirms **Logs on, invocation logs on, persistence on, and 10% sampling**, with Traces and Issues off. Query removal and source-map policy were validated from the committed configuration; the dashboard does not expose a captured request proving redaction. Earlier OFF/baseline measurements below remain explicitly historical.

The branch preview failed separately with Cloudflare error **10067**: **500 Durable Object namespaces occupied, 485 owned by Previews**. The Vite build and changed-asset upload succeeded before namespace provisioning failed. This account-wide preview count is not an attribution of every namespace to FRWF2. Three historical FRWF2 previews associated with merged branches were matched to merged branches and their 15 separate namespace bindings; the cleanup proposal and retention gap are recorded below.

Engineering acceptance and the full user-testing handoff remain **HOLD**, even though this runtime is deployed. No overall stability percentage follows from a successful production build.

## Scope and evidence boundaries

The audit covers the declared Cloudflare topology, deployment and cache configuration, critical public telemetry and optional-AI paths, Fight Lab persistence, crowd reaction/replay code, repository inventory, and the relationship between the documentation and executable acceptance tools. It is not a new visual review of all 539 moves or every line of historical code.

The current source, tests, tools and original runtime assets were recovered into an isolated checkout from verified Git objects and the authorized GitHub connection. Another active workspace was left untouched. The checkout omits 779 historical documentation artifacts and the heritage submodule; source and original runtime assets are present. The archive command validates its 6,936-entry manifest, not the absent heritage file bytes. These limits prevent a claim of a complete historical-byte checkout.

GitHub reports a successful **Workers Builds: plathorm-frwf-2** check for baseline `b1f125d7`, starting at 17:09:19 UTC and completing at 17:10:55 UTC on December 24. An authenticated Cloudflare dashboard audit, recorded at 17:56:03 UTC, shows that baseline deployed at **100% traffic**, with Worker version `6ae13b5f-f64e-4acd-922b-8544545ee574`. The expected eight bindings and hosted build settings were observed. That baseline observation predates the PR #129 deployment recorded above. The integrated application test receipt belongs to `1dcca453f5510a846054baf3de41d4542b459de2`.

The downloaded baseline build log records deployment-time verification of **244 static files / 129,718,234 bytes** through `plathorm-frwf-2.phear.workers.dev` at 17:10:51 UTC. The same receipt leaves `frwf2.ja1.io` unverified after an HTTP 403 Cloudflare challenge. This is a retained deployment-time receipt for the baseline and workers.dev origin; this audit did not independently fetch and hash current serving bytes. A later cloud-browser request to the custom-domain release endpoint also returned HTTP 403 with a generic Site Unavailable page. Neither that request nor the execution environment's earlier `x-openai-site-blocked` response establishes a production outage.

The local Cloudflare API command still has no credential. Its clean-candidate receipt is **not-run**, with zero API requests; the separate authenticated dashboard observation does not replace or relabel that result. Scoped zone security inspection followed the Worker audit. Exact DNS records, certificate bytes, full invoice attribution, current custom-domain byte verification and rollback verification remain open; the later candidate rollout is recorded above. A later Security Events review corroborates the release-probe challenge and identifies its bot-management rule, as recorded below. Both the **Game acceptance** and **Live federation** GitHub workflows are `disabled_manually`; older failed runs do not describe current main. The committed acceptance workflow currently budgets 90 minutes for each verification/Node-24 job and 15 minutes per browser shard; historical operations entries describing a 45-minute budget are scoped to their earlier date.

The repository's `.nvmrc` and hosted build both use Node **26.15.1**. This local qualification uses Node **24.24.0**, within the declared engine floor. It supplies no new pinned-Node-26 or physical-device result. The production pin was preserved.

The user selected their Mac with the Browser plugin for the next native-device pass. The connection retry still reported that this conversation lacks the originating browser context, so no Mac gameplay or GPU identity was observed. The requested next step is to open this same conversation in the Mac browser with the extension and send a message there. This is an access-context limitation, not a failed game test.

The existing public UI can show frame intervals, input queue delay, last-tap status and press-to-pose submission latency. It does not expose GPU adapter identity, exact command/action IDs or four independently measured liveness channels. The detailed engineering observers are loopback-only. A visible Mac review can add useful device evidence; the formal receipt still requires the appropriate existing harness or approved diagnostics for the missing measurements. The retained `visual-review/native-browser-verification.md` gives the actual routes, controls and limits, without substituting the simplified GPU Arena or Render Lab for full production rendering.

## Findings and implemented corrections

### 1. Public telemetry needed limits and provenance separation

The public telemetry route previously read the full body before validation and fed anonymous submissions into the aggregate used by scheduled evaluations. The corrected boundary checks the request origin and JSON type, limits the actual streamed body to 64 KiB, validates the current schema/rules and bounded roster/statistics fields, and applies the existing admission ledger's dedicated telemetry allowance. Two-, three- and four-seat records remain valid, including Royale. The Durable Object validates again and copies only aggregation inputs.

The allowance is 30 accepted submissions per source digest per hour. A shared public IP shares that budget; this limits reporting, not local gameplay. Origin checking is a browser boundary, not authentication of a telemetry author. Anonymous observations are therefore explicitly unverified even when well formed.

Scheduled evaluations and client observations now have separate storage and API provenance. A client record cannot change the trusted report or generate a CPU proposal. Historical mixed-source keys are retained. Fresh scheduled evidence starts a separate aggregate; an already-completed cycle is not replayed merely to populate it, so the new report may remain empty until the next scheduled evaluation. No historical data is silently relabeled as trusted.

### 2. Optional AI could hold work behind a slow response

Persona and recap generation previously waited inside Fight Lab's exclusive mutation queue. These note GET requests now use their own coalesced cache path outside that queue; they can still invoke inference and persist cache entries. The optional-AI helper races the provider response against a 2.5-second timeout and uses authored fallback on timeout or failure; Corner Coach uses the same helper. This is not an end-to-end response-time guarantee: storage work and event-loop/platform delays can extend total latency.

While a provider request remains unresolved, the helper suppresses another call using the same in-memory AI binding instance in that isolate. A late result cannot overwrite the fallback already saved. The helper does not cancel provider computation or impose an account-wide concurrency or spending limit. Combat authority, fixed-step timing, outcomes and input processing have no dependency on these note responses.

### 3. A failed report write could leave a falsely complete evaluation

The baseline persisted its card before the aggregate/report/proposal. An injected report-write failure reproduced a card and aggregate with no report; retry returned successfully while leaving the report absent because the cycle already looked complete. The corrected evaluation saves the card, aggregate, report and proposal in one atomic multi-key storage operation. Client aggregate/report updates are paired as well. An unsupported current proposal replaces a previous proposal with `null` instead of leaving stale advice visible.

Cloudflare documents atomicity for a storage method operating on multiple key-value pairs: [SQLite-backed Durable Object storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). The component regression injects failure before the atomic checkpoint and verifies complete retry without duplicate accounting. Live persistence/failover observation remains a separate operational check.

### 4. Spectators could react to the wrong broken object

After a table had broken, the front-row code treated a later generic `break` event as another table impact and used the old table location. Actual `recordLanding` chair/bin receipts reproduced the problem. Spectators now react to the recorded contact or object coordinates. A narrowly identified older table event retains its legacy location fallback. Invalid coordinates cannot produce nonfinite audience transforms, and recovery restores each spectator's seat.

The correction changes existing spectator movement and the location of its response. Audience density, geometry, detail, render resolution, shadows, combat timing and authority remain unchanged. Reduced-motion settings continue to suppress the retreat animation.

### 5. An early replay seek could lose its crowd story

The crowd helper applied its 128-event budget to the end of a stored history before excluding future events. With a complete history present, an early seek could therefore lose valid observed reactions and comeback context. It now locates the displayed event prefix first, then applies the same bounded reaction budget. Live frames retain a constant-time prefix check; earlier seeks use a binary search on native tick-ordered events.

This is a reproduced presentation-helper defect with full-history input. Existing normal highlight snapshots already filter future history, so the correction is not claimed as the cause of the five-second gameplay freeze. Historical rules retain their previous behavior, and the helper does not alter recorded events or gameplay randomness.

### 6. Documentation overstated missing tooling and understated remaining evidence

The documentation still described expanded-program accounting, detached receipt forwarding and freeze accounting as unimplemented. Those tools now exist. The current-state, qualification, program-gate and testing guides were reconciled against their actual code. The Three.js pin is corrected to 0.188.0.

The distinction now made explicit is between **implemented accounting** and **accepted evidence**. The local qualification wrapper runs 13 stages. It is not the separate stabilization handoff, which requires 11 batches, 36 batch checks, 16 stages, and all 539 existing move IDs against five criteria. Historical passing runs remain dated and scoped to their original commits. No missing evidence has been converted to a pass.

## Cloudflare configuration and observed production state

The table incorporates the later PR #129 production deployment. The operational measurements below retain the earlier baseline observation window. No resource was manually provisioned and no zone policy was changed; the owner merge triggered the existing automatic deployment path.

| Component | Configuration and observation | Remaining boundary |
|---|---|---|
| Worker | `plathorm-frwf-2`; merged `7ffd66a5` at 100% traffic on version `019734d6-8144-4602-8951-576b81c79e7e` | Current custom-domain byte verification and rollback |
| Static assets | `ASSETS` observed; `dist`, Worker-first `/api/*`; PR #129 production log verifies 244 files / 129,718,632 bytes through workers.dev | Current custom-domain verification and cold/warm delivery measurements |
| Version metadata | `CF_VERSION_METADATA` observed; `/api/release` exists | Current direct verification remains blocked |
| Match authority | `RING` / `RingRoom` observed; fixed 60 Hz authority in source | Active-match WAN, reconnect and sustained-play qualification |
| Federation/admission | `LADDER` / `FederationLadder` observed | The deployed correction still needs representative production observation |
| Custom designs | `WRESTLERS` / `WrestlerRegistry` observed | Whole-mode and persistence acceptance remains separate |
| Coaching | `CORNER` / `CornerCoach` observed | Provider timeout/fallback is tested; live latency and inference cost remain separate |
| Evaluations/show | `LAB` / `FightLab` observed | Atomic checkpoints and provenance separation are deployed; live failover remains separate |
| Workers AI | `AI` observed; optional notes, no model in combat authority | Inference usage and cost attribution |
| Schedule | Repository and deployment log agree on `0 */6 * * *` | Four cron slots per day, separately from Durable Object alarms |
| Observability | Later production Settings shows Logs on at 10%, invocation/persistence on, Traces and Issues off | Sampling can miss failures; redaction policy was validated from configuration |
| Worker URLs | Production workers.dev and preview URLs enabled; `frwf2.ja1.io` attached as Production custom domain | Routing configuration alone does not establish current serving availability |
| Hosted builds | `main`; builds enabled; no separate build command; `./cloudflare-deploy.sh --fast`; root `/`; include `*`; build cache enabled | Build/deploy policy does not supply engineering acceptance |
| Other services | No declared R2, D1, Queues or Workflows; no queue consumers in the observed settings | No new resource or media migration introduced |

### Operational measurements and their limits

The last-24-hour **Worker** dashboard showed **35 invocations: 32 HTTP and 3 cron**, with **0.0% exception and 5xx rates**. Its HTTP response counts were **20 status 200 and 12 status 404**. The 404 paths were not available in the aggregate panel; their count does not establish broken game routes. CPU p99 was **2.8 ms**, request-duration p99 **332 ms**, wall-time p99 **425 ms**, and startup p99 **394 ms**. The baseline deployment log separately measured Worker startup at **320 ms** with a **5,692.99 KiB upload / 1,284.28 KiB gzip**. These are small-sample platform observations across deployed versions, not gameplay frame-time measurements. Static-asset requests can be handled without invoking the Worker, so the invocation count is not a player or total-page-view count.

**FightLab** recorded **816 successful invocations and one client disconnect**, including **792 alarms and 25 HTTP requests**. No CPU-limit, memory-limit, internal or thrown-exception outcome was shown. The rounded CPU/wall-time panels showed approximately **4 seconds p50 and 6 seconds p99**. This is substantial scheduled background computation even with little HTTP traffic; it is not evidence that the browser's original rendering freeze was caused by FightLab. **RingRoom showed zero requests in the selected window**, which supplies no hosted multiplayer exercise or reliability result.

The account usage panel displayed **8.86M requests / 10M**, **143.96M CPU milliseconds / 30M milliseconds**, **4.92M observability events / 20M**, and **38 build minutes / 6k**, for **December 23–January 23**. These are displayed account-wide usage figures across projects, not FRWF2 attribution, an invoice, a spending ceiling or proof of throttling. The FRWF-filtered Worker/Pages inventory returned one application, `plathorm-frwf-2`; this does not prove that every historical FRWF DNS record, deployment version or storage object has been removed.

### Zone policy and the custom-domain verification gap

The `ja1.io` dashboard showed **Under Attack Mode off**, **Browser Integrity Check on**, and Super Bot Fight Mode configured to **Managed Challenge** definitely automated traffic, **Allow** likely automated traffic and allow verified bots. Static-resource protection and JavaScript detections were off. The security-rules view showed one unrelated Gerry-host custom block, **zero rate-limit rules**, and **no user-deployed managed WAF ruleset** in that view; the managed Cloudflare and OWASP settings were off. This does not exclude the separate platform bot-management rules described below. HTTP DDoS protection remained always active. The Worker-specific Access page showed Access disabled.

A follow-up Security Events review at **18:21:11 UTC** filtered to `frwf2.ja1.io` showed **four Managed Challenge events**, all for `/api/release`. The expanded event at **12:10:47 EST / 17:10:47 UTC** identifies **Bot Fight Mode for Definite Bots**, rule **manage definite bots**, for `GET /api/release`, user agent `node`, source ASN Cloudflare, and Ray ID `a6f138b42b0a1489`. Host, path, Node user agent and time align with the baseline deployment confirmation. The retained build log does not include that Ray ID, so this is strong cross-record corroboration rather than a common-request-ID join. It confirms which rule challenged that recorded release request; it does not attribute the later cloud-browser denial to the same event.

Retain this event when designing an authenticated, host/path-scoped verification policy. Preserve the shared zone's protection and test legitimate HTTP, WebSocket and asset traffic before applying any policy change. Neither a broad bypass nor a zone-wide protection change was made here. The event JSON export did not return a download within the 30-second tool window; the actual visible DOM snapshot and a clearly labeled observation record are retained instead, without claiming a raw JSON export.

### Preview capacity and lifecycle gap

The PR #129 branch build `7699e300-e98b-45b9-8d18-61f3277e03a2` failed at 19:07:30 UTC after a successful Node 26/Vite build and 13 changed-asset uploads. The failure was namespace capacity, not a JavaScript build error. A fresh FRWF2 preview can require five isolated namespaces, while production reuses its existing five classes. This explains how the branch preview failed while the subsequent production deployment succeeded.

Read-only GitHub evidence found the following merged heads still present, unchanged from their merged PR heads, with no open PRs at the recorded observation. Authenticated Cloudflare Settings matched each exact tracking branch to five separately identified namespaces and showed **Auto-deletion on**. Its stated trigger is deletion of the tracking branch, which has not occurred. Merging a PR therefore had not removed these environments.

| Scoped cleanup proposal | Merged PR | Observed preview-owned namespaces |
|---|---|---|
| `feat/unleashed-hdr-presentation` | #40 | 5 |
| `feat/unleashed-streaming-crowd-and-film` | #49 | 5 |
| `feat/unleashed-native-gpu-playable-arena` | #61 | 5 |

At this record's publication, deletion approval is pending and no resource has been deleted. The proposal targets these three whole Preview objects and their associated state; it does not delete production classes or manipulate individual namespace bindings. The 15 namespace IDs and actual Settings snapshots are retained in the evidence bundle. Expected capacity recovery must be verified after deletion, rather than inferred from a successful button click. Cloudflare documents that preview-owned Durable Object state is deleted with its Preview: [resources and isolation](https://developers.cloudflare.com/workers/previews/resources/).

For recurring maintenance, inventory every page of Preview metadata, join exact repository/head/deployment identities to current GitHub PR state, protect active work and running builds, retain a review interval, and recheck identities immediately before applying a reviewed plan. Seven days is a proposed starting interval, not an enabled setting; this separately named capacity-recovery request is an explicit exception proposal. Unknown ownership, failed-only records and reused branches remain review items. The dashboard's ten recent entries are not a full inventory. Existing `audit:cloudflare` covers production metadata, not preview retention. Installed Wrangler 4.176.2 provides deletion but no deletion dry run or closed-PR eligibility check. No dormant GitHub Actions workflow has been presented as functioning cleanup automation.

### Ordered operational follow-up

1. **Recover preview headroom and establish retention.** Complete the scoped approval/recheck/delete/verify sequence above, then introduce a reviewed retention process with complete inventory and active-work protection.
2. **Make configuration observation repeatable.** The dashboard evidence establishes the scoped state above. Use the new read-only CLI when scoped API credentials are available; its before/after deployment observations preserve version changes and incomplete reads.
3. **Observe the deployed diagnostics policy.** The reviewed configuration now deployed through PR #129 uses 10% production invocation-log sampling, removes complete query strings, explicitly disables automatic source-map upload, and leaves traces/issues and local/preview logging off. Platform request metadata can retain ordinary headers, including client IP addresses; the application admission ledger continues to store rotating source digests. Bodies are excluded by the platform. Sampled records persist in Workers Logs, with a documented maximum retention of seven days; the patch does not set an application retention period. Sampling may omit failures and does not cap spending. See [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/). The later Settings snapshot confirms enabled 10% invocation logging and persistence. Configuration tests establish the query/source-map policy; a redacted production sample remains an operational follow-up.
4. **Close custom-domain verification and promotion policy.** Use the now-identified bot-management event to reconcile custom-domain release/assets verification and rollback behavior. Preserve the existing local-acceptance policy and require its complete candidate evidence before a runtime merge: main is unprotected, and Workers Builds can deploy it independently of the disabled Actions workflows. This audit did not change branch protection, the fast deployment policy or workflow availability.
5. **Attribute background compute before scaling arena intelligence.** Separate FightLab alarms, evaluations, show preparation, optional inference and active/idle rooms. Preserve advertised show behavior and fixed-step authority while measuring redundant work, checkpoint cadence and backlog. Active matches need their timers; an idle-lobby hibernation change first needs persisted seat/resume ownership and eviction tests. See [Durable Object WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).
6. **Measure delivery before changing media storage.** Preserve original quality and assets. Profile cache effectiveness, cold/warm loading, transfer/decode, bundle evaluation and memory. R2 remains a later storage decision rather than an inferred cure for frame stalls.

Raw observations are retained in the evidence bundle under `cloudflare/`, including the complete downloaded build log and separate Worker, FightLab, RingRoom, configuration and zone snapshots. Account observation is read-only and time-bounded.

### Specific compute and availability opportunities

The source review identifies the following follow-ups. These are measured-risk hypotheses and qualification plans, not implemented savings or proven causes of the observed disconnect. They use the existing services.

| Priority | Source-supported opportunity | Required proof before adopting it |
|---|---|---|
| 1 | `FightLab.alarm()` serves both six-hour evaluations and continuous broadcast scouting. Class-level percentiles do not distinguish them. Add a bounded completed-batch record for task kind, candidate count, simulated ticks, duration, retries and bootstrap, without player data or future outcomes. | Representative per-workload distributions; separate optional inference and scheduled simulation from account-wide usage |
| 2 | `measureBout()` calls the telemetry observer on every simulation step before checking whether event serial changed. Broadcast scouting also computes telemetry and turning-point outputs that `bookShow()` does not consume. | Benchmark an unchanged-serial observer guard first. Preserve identical evaluation records, selection inputs, results, ticks and replay. State-based turning-point observation must still run between events. A separate reduced bookkeeping mode requires its own proof |
| 3 | Public `/air` reads share the broadcast object's queue with synchronous scouting, while the exhibition client aborts after 3,500 ms. The observed 4–6-second class percentiles make boundary-time contention worth measuring. | Meet the existing client deadline. If a public schedule snapshot is justified, regenerate `now` and re-evaluate current/next validity on every response; preserve alarm repair, health freshness, transitions and the public-field projection. Bypassing the queue alone cannot remove synchronous CPU blocking |
| 4 | Each broadcast booking measures up to six complete candidate bouts; bootstrap may book two. Eligible unselected measurements are discarded. | After the freeze gate, evaluate a bounded private candidate pool with rules/policy invalidation and current eligibility/novelty checks. Preserve quality candidates, deterministic replay and future-result confidentiality; measure fewer fresh simulations per aired bout |
| 5 | Every admission operation cleans expired windows, but only room leases have an expiry index. The window table is bounded at 4,096 entries. Private room creation also uses separate consume and reserve calls. | Benchmark a populated ledger before adding an index or atomic combined operation. Preserve failed-attempt accounting, quotas, expiry, capacity and `Retry-After` behavior |

Source anchors at the audited candidate: `edge/fight-lab.js`, `edge/channel.js`, `src/card-lab.js`, `src/match-telemetry.js`, `src/exhibition.js`, `edge/admission.js`, and `edge/worker.js`. No candidate-count reduction, show-quality reduction, timer change, new worker, runtime model dependency or measured CPU-saving claim is introduced by this report.

## Repository organization opportunities

The baseline tree contains 3,714 tracked files and 574,098,611 logical bytes. `docs/` accounts for 437,339,914 bytes, approximately 76.2% of that tree; much is historical visual/review material. This is a logical file-size inventory, not Git pack size or a Cloudflare bill. Of 1,599 source files, 1,173 are under `src/legacy/`.

The useful maintenance work is to keep current guidance easy to find, pin historical receipts to their own source, and avoid copying old acceptance claims into current ledgers. A later archival pass can move eligible raw review artifacts to the authorized artifact store with immutable manifests and verified links. It must preserve original bytes, replay compatibility and the evidence users still rely on. Frozen rules must not be mechanically deduplicated or rewritten merely to reduce file count.

## Arena and crowd worker decision

A separate **Cloudflare crowd worker is not needed for immediate reactions or animation**. Those reactions need local, deterministic access to the observed event, current tick, camera and accessibility settings. A remote response must not delay a recoil, decide an outcome, move a player, or make offline play depend on connectivity.

| Work | Appropriate owner | Condition before adding infrastructure |
|---|---|---|
| Immediate cheering, concern, retreat and recovery | Existing local presentation | Repair event identity and timing, then profile actual frame cost |
| Expensive crowd evaluation away from rendering | Optional browser Web Worker | Measured main-thread bottleneck, bounded message/transfer cost, seek equality and unchanged quality |
| Shared show schedule and durable arena state | Existing Durable Object boundary, or a justified future dedicated object | Defined persistence/reconnect semantics and measured contention |
| Optional arena direction, recaps and authored-style variations | Cached, low-frequency service outside combat | Validated cue schema, timeout/fallback, cost ceiling and owner scope gate |
| Pose updates, contacts, hit outcomes and input response | Fixed-step authority and local renderer | Never delegated to a remote model |

If profiling later justifies a browser worker, transfer compact event/state data and bounded cue results; keep Three.js scene objects and rendering ownership local. Demonstrate identical reaction identity across seek/replay, late-result rejection and fallback. Moving crowd logic cannot by itself fix a GPU readback stall. If a remote director is eventually added, it should emit allowed presentation cues with a short validity window and an authored fallback, rather than executable scripts or authoritative game state. The present fixes use existing services and preserve the freeze.

## Ordered continuation batches

| Order | Scope | Concrete exit evidence |
|---|---|---|
| 1 — This pass | Reconcile source/gates; bounded telemetry; separate evidence provenance; AI wait isolation; atomic checkpoints; event-correct crowd; read-only infrastructure observation | Scoped reproductions, regression tests, integrated checks and honest retained visual/account limits |
| 2 — F00/F01 | Close the original freeze/recovery problem on native hardware | Separate input, authority, render submission and displayed-frame progress; unchanged quality; 10-minute combat and 30-minute rematches |
| 3 — F02–F06 | Finish existing controls, chains, pairs, ground, ropes and aerial acceptance | Real public inputs, both seats, ten eligible presses/ten visible attempts, defended/missed/interrupted outcomes and recovery |
| 4 — F07/F08 | Polish visible movement and cinematic continuity | Normal-speed multi-angle contact/load/release/fall/recovery; grounded support; prop grips; camera visibility; accessible impact/blood/motion settings |
| 5 — F09/F10 | Complete current modes, devices, room behavior and delivery | Current browser/PWA evidence, native GPU, physical input/installation, WAN/reconnect/soak, served identity and rollback receipt |
| 6 — After freeze gate | Scale likeness, materials, captured performance and optional arena intelligence | Authorized references, matched approved pilot, provenance, original-quality performance and creative approval |

Within visible polish, prioritize contact and weight before extra effects: planted feet and meaningful balance loss; hand/prop grip; momentum through throws and landings; skin/cloth/hair response tied to actual events; readable opponent reactions; and camera composition that never hides the contact or takes control away. Improve p95/p99 frame time through redundant-work removal, bounded allocation, asset preparation, instancing and event reuse while preserving the chosen detail and resolution.

A narrow read-only pose audit also found three candidates for measurement: prepare immutable garment-pattern coordinates and panel coefficients once (`ringwear.js`); reuse dedicated temporary vectors/quaternions in specific paired-boot, rising-transition and ground-strike branches (`contact.js`, `actors.js`); and reuse read-only held-object/nearest queries only within one `poseCard` invocation (`ensemble.js`). These have no measured production saving yet. Preserve precision, operand independence, final poses and replay snapshots; a cache must invalidate on every invocation, not merely when the tick changes. Do not remove matrix updates across intervening pose mutations. The retained `visual-review/performance-opportunities.md` records each source anchor and its proof requirements.

The current art is visibly stylized. Repeated spectator forms and coarse close-up hand/garment detail remain visible in the actual captures. Photorealism is a separate production target requiring authorized performer and venue reference, calibrated likeness/anatomy, materials, hair/eyes/cloth, lighting and normal-speed performance review. More polygons, stronger blood effects or an AI worker cannot certify that result.

## Stability percentage and release disposition

There is no defensible single percentage for overall stability from the available evidence. The historical PWA result at `45692798` is 10/12 browser cases, or 83.3%, with two retained capture failures. That is one scoped browser suite. The historical 6,383-test and 252-booking run belongs to `bdd2f9ec`. Neither is an overall completion percentage for this candidate.

Use three explicit candidate-specific denominators: accepted engineering batches / 11; fully evidenced move IDs / 539; passed required stages / 16. A missing detached receipt produces zero formally accepted batches; that is a statement about missing acceptance evidence, not zero implemented gameplay. Test pass rates, engineering closure, human creative approval and production approval remain separate.

Engineering acceptance and the full user-testing handoff remain **HOLD** until the existing evidence obligations are satisfied. The owner-triggered deployment is established separately above. It does not certify photorealism or finish the engineering obligations before the full user pass.

## Verification record

### Exact source identities

| Evidence | Revision | Tree |
|---|---|---|
| Integrated application, tests and preservation checks | `1dcca453f5510a846054baf3de41d4542b459de2` | `7f2a02f1612a0fd27c097131f83ef350c3553939` |
| Observability configuration, production build/dry run, local rooms and deployment contracts | `82f6bee9b12dc8f1d3e95de6ebbbd4ec226e487b` | `e3c2582b40535f597d875ecc5f70d6d612e10904` |

The configuration commit changes only `wrangler.jsonc` and `docs/operations.md` from the application candidate. The final reconciliation changes documentation only. The evidence bundle's publication and source-continuity records identify that final head and verify the governing file differences. These are separate exact-source observations; the stabilization checker does not implement cross-revision evidence inheritance, so no earlier command is relabeled as a full acceptance run on the final documentation commit.

### Executed checks

All successful command receipts below record a clean, unchanged revision before and after execution. Local Node is **24.24.0**; Wrangler is **4.176.2**. Production's Node **26.15.1** pin is unchanged.

| Command or validation | Exact source | Actual result |
|---|---|---|
| `npm test` | `1dcca453` | **6,448 Node tests passed**, zero failures/cancellations/skips; all **252 CPU bookings**, seven formats × 36, completed. Entire command: 4,038,785 ms, approximately 67 minutes 19 seconds |
| `npm run verify:art` | `1dcca453` | 136 original runtime files, 24 selected venue assets and 15 responsive venue images verified |
| `npm run verify:archive` | `1dcca453` | 6,936 manifest entries verified against archived tree `7ea89ff24b109c988fe3afce9edde899d7d955c2`; absent heritage bytes were not checked |
| `npm run check:modern` | `1dcca453` | Nine entrypoints, current-only constructor and input-scheduler boundary passed |
| `npm run test:legacy` | `1dcca453` | Both sample paths under rules 1–37 match the public rules 38 archive; ten historical snapshot scenarios agree |
| Effective Wrangler configuration validator | `82f6bee9` | Production logging/redaction/source-map settings and disabled local/preview observability match the reviewed configuration; validation made no network calls |
| `npm run check:edge` | `82f6bee9` | Vite production build and Wrangler upload dry run passed; no deployment performed |
| `npm run test:rooms` | `82f6bee9` | Fresh local Worker HTTP/WebSocket integration passed in 90,358 ms: Fight Lab, continuous show, sprint, unanimous rematch, sequence restart, four seats, resume, team forfeit, server ratings, mixed protocols, movement, corner escape, table carry, shared damage and origin checks |
| `npm run test:deploy` | `82f6bee9` | **47 tests passed**, zero failures/cancellations/skips, covering deployment/release contracts and PWA build behavior |
| Local release and offline inventory verifier | `82f6bee9` | **244 static files / 129,718,632 bytes** validated; all original public copies and offline digests checked. The embedded inventory and service-worker source match their source inputs |

The final local offline inventory contains **242 files / 129,628,540 bytes**, including a **20-file mandatory shell / 5,461,587 bytes**, with build ID `10d0bc806995bb3585413cc8`. This proves local build bytes; the later production log separately records its deployment-time verification. Build warnings about large chunks remain visible in the retained logs; no quality, asset or resolution reduction was used to remove them. The baseline receipt, local candidate inventory and later PR #129 production receipt are distinct builds and environments, retained with their own identities.

Initial focused evidence includes 45 infrastructure tests, 58 crowd/render-component tests and 17 Cloudflare-audit tests passing without skips. These counts overlap the integrated suite and are not added as unique coverage. The full suite does not run every separate stage command in the stabilization contract.

### Visual, account and acceptance limits

Controlled renderer capture retained **six successful screenshots and two before-state timeouts** at the unchanged 10-second deadline. All eight observations retained 175 active gallery instances and unchanged authority, with High detail, shadows and a 1600×1000 drawing buffer. The browser was Chromium 158 using SwiftShader, rather than the project's pinned Chromium 161 or a native GPU. This is a staged native-event/actual-renderer review, not normal-input, physical-device or complete F08 acceptance.

Post-capture comparison verifies the retained baseline modules against `b1f125d7` and the patched crowd/front-row modules against `1dcca453`. The capture itself did not record source hashes; the later comparison does not invent capture-time attestation. The offline visual viewer preserves that distinction and the failed captures.

The pinned local Cloudflare API observation remains **not-run for missing credentials**, with zero API requests. Authenticated dashboard records include both baseline `b1f125d7` and the later merged `7ffd66a5` rollout. Neither relabels the local API result. The later build log and deployment/settings snapshots establish the scoped production observations above.

Five prescribed stage commands—unit, art, archive, modern and legacy—have successful receipts on `1dcca453`. The formal checker still reports **0/11 accepted batches, 0/539 fully evidenced IDs and 0/16 receipt-accounted stages**, because no complete detached candidate acceptance receipt was submitted. This is evidence accounting, not zero implementation. The partial local checkout cannot truthfully satisfy that receipt's global `completeCheckout: true` requirement; setting it false would create an invalid receipt rather than useful partial acceptance. The configuration-stage room result and shared tests do not supply the missing exact-candidate receipt or distinct stage invocations.

Original freeze/recovery, full-quality native-GPU endurance, physical input/device/PWA, complete move evidence, WAN/soak, current custom-domain identity, rollback and owner gameplay acceptance remain open. The user selected the Mac Browser connection, but its required originating context was unavailable; no Mac gameplay or GPU result is claimed. In accordance with `AGENTS.md`, **engineering acceptance and the full user-testing handoff remain on HOLD**. The owner merge and automatic production rollout are recorded as actual events, not substituted for those gates.

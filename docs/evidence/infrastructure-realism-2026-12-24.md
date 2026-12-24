# FRWF2 infrastructure, realism and stabilization audit

December 24, 2026. Baseline: `b1f125d7a36c9ed2082195bf81d57494839ec39e`, tree `d3f2f0a9ea5742da0b8e9f7edc16a52342379c73`; package 0.5.1, rules 39. This is the consolidated record for the infrastructure, crowd and documentation batch. It does not replace the F00–F10 acceptance contract or record a release approval.

## Scope and evidence boundaries

The audit covers the declared Cloudflare topology, deployment and cache configuration, critical public telemetry and optional-AI paths, Fight Lab persistence, crowd reaction/replay code, repository inventory, and the relationship between the documentation and executable acceptance tools. It is not a new visual review of all 539 moves or every line of historical code.

The current source, tests, tools and original runtime assets were recovered into an isolated checkout from verified Git objects and the authorized GitHub connection. Another active workspace was left untouched. The checkout omits 779 historical documentation artifacts and the heritage submodule; source and original runtime assets are present. The archive command validates its 6,936-entry manifest, not the absent heritage file bytes. These limits prevent a claim of a complete historical-byte checkout.

GitHub reports a successful **Workers Builds: plathorm-frwf-2** check for the baseline, starting at 17:09:19 UTC and completing at 17:10:55 UTC on December 24. This is a build result for that commit, not an authenticated observation of current serving bytes. The **Game acceptance** and **Live federation** workflows were independently read and both are `disabled_manually`. Their older failed runs do not describe current main. Local acceptance therefore remains essential under the existing deployment policy.

There is no Cloudflare API credential in this execution environment, and the connected local browser is unavailable from this originating chat context. A public-site request returned an execution-environment response with `x-openai-site-blocked: true`. It is **not** a Cloudflare application outage observation. Live bindings, account usage, billing, hosted build settings, DNS/zone policy and current production identity remain unverified.

## Findings and implemented corrections

### 1. Public telemetry needed limits and provenance separation

The public telemetry route previously read the full body before validation and fed anonymous submissions into the aggregate used by scheduled evaluations. The corrected boundary checks the request origin and JSON type, limits the actual streamed body to 64 KiB, validates the current schema/rules and bounded roster/statistics fields, and applies the existing admission ledger's dedicated telemetry allowance. Two-, three- and four-seat records remain valid, including Royale. The Durable Object validates again and copies only aggregation inputs.

The allowance is 30 accepted submissions per source digest per hour. A shared public IP shares that budget; this limits reporting, not local gameplay. Origin checking is a browser boundary, not authentication of a telemetry author. Anonymous observations are therefore explicitly unverified even when well formed.

Scheduled evaluations and client observations now have separate storage and API provenance. A client record cannot change the trusted report or generate a CPU proposal. Historical mixed-source keys are retained. Fresh scheduled evidence starts a separate aggregate; an already-completed cycle is not replayed merely to populate it, so the new report may remain empty until the next scheduled evaluation. No historical data is silently relabeled as trusted.

### 2. Optional AI could hold work behind a slow response

Persona and recap generation previously waited inside Fight Lab's exclusive mutation queue. Those read-only note requests now use their own coalesced cache path. Optional inference waits at most 2.5 seconds before returning the existing authored fallback; Corner Coach uses the same helper. A still-running provider request prevents another call on the same binding, and a late result cannot overwrite the fallback already saved.

The deadline limits caller waiting. It does not assert provider cancellation or a billing limit. Combat authority, fixed-step timing, outcomes and input processing have no dependency on these note responses.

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

## Declared Cloudflare infrastructure

| Component | Repository configuration | Audit conclusion |
|---|---|---|
| Worker | `plathorm-frwf-2`, custom domain `frwf2.ja1.io` | One current application Worker; live settings still need observation |
| Static assets | `dist` through `ASSETS`; Worker-first `/api/*` | Existing fingerprinted delivery is appropriate; measure cold/warm serving before changing storage |
| Version metadata | `CF_VERSION_METADATA`, `/api/release` | Existing exact-byte rollout verifier is useful; build success alone is insufficient |
| Match authority | `RING` / `RingRoom` | Fixed 60 Hz simulation; resident active-match state and timers are intentional |
| Federation/admission | `LADDER` / `FederationLadder` | Existing shared limits now also bound telemetry |
| Custom designs | `WRESTLERS` / `WrestlerRegistry` | Existing validated-design boundary; no new storage service introduced |
| Coaching | `CORNER` / `CornerCoach` | Optional, cached and now bounded waiting |
| Evaluations/show | `LAB` / `FightLab` | Existing scheduled processing; checkpoints and evidence provenance corrected |
| Workers AI | `AI` binding | Noncritical notes; no model in the combat loop |
| Schedule | `0 */6 * * *` | Four cron slots per day, plus existing Durable Object alarm behavior |
| Other services | No declared R2, D1, Queues or Workflows | No migration or new resource is justified by the defects fixed here |

### Operational improvements still requiring real account evidence

1. **Observe configuration drift.** Read deployed bindings, active versions/traffic percentages, cron schedules, the exact custom domain and workers.dev state; compare them with the checked-in configuration. Preserve incomplete/denied reads as unknown. The new read-only observation command makes this inventory repeatable without changing resources or exposing binding values.
2. **Make logging intent explicit after measuring usage.** Wrangler currently has no explicit observability/sampling/query-redaction policy. This does not prove that live logging is off. Inspect live settings, request volume, retained errors and cost first; then choose event fields, sampling and retention. Avoid putting input tapes, tokens or private custom data into logs. See [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).
3. **Verify hosted build policy and production identity.** Confirm the hosted `./cloudflare-deploy.sh --fast` command and current branch-trigger behavior, then verify `/api/release`, entry assets, original static bytes and rollback compatibility. These settings are outside the npm alias and Wrangler file. Neither a successful build nor the observation CLI approves deployment.
4. **Measure active and idle Durable Object cost separately.** Active matches need their fixed-step timer. Blanket WebSocket hibernation would not preserve that design. An idle-lobby optimization would first need persisted seat/resume attachments and eviction/reconnect tests. See [Durable Object WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).
5. **Measure delivery before migrating media.** Preserve the original quality and assets. Inspect cache-hit ratios, cold/warm loads, transfer and decode time, bundle evaluation and memory. R2 is a later storage/operations decision, not an automatic performance fix.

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

The current art is visibly stylized. Repeated spectator forms and coarse close-up hand/garment detail remain visible in the actual captures. Photorealism is a separate production target requiring authorized performer and venue reference, calibrated likeness/anatomy, materials, hair/eyes/cloth, lighting and normal-speed performance review. More polygons, stronger blood effects or an AI worker cannot certify that result.

## Stability percentage and release disposition

There is no defensible single percentage for overall stability from the available evidence. The historical PWA result at `45692798` is 10/12 browser cases, or 83.3%, with two retained capture failures. That is one scoped browser suite. The historical 6,383-test and 252-booking run belongs to `bdd2f9ec`. Neither is an overall completion percentage for this candidate.

Use three explicit candidate-specific denominators: accepted engineering batches / 11; fully evidenced move IDs / 539; passed required stages / 16. A missing detached receipt produces zero formally accepted batches; that is a statement about missing acceptance evidence, not zero implemented gameplay. Test pass rates, engineering closure, human creative approval and production approval remain separate.

The release remains **HOLD** until the existing evidence obligations are satisfied. The full user pass is not the place to discover unfinished engineering. This report does not invite that pass, claim photorealistic completion, provision a new worker or establish a live deployment.

## Verification record

Integrated candidate identity and final command results are recorded in the follow-up receipt for this same batch. Initial focused evidence includes 45 infrastructure tests and 58 crowd/render-component tests passing without skips. Those suites overlap later integrated checks and must not be added to them as unique coverage. Controlled renderer capture retains six successful screenshots and two initial before-state capture timeouts at the unchanged 10-second deadline; it is a staged native-event/actual-renderer review, not a physical-input gameplay acceptance run.

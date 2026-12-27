# FRWF2 · player-informed AI refinement and schedule engineering

## Current program authorization

December 26, 2026 (Eastern). Michael authorized full-scope development, including parallel infrastructure, AI learning, experimental evaluation, cinematic gameplay, streaming and the broader six-workstream roadmap, with implementation as work becomes ready. This supersedes the previous development-only feature freeze. It does not waive release qualification, user acceptance, privacy, asset rights, deterministic authority, rollback, or unchanged-quality requirements. Package 0.5.3 and rules 39 are unchanged by these offline tools. Do not deploy an unqualified runtime or promote an experimental policy simply because its implementation exists.

## Implemented now

The recovered local refinement toolkit is independent of deployed game code. It reads a bounded private dataset, reports player cohort gaps and produces optional, decision-only difficulty hypotheses from reproducible scheduled-proxy development fixtures. The scheduler records a six-hour UTC cycle, transactional SQLite state, dependencies, leases, bounded retries, and hashed receipts. The native runner executes existing evaluation commands in an exact, clean Git checkout. No dataset collection, live training, hosted scheduler, new service, policy switch, or account mutation is implied by these tools.

Source files: [cohort analysis](../tools/refinement-cohorts.mjs), [cycle](../tools/refinement-cycle.mjs), [scheduler](../tools/refinement-schedule.mjs), [SQLite ledger](../tools/refinement-ledger.mjs), [native runner](../tools/refinement-runner.mjs), and [regressions](../tests/refinement.test.js). Existing [AI combat](ai-combat-pass.md), [infrastructure headroom](CLOUDFLARE-HEADROOM.md), and [qualification](TESTING.md) remain the governing interfaces.

## Learning from the player population

Invite all eligible players to participate through an informed, optional data contribution path. Do not exclude touch, controller, accessible controls, less experienced players, online seats, group modes, or difficult network conditions. Never infer consent from play, nor repurpose historical anonymous submissions as consent-attested training records.

The offline input envelope has schema 1, full Git revision, rules number, registered difficulty table version, and at most 20,000 rows in a 16 MiB JSON file. Each row has a nonidentifying 64-hex sample ID, source, development/holdout assignment, and a match telemetry v1 record. For player rows include explicit consent attestation for **every** participating human seat. Context fields are coarse bounded enums for input, device, motion, network, experience, broad region, accessibility, venue and mode. Unknown values stay unknown. No exact location, account identifier, IP, free text, chats, raw input stream or performer likeness is required for this dataset. Keep inputs and receipts private.

The analyzer counts human seats, matches, unfinished matches, attempts and singles outcomes; tag/royale cannot be reduced to an incorrect individual win calculation. It deduplicates sample identities, refuses conflicts and cross-split proxy seeds, and suppresses cohort cells with fewer than 20 matches. This is a small-cell disclosure precaution, not proof of 20 distinct people, anonymization, unbiased coverage or independent consent. Upstream collection must verify consent, withdrawal and deletion procedures; assign splits by independent participant/cohort before dropping identities; cap contribution frequency; validate session/match authenticity and duplicates; and compare coverage and nonresponse before interpreting results. These producer and live-ingestion capabilities remain to be implemented and independently verified. Existing unverified client aggregates remain separate and cannot tune the policy directly.

Player development cohorts with high unfinished rates prioritize reproduction and evaluation coverage; an unfinished match is not proof of a freeze. Proxy proposals require reciprocal fixtures with identical seed, venue, proxy fighter and CPU fighter, at least 20 decisive outcomes in each seat for one difficulty tier, same-direction parity outside the .45–.55 band, and a valid decision-only table within the existing drift constraints. Unpaired fixtures remain descriptive and cannot tune a table. Holdout records do not tune. Neither a proposal nor a baseline comparison constitutes training or model acceptance. Stronger statistics, matched roster/venue/skill/network/device/accessibility coverage, independent player splits, replay verification and separate candidate evaluation must precede promotion.

## Operating the local scheduler

Use an authorized checkout of the exact dataset revision, Node >=22.19 (tested on 24.11.1), Git, and installed dependencies. Keep the private dataset, SQLite DB, and output directory outside that checkout. Examples:

~~~sh
npm run test:refinement
npm run test:platform-audit
npm run refine:cycle -- --input /private/dataset.json --output /private/analysis.json --slot 2026-12-26T18:00:00Z
npm run refine:ledger -- --db /private/jobs.sqlite --action register --receipt /private/analysis.json
npm run refine:ledger -- --db /private/jobs.sqlite --action status --cycle "$CYCLE_ID"
npm run refine:run -- --root "$FRWF_CHECKOUT" --db /private/jobs.sqlite --cycle "$CYCLE_ID" --output /private/evidence
~~~

Use the exact cycle ID returned at registration. Each run claims only a supported ready job. Analysis is idempotently registered using revision, dataset SHA-256 and UTC slot. Baseline balance and reciprocal evaluation depend on analysis; they run with at most one native job (two total slots across cycles), a 30-minute lease, bounded timeout, exponential retry delay plus deterministic offset, and three attempts before dead-letter. The runner takes the existing checkout lock, validates revision and cleanliness before/after execution, preserves stdout/stderr hashes, and uses an allowlist of the existing balance-harness and reciprocal-evaluation commands. It does not execute a generated candidate, verify a historical artifact as a new result, or automatically promote anything. A manual candidate-holdout evidence record and review follow both completed baselines. Manual attestation only records a receipt hash, not its truth or approval. A separate authorized reviewer must verify matched candidate/holdout, actual results, deterministic replay and release readiness.

~~~mermaid
flowchart LR
  A[Consent-attested private export] --> B[Six-hour analysis and pinned dataset]
  B --> C[Balance baseline]
  B --> D[Reciprocal baseline]
  C --> E[Independent candidate / holdout]
  D --> E
  E --> F[Review and versioned policy decision]
  F --> G[Qualified canary / rollback plan]
~~~

Schedule engineering defaults are deliberate: one native checkout workload at a time, bounded parallel independent I/O, no contention with real-time game authority, no retry of failed evidence as success. In a future provider orchestration adapter, hash the long local cycle identity to a short workflow instance ID and retain the original digest in the private job ledger. Split large evaluation workloads into bounded fixture batches, checkpoint each stage and make every mutation idempotent. Cloudflare [Queues delivery guarantees](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) and [Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) are at-least-once; design for duplicate delivery. [Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/) supports durable retryable steps; use explicit retries, timeouts and [dead-letter queues](https://developers.cloudflare.com/queues/configuration/dead-letter-queues/) rather than running unbounded simulations inside a cron or request. Match existing six-hour Fight Lab cadence until load measurements justify a change; stagger media warming and analysis, allocate native evaluation off the authority path, and record queue age, completion rate, CPU, memory, retries, lease expiry, artifact bytes and cost.

## Cloudflare and cinematic streaming architecture

| Surface | Current boundary | Next qualified implementation |
| --- | --- | --- |
| Workers / Durable Objects | Static-assets-first production; fixed 60 Hz deterministic room ownership | Separate booking, telemetry and optional inference workloads; profile CPU/wall time, WebSocket leases, hibernation and 10/30-minute combat/rematch soaks. |
| SQLite / D1 | Five existing SQLite-backed DO classes, no D1 binding in committed production config | Existing query indexes on integration branch; use D1 for independent training metadata/read models if justified. [D1 Sessions/read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) for appropriate sequentially consistent reads; never move per-tick authority to remote DB. |
| R2 / media | Opt-in overlay, content-addressed media, static fallback | Versioned media manifests, range/HEAD/ETag, bounded streaming, measured cache behavior, lifecycle and prior-generation retention. Validate bytes and rollback before a real switch. |
| Images / textures | Existing AVIF/WebP and original art | Compare high-quality derivatives and GPU upload/decode, preserve original bytes, dimensions and cinematic quality; never apply transformations to a digest-pinned path without a new manifest. |
| Edge / PWA caches | Existing no-store APIs and revalidated documents, fingerprinted assets | Build-generated exact-path cache rules and strict executable integrity on integration; audit nested rules, verify actual headers, cold and warm launches, two real builds/rollback. [Static asset header contract](https://developers.cloudflare.com/workers/static-assets/headers/) and [Cache API limits](https://developers.cloudflare.com/workers/reference/how-the-cache-works/) constrain policy. |
| AI / training | Optional Workers AI coaching/personas outside hot loop; local deterministic CPU | Consent-aware ingestion, isolated provenance, offline model/evaluation runner, versioned policy registry, real shadow/canary metrics. [AI Gateway](https://developers.cloudflare.com/ai-gateway/) supplies inference control and observability, not training. Evaluate [LoRA inference](https://developers.cloudflare.com/workers-ai/features/fine-tunes/loras/) as an experimental adapter, never a hot-loop dependency. |
| Scheduling | Existing Fight Lab cron / DO alarms; local refinement ledger | Provider job DAG, lease recovery, backpressure and resource budgets; reserve render/GPU/streaming capacity; verify quotas and cost before activating infrastructure. |

Use [platform audit](../tools/cloudflare-platform-audit.mjs) and [headroom runbook](CLOUDFLARE-HEADROOM.md) before any account-setting change. Actual Cloudflare credentials and provider visibility were unavailable for the recovered pass. No dashboard, billing, namespace, bucket, D1, AI Gateway, Workflows, Images or Stream setting is claimed changed.

## Executed evidence and merge boundary

- Recovery: the interrupted Deep Research run did not produce a completed report. Reconstructed the implementation and current recommendations from repository source, preserved local work, and official platform documentation.
- Native Node 24.11.1: recovered refinement fixtures 9/9, platform/infrastructure fixtures 39/39 on the integrated source; SQLite and subprocess execution are real, game evaluation commands in the scheduler's fixture are substitutes. Actual all-player exports, balance and reciprocal commands on the complete repository, candidate evaluation, real render/phone and production metrics have not run here.
- Source checkpoint [f3af45ea](https://github.com/mbarbine/plathorm-FRWF-2/commit/f3af45ea85adc3d870df7cc785f282d3b679795b) preserves the broader runtime/headroom candidate, including streaming build inventory, verified immutable cache rules, SQL indexes, bounded R2 cache fills and proxy attribution. PWA integrity candidate [e47cfc35](https://github.com/mbarbine/plathorm-FRWF-2/commit/e47cfc3552f7ebd718b082e03d8283aef9f4fa07) has a fresh exact serial 204/205 result (one prior-pack preparation failure) and a diagnostic-only 205/205 repeat. Preserve the failure; neither repeat closes startup or physical-device gates.
- Independently tested offline analysis, scheduler, audit and documentation may enter main without promoting that runtime. The integrated branch retains all work and must receive qualified runtime changes when the real gates pass.
- Next: obtain a complete authorized runner, execute the remaining native and production-build checks, actually generate a consent-attested dataset and run scheduled proxy/holdout trials, wire a private production ingestion and orchestration adapter, profile actual deployment, and promote verified batches. Preserve existing saved rules, input behavior, full visual quality and F00–F10 user-testing boundary.

## Reciprocal evidence and repeatable development scheduling

The expanded refinement suite passes 10/10 on Node 24.11.1. Native balance jobs derive their development seed base from the six-hour UTC slot, reserving a 20,000-seed block; retries and matched revision comparisons reuse that slot. The fixed reciprocal regression command is intentionally unchanged and is not an independent holdout. The modulo seed space eventually wraps; the private evaluation registry must enforce disjoint holdouts and provenance. These checks use real Node and SQLite with controlled inputs and temporary Git fixtures, not actual native match cohorts, a live player dataset, hosted scheduling, or model acceptance.


## Full-roster reciprocal dataset generation

The offline exporter in [tools/refinement-proxy-export.mjs](../tools/refinement-proxy-export.mjs) produces revision-pinned, hash-sealed plans and independently resumable shards. With the current 23 roster IDs, five venues, three difficulty tiers, two proxy styles, two disjoint seed partitions and both seats, one complete plan contains 1,380 mirrored pairs (2,760 planned native bouts). The runner rejects silent fixture substitution, incomplete/nonfinite matches and stalled ticks. Keep each shard to at most eight pairs; the complete current plan can be distributed as 173 shards. A shard's checksum, exact plan identity, coverage and row identity are checked at assembly; failed, overlapping, missing and mismatched shards cannot enter a complete dataset. Shard checksums alone are not authenticated execution provenance.

From an exact clean authorized checkout with supported Node and a private output directory outside the repository:

~~~sh
npm run test:refinement
npm run refine:proxy -- --action plan --slot 2026-12-26T18:00:00Z --output /private/plan.json
npm run refine:proxy -- --action run --plan /private/plan.json --start 0 --count 8 --output /private/shard-000.json
# Run remaining disjoint ranges on approved exact-revision runners; retain failed attempts.
# Repeat --shard for each successfully verified shard, in any order:
npm run refine:proxy -- --action assemble --plan /private/plan.json --shard /private/shard-000.json --shard /private/shard-008.json --output /private/proxy-dataset.json
# The example assembly is intentionally incomplete until all plan ranges are supplied.
npm run refine:cycle -- --input /private/proxy-dataset.json --output /private/analysis.json --slot 2026-12-26T18:00:00Z
~~~

The exporter suite plus existing refinement suite passed 15/15 on Node 24.11.1, against both the main and integrated dependency sets. The full-plan assembly test uses controlled records; the adapter and CLI tests use a fixture authority and the actual telemetry collector. Neither the 2,760 real bouts, a live player dataset, candidate holdout evaluation, hosted scheduling nor training/promotion has been executed by these tests. The old balance harness still needs its invalid venue alias corrected and requalified; the new exporter validates the actual catalog on the pinned checkout. Preserve holdout independence across cycles, compare exact native candidate outcomes, and use only consenting player-derived observations for the separate cohort analysis.


## Resumable reciprocal shard dispatch

The transactional SQLite dispatcher in [tools/refinement-proxy-dispatch.mjs](../tools/refinement-proxy-dispatch.mjs) replaces the manual 173-command orchestration burden. Create private directories outside the checkout; use a local, trusted SQLite filesystem and a shared ledger for cooperating processes. Default global capacity is one; deliberately configure up to eight only when independent clean checkouts and measured CPU/memory/storage permit it. Each checkout still uses the existing exporter lock.

~~~sh
npm run test:refinement
npm run refine:dispatch -- --action register --db /private/proxy.sqlite --plan /private/plan.json --capacity 1
npm run refine:dispatch -- --action status --db /private/proxy.sqlite --id "$PLAN_ID"
npm run refine:dispatch -- --action run --db /private/proxy.sqlite --id "$PLAN_ID" --root "$FRWF_CHECKOUT" --output /private/evidence --max-jobs 32
npm run refine:dispatch -- --action assemble --db /private/proxy.sqlite --id "$PLAN_ID" --output /private/proxy-dataset.json
~~~

Registration returns the exact plan hash. Claims enforce a shared capacity and 30-minute leases, expire abandoned work, back off on failure and dead-letter after three attempts. Stale tokens cannot settle. Each run processes at most 32 jobs; it stops on idle or failure. The ledger retains attempt history and validates exact shard identity and bytes before recording and assembling success. Do not place SQLite on unsupported network storage; a future distributed provider adapter needs a transactional coordinator and immutable remote artifacts. No scheduler service or actual worker allocation is implied.

The expanded suite passed 19/19 on Node 24.11.1 against both exact main and integrated source dependency sets. Tests exercise real SQLite, subprocesses and temporary clean Git checkouts with a fixture simulation. The 2,760 native bouts, physical/browser qualification, production player collection, live training, and model promotion remain unverified.


## Replay evidence integration

See [Replay integrity, retention and refinement](REPLAY-RETENTION-AND-TRAINING.md). New replay foundations have a fixed 12-hour lifetime and separate reconstruction from producer-authenticated admission. No direct unverified replay-to-training path, collection service or runtime promotion is implied.


## Replay-derived learning admission and 12-hour boundary

The operational refinement CLI now admits player observations only as short-lived Ed25519-signed envelopes from an independently trusted producer. The signature binds the revision, tape digest, original expiry, rules/table, development/holdout split, all-human-seat consent receipt digest, and bounded counters. Unsigned and expired player observations are excluded; malformed and invalid signatures fail closed. Online and group-mode cohorts account for every attested human seat without inventing individual group-match winners.

~~~sh
npm run test:refinement
npm run refine:cycle -- --input /private/dataset.json --output /private/analysis.json --slot 2026-12-26T18:00:00Z --replay-public-key /private/producer-public.pem
~~~

The producer must independently verify match provenance, reconstruction, consent for every human seat, withdrawal, and independent participant splitting before invoking the signing helper. A signature is not proof that these producer checks occurred. Private keys never belong in client code, Git, or a player-controlled export. The operational report contains bounded aggregates, not raw commands, participant identifiers, signatures, or consent receipts. This admission layer rejects expired input; it does not delete caller-owned files or replace the required actual 12-hour cleanup of managed replay/highlight/training-source storage. The trusted producer adapter and managed expiry execution remain to be integrated. No live player collection, actual model training or promotion is established.

### Executed evidence

Main and integrated dependency sets: 26/26 each on Node 24.11.1, including real Ed25519, CLI, SQLite, and temporary Git regressions. The earlier failed assertion matched explanatory prose containing the word "signature"; corrected assertion checks the actual signature field and value. Scope: offline tooling, controlled fixtures and source identity; native authority in exporter/runner fixtures is substituted. The real 2,760 bouts, live replay reconstruction/retention, provider ingestion, and F00–F10 qualification remain unverified. Reconciled against replay foundations at 88e36f7dcadae7c60a13ee89ca625e6e67f8769f; no runtime or provider change. Do not commit private observations or credentials as evidence.


## Trusted local replay producer and managed evidence expiry

The new [producer adapter](../tools/refinement-replay-producer.mjs) requires a distinct Ed25519 consent authority, an exact tape digest/revision/original creation and expiry, an authenticated local single-human-seat provenance assertion, independent split assignment and a trusted live consent-status callback. It detaches the tape and receipt before awaiting consent checks, reconstructs from the existing command tape, checks current consent again before signing, and emits only the admission layer's minimized signed envelope. Missing, unavailable, revoked, substituted or expired evidence fails closed. The consent authority and its live callback must be independently implemented, authenticated and operated in a trusted environment; neither a player-controlled signing key nor a client boolean establishes actual consent or match provenance. The current local recorder can reconstruct slot zero only; online/multi-human recording and independent split enforcement at the upstream participant registry are not implemented by this adapter.

The dedicated private SQLite evidence-store adapter uses actual transactional deletion at the original deadline, secure_delete, a persisted monotonic clock, and bounded withdrawal tombstones that block re-admission until the original expiry. Duplicate envelopes are idempotent; conflicting ones fail closed. No raw tape, consent receipt or highlight is persisted by this store. The trusted service must call purge at deadlines even with no requests, deliver authenticated withdrawal events before any use/export, keep the database outside the repository, and enforce deletion of original tapes, highlights, exported datasets, backups and downstream copies. SQLite deletion is not a guarantee of storage-device erasure. No hosted cleanup service, consent collection, native replay, actual player training, or policy promotion is claimed. Never expose signing keys or these trusted adapters to the client.

Run `npm run test:refinement` on a complete authorized checkout. Exact partial-checkout evidence is recorded in [producer evidence](evidence/ai-replay-producer-2026-12-26.md).

## Local idle retention scheduler

The trusted local evidence-store `maintain(now)` operation purges expired evidence and withdrawal tombstones transactionally, and returns only a deletion count and the next original deadline. `createReplayRetentionScheduler` in [the scheduler module](../tools/refinement-retention-scheduler.mjs) schedules the earliest deadline with a maximum 60-second polling interval, rechecks after mutations, rejects stale callbacks, and fails closed on database, clock or timer errors. Start it before access, call `wake()` immediately after every admitted row or withdrawal, call `requireReady()` immediately before any use, and stop on shutdown. Producer time is now monotonic throughout consent checks, reconstruction and final verification, not merely within each individual await. This adapter deliberately does not start a hosted service, upload data, select a provider, or authorize training. A suspended, crashed, or offline process cannot promise physical deletion at a deadline: a production supervisor, upstream source/highlight deletion and independently verified withdrawal delivery are still required. See [component evidence](evidence/ai-retention-scheduler-2026-12-26.md).

## Synthetic remote evaluation budget gate

The new [provider budget ledger](../tools/refinement-provider-budget.mjs) is an offline prerequisite for dispatch, not a remote provider integration. Use one private transactional SQLite ledger per authorized budget scope across all plans and approved providers. Configure an explicit immutable USD micro-unit ceiling, provider allowlist, and at most eight simultaneous reservations; the current shard dimensions are bounded to the 1,380-pair plan, eight pairs per shard, and three attempts. The trusted dispatcher must verify the actual plan and current lease, reserve worst-case cost before any remote call, and use the returned stable key as a provider idempotency key only when `dispatch` is true. A repeated reservation never authorizes another submission. A missing, timed-out, or ambiguous response keeps its cost and concurrency slot reserved; do not retry or release it until a trusted independent reconciliation establishes the terminal result. Record only receipt digests and actual terminal charges, preserve overruns and halt new admissions on an overrun. An unused reserve is released only on verified settlement. Use a provider-enforced hard charge cap, independently validate prices, submission status, receipt authenticity and native shard identity, and never use this synthetic ledger to authorize player-data export, automatic promotion, or a paid resource without separate scoped authorization. The module makes zero external calls and is not yet wired into a hosted dispatcher. See [component evidence](evidence/ai-provider-budget-2026-12-26.md).

## Signed synthetic provider dispatch and receipt reconciliation

The offline [dispatch adapter](../tools/refinement-provider-dispatch.mjs) prepares a signed synthetic-only command after an authoritative current-claim callback and budget reservation; it revalidates the lease after reservation and returns no duplicate dispatch authorization. It binds the exact plan, source revision, shard range, lease token/deadline, provider and worst-case cost. Paid commands are disabled by default on both coordinator and provider verification paths. Distinct Ed25519 coordinator and provider keys authenticate commands and receipts. Provider receipts bind the digest of the entire signed command, and terminal billing can be reconciled after lease expiry without restarting a job. Invalid signatures, substituted commands and conflicting terminal receipts are rejected. Actual authenticated charges are settled even when the separate artifact verifier fails; overruns halt further admission. Provider-reported success or a positive artifact-verifier callback is not native qualification or promotion authorization.

Integration requirements: supply a trusted current-claim verifier backed by the exact transactional dispatcher and a trusted artifact verifier that independently authenticates native execution and exact shard bytes. Keep keys private, persist the signed command before transport, require provider-side durable idempotency, a trustworthy clock and hard charge cap, and never issue a not-submitted receipt unless the provider has irrevocably excluded execution of that command. An uncertain or interrupted reservation remains locked until independently reconciled; a reservation created before a command was signed requires trusted operator recovery, not automatic retry. This component supplies no network transport, hosted provider, live spend or actual native run. No player-data export. See [evidence](evidence/ai-provider-dispatch-2026-12-26.md).

## Durable zero-cost provider execution admission

The [provider execution ledger](../tools/refinement-provider-execution.mjs) authenticates synthetic commands against the configured coordinator key, persists one immutable policy and signed command digest, and transactionally grants at most one execution permit per command. Concurrent duplicate deliveries and process restarts return the existing signed receipt without issuing another permit. The policy permits only zero-cost commands and bounds simultaneous reservations; an unexpected actual charge is recorded and stops further admission. An expired command cannot start new work, and the persisted admission clock rejects rollback. Authenticated lookup and irrevocable pre-admission exclusion remain available after expiry; exclusion cannot erase an admitted or terminal execution. A terminal receipt requires the original internal permit, binds the exact command, and is idempotent for identical outcomes. An admitted-but-uncertain launch remains reserved; never retry it automatically. Only a trusted executor with independently enforced zero-cost limits may use a permit; recheck the execution deadline before launch, retain the permit privately, and recover actual results from its trusted execution journal. This is not a hosted execution service, native execution evidence, provider billing guarantee, or player-data interface. No automatic promotion. Do not delete or restore the deduplication ledger while any corresponding command can be delivered. For multiple replicas, all admission must use one transactional authority; separate local databases cannot deduplicate each other. See [component evidence](evidence/ai-provider-execution-2026-12-26.md).

## Pinned local synthetic execution runner

The [local provider runner](../tools/refinement-provider-runner.mjs) bridges an authenticated command and durable execution permit to the fixed, existing native proxy exporter. On a complete authorized checkout using the repository-supported Node version, require an exact clean revision, the exact canonical synthetic plan, a private external output directory, and a current zero-cost command. It launches only the allowlisted exporter with bounded time and log buffers and a minimal environment without ambient deployment credentials. The runner retains a private exclusive-create admission journal (including its internal permit), checks source identity again, verifies actual output bytes with the existing shard verifier, and records the artifact digest before signed terminal settlement. Duplicate delivery returns the original receipt; ambiguous launch, termination, or journal failure retains the unresolved permit and must be reconciled by a trusted operator, not retried. The receipt is not independent native provenance; the coordinator still must independently verify artifact bytes and the actual authorized execution environment. This offline adapter is not a hosted queue or actual training run. See [component evidence](evidence/ai-provider-runner-2026-12-27.md).

## Explicit local execution recovery

For an admitted zero-cost shard whose subprocess has completed but whose terminal settlement or receipt publication was interrupted, call `recoverSyntheticProviderShard` with the same exact checkout, signed command, canonical plan, trusted ledger and private output directory. It never starts another process or issues a permit. Schema-2 completion records bind the command digest, exit status, original execution/verification timing, stdout/stderr hashes and verified artifact digest; the original admission receipt and permit are checked against durable ledger state. Recovery verifies current clean source identity, canonical plan, private regular files, result and log integrity, and artifact identity before idempotent terminal settlement. The original lease remains the deadline for successful artifact verification, including time spent validating the result; a completed in-lease result can be reconciled after expiry. Recovery publishes only the exact terminal receipt, never overwriting conflicting evidence. New journal files are synchronized and directory entries are synchronized on supported non-Windows systems; this does not guarantee storage-device durability. Never treat a local journal as independent native provenance, run recovery on untrusted or shared-writable files, or manufacture a completion record for an ambiguous timeout. Older schema-1 journals and incomplete/corrupt/ambiguous attempts remain manual reconciliation cases. No hosted execution or automatic promotion. See [component evidence](evidence/ai-runner-recovery-2026-12-27.md).

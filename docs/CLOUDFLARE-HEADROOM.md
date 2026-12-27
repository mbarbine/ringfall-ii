# FRWF2 Cloudflare modernization and headroom

## Operational recovery reactivated — December 27, 2026

The owner has explicitly reprioritized build failures, build recovery and stability. The earlier deferral below is retained as historical context, not the current execution order. R01–R06 in the [master execution plan](FRWF2-MASTER-EXECUTION-PLAN.md#0-active-incident-build-recovery-and-verified-stability--december-27) are P0. Reconcile exact main and failed provider checks, recover authenticated logs and current namespace ownership before any operational mutation, restore an authorized exact runner, reproduce and repair the actual failing stage, and verify deployment identity and unchanged-quality native stability separately. No destructive namespace cleanup, preview/production state sharing, paid provisioning or test bypass is authorized by this note. Preserve the last confirmed successful source/build and rollback candidate. Provider failures remain open until evidenced closure.

## Historical deferred operational recovery — December 27, 2026

Owner direction: park the infrastructure recovery identified by the consolidated log audit for future work. Continue other approved development, especially player-visible gameplay, controls, animation/contact, replay/highlights and AI evaluation. Do not make repeated provider-log retrieval, quota cleanup or disabled CI recovery the active development priority while this item is deferred.

| Future work | Evidence / acceptance |
| --- | --- |
| Preview Durable Object namespace capacity | December 24 archived build log `cloudflare/pr129-branch-build-7699e300.log` in private `FRWF2-Infrastructure-Realism-4df79442.zip` recorded error 10067, 500/500 namespaces and 485 preview-owned. Re-inventory current counts and ownership through authorized read-only access; verify whether current failures share this cause. |
| Safe preview retirement and lifecycle controls | Identify abandoned previews, dependencies, retained evidence and rollback requirements; obtain authorization for destructive cleanup. Prefer bounded preview provisioning and reuse. |
| Provider log and deployment visibility | Retrieve exact failed build logs, live Worker version, serving assets and relevant telemetry; distinguish observed failures from hypotheses. |
| Controlled GitHub acceptance CI | Both Game acceptance and Live federation were manually disabled December 22 Eastern. Review resource allowances, runner availability and safe triggers before restoration. No new paid resources or settings changes implied. |
| Runner and custom-domain verification | Recover authorized exact checkout, supported Node environment and non-destructive custom-domain qualification when available. Preserve original quality, security and rollback. |

Retained audit index: private `FRWF2-Log-Audit-Index-2026-12-27.json`. The historical quota observation is not proof of current namespace exhaustion. Deferred operational work remains an open qualification dependency, not a passed gate. Do not waive F00–F10, browser/device, physical/human, privacy or production acceptance; continue independent qualified engineering and record actual limitations. Resume this operational recovery when the owner reprioritizes it or it is needed for an explicitly requested release qualification.

## Edge workstream: reversible R2 cache V2 candidate

See [R2 cache controls and receipts](UNLEASHED-R2-MEDIA.md#opt-in-v2-cache-delivery-candidate--december-26-2026) and [measured component evidence](evidence/edge-media-cache-v2-2026-12-26.md). This separate branch has no authority or ordinary Worker configuration changes. Under synthetic pressure, two concurrent whole-object cache fills instead of twelve reduced admitted bytes from 49152 to 8192; this does not establish an actual isolate RSS reduction or fewer cold R2 reads. Warm cache reuse can avoid range/HEAD/conditional origin operations, subject to provider qualification. Keep the 0.5.1 stabilization gates independent.

## Consolidation and full-scope continuation

December 26 owner authorization opens full-scope development, including experimental infrastructure and streaming. The read-only platform auditor and offline [AI refinement scheduler](AI-REFINEMENT-AND-SCHEDULING.md) are independently tested tooling. The broader headroom runtime changes described below are preserved on the integrated branch pending their required tests and real deployment. In main, run `npm run test:platform-audit` and `npm run test:refinement`; the combined `test:infra` script belongs to the integrated candidate until qualified. The latest scoped reruns were 39/39 infrastructure and 9/9 refinement; an exact PWA serial rerun retained one failure (204/205) and a diagnostic-only 205/205 repeat. No account settings, billing, actual image bytes or live model were changed. All dated historical benchmark claims below retain their original scope.

## Current scope

Version 0.5.3, rules 39. This workstream is owner-authorized infrastructure modernization and offline AI experimentation. The approved gameplay stabilization and release gates remain independent. Do not substitute component checks for native gameplay, browser, physical-device or production qualification.

## Executed engineering work

Integrated checkpoint 294ea93cc093104a90df513dbe11c872e967abca includes four independent implementation tracks: stream the PWA build inventory, extend immutable caching only to byte-verified public media, add SQLite indexes for existing request predicates, bound optional R2 whole-response cache writes, and prevent mixed proxy-tier evidence from authorizing a difficulty-table proposal. The four parallel scoped test jobs passed 33/33 on Node 24.11.1; the additional platform scanner's six fixtures bring the combined suite to 39/39. Ladder/registry constructor wiring was source-reviewed; real Durable Object integration is still required.

The matched 246-file synthetic inventory benchmarks retained identical manifest SHA-256 values. At 130 MiB median peak RSS fell from 169828 to 86384 KiB (49.1%); at 512 MiB from 561232 to 105076 KiB (81.3%). These are build-tool measurements, not actual browser memory or FPS. The R2 change caps whole-object Cache API population at 8 MiB; range and large responses remain streamed. Measure the R2 origin-read tradeoff before choosing a production cap.

## Read-only Cloudflare inventory

Run these on an authorized checkout with least-privilege read credentials, supplied through the runner's secret store or shell environment (never committed, logged or pasted into chat):

~~~sh
npm run test:platform-audit
# On the integrated runtime candidate only: npm run test:infra
npm run audit:cloudflare
npm run audit:cloudflare:platform -- --output test-results/frwf2-platform.json
~~~

The platform audit requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Set FRWF_CF_ZONE_ID to the verified ja1.io or frwf2.ja1.io zone. Supply FRWF_R2_BUCKET, FRWF_D1_DATABASE_ID, FRWF_AI_GATEWAY_ID, FRWF_WORKFLOW_NAME and FRWF_QUEUE_ID only for known FRWF2 resources. Named resources are restricted to FRWF2 naming or validated identity. Set FRWF_CF_ACCOUNT_MEDIA_SUMMARY=1 only if account-wide Images variant counts and Stream storage totals are intentionally requested; those totals are not FRWF2-specific.

The inventory covers 20 zone settings, 13 ruleset phases, smart tiered cache and Cache Reserve, plus up to 12 unique nested execute references across two levels. It also inspects selected R2 metadata (storage class, lifecycle, lock, CORS, managed domain and local uploads), D1 metadata/read-replication mode, AI Gateway caching/rate/retry/logging/authentication/spend-policy metadata, an explicitly named Workflow and Queue, and optional account media summaries. The existing audit handles Worker metadata. It does not enumerate unrelated named resources, export raw rule expressions or provider error messages, query database rows, or modify provider state. A hostname mention is not an evaluation of rule applicability; nested failures and omitted references remain visible. Timeouts, authorization errors, unavailable fields, and missing targets are not success. The live attempt in the current execution environment returned not-run because credentials were absent.

## Delivery and AI architecture: decisions to qualify

- Worker: preserve fixed-step authoritative combat and asset-first delivery. Measure CPU/wall time, subrequests, memory, room concurrency, and reconnect. Isolate telemetry, show scheduling and optional inference from the combat path.
- Database: retain SQLite-backed Durable Objects as authority. Use D1 only for independently justified read models and training metadata; compare query plans, read/write amplification and migration cold starts before promotion.
- R2: existing opt-in overlay only; retain content-addressed keys and static fallback until real ranged reads, cache hits, missing/corrupt object recovery and rollback pass. Never route mutable APIs through media caching.
- Image/texture: preserve original sources and current visual quality; evaluate lossless or perceptually matched derivatives at original render settings. Verify format negotiation, decoded pixels, texture memory and generation digests before replacement. No asset recompression performed in this batch.
- Edge/application cache: immutable only for proven fingerprints; revalidate documents, service workers and generation manifests. Preserve explicit offline generation identity. Examine rule order, compression, image transforms, cache keys and bypasses before changes; prevent global rules from mutating API responses or invalidating PWA digests.
- AI: separate unverified submitted telemetry from reproducible evaluation cohorts. Keep offline training and model registry separate from real-time authority. Next implement versioned dataset/model provenance and disjoint development/holdout fixtures; compare reciprocal seats, legality, diversity, fairness, decision latency and deterministic replay. AI Gateway may support inference monitoring, cache/rate/retry controls and spend limits, not model training by itself. Queues/Workflows can coordinate offline evaluation with bounded retries and idempotent checkpoints; no new resources or experimental live model promotion is established.
- Observability/security: compare effective hostname-scoped rules with actual request receipts; preserve WAF, rate limits, privacy, access and no-store boundaries. Enable tracing or additional products only after measuring overhead and verifying plan/usage implications. Do not infer configuration or savings from source.

## Acceptance

Current scoped tests use real Node/SQLite and controlled provider/media fixtures; they are not a full build or actual Cloudflare, browser, GPU, physical-device or native match qualification. Before live rollout, verify the exact candidate and build, observe current active settings, preserve previous configuration for rollback, deploy through the existing approved path, confirm served bytes and headers, measure cold/warm startup and unchanged-quality sustained combat, and retain every failure. Keep ordinary 0.5.1 stabilization gates intact. No new billing, provisioning, account-wide settings mutation or policy promotion occurred.


## Follow-through: bounded concurrent stream admission

The complete V2 candidate remains opt-in (FRWF_MEDIA_CACHE_V2=1); no live setting has been activated. Independently re-executed the two complete media test files on Node 24.11.1: baseline 4/14, final candidate 14/14, with no candidate failures, skips or cancellations. The additional tests verify that rejection of waitUntil registration cannot cause an unwanted cache write, consume fill capacity indefinitely or replace a valid origin response, and that media larger than 8 MiB bypasses cache lookup/cloning and preserves full and ranged bytes.

A new reproducible benchmark, tools/benchmark-media-cache.mjs, compares off/on using twelve concurrent 8 MiB responses with deliberately delayed cache consumption. All 100,663,296 delivered client bytes are SHA-256 verified in each run. The baseline admits 12 fills (96 MiB); V2 admits 2 fills (16 MiB), an 83.3% reduction in admitted cache-fill payload bytes. Both have 12 origin GETs. The fresh Node process observed peak RSS 143,216,640 bytes off and 100,225,024 bytes on; sampled RSS includes the entire Node process, is workload-specific and is not the Cloudflare isolate's memory metric. Do not extrapolate actual cost, cache hit rate or production latency. Earlier repeated runs and raw failure logs are retained in the evidence archive.

Execute from an authorized candidate checkout:
```sh
node --test --test-concurrency=1 tests/media-cache-budget.test.js tests/media-cache-v2.test.js
node tools/benchmark-media-cache.mjs off
node tools/benchmark-media-cache.mjs on
```

Cloudflare's documented memory limit is 128 MB per isolate (https://developers.cloudflare.com/workers/platform/limits/), not per request. Verify actual Worker memory/CPU, request cancellation, cache ranges and validators, R2 metadata/checksums, edge-cache reads, streaming and rollback before activating V2. Do not reduce asset quality or retain private replay data in the public media cache.

### Generated static headers and deployment verification

The release inventory independently reconstructs the deterministic generated cache policy from the authored `public/_headers` and SHA-256/size receipts for actual built files. It accepts only the expected generated configuration (or unchanged authored bytes when no new rules are required); it rejects missing, altered, arbitrary and symlinked header configurations. Public media and other files must still match their original bytes. This resolves a reproduced build-verification incompatibility with content-pinned media; it does not weaken asset verification or qualify production. See [regression evidence](evidence/generated-headers-release-verification-2026-12-27.md).


## Exact-host routing and nested-rule audit coverage — December 27

The read-only platform inventory now requests only the verified FRWF2 hostname and zone for DNS and Worker custom-domain records. DNS record types, proxy state and TTL summaries are retained; no record content, origin address, provider identifier or token is emitted. Custom-domain metadata distinguishes the expected Worker from a wrong or disabled binding. Incomplete or absent pagination metadata is partial, never proof of absence. Nested-rule coverage now distinguishes attempted, decoded, partial and unobserved reads, malformed execute references and incomplete source phases; it cannot claim complete coverage after denied reads.

Official API contracts checked: https://developers.cloudflare.com/api/dns/records/methods/list/ and https://developers.cloudflare.com/api/workers/domains/methods/list/. One-page reads remain deliberately bounded and require a verified zone/account. Certificate-ID metadata does not establish live TLS or deployed routing.

Node 24.11.1: original suite 6/6, expanded matched baseline 6/11, corrected 11/11 and independent repeat 11/11. Exact auditor/test blobs bc58d72f5250d6f276c4889049027883a49ef694 and cfd76aed3cdf56b4463bbd7bfffe2848ce01ec57. Matched baseline log SHA-256 6ba3715e4cc5a0537977da1bbd654528f1ab7efc37d8f467cff9e364421cd722; corrected c50e0b8de6b5e5b01c04eb4017beb5960c8786d7a353c8a9077186272d4f9fb6; repeat 54cd836e2ce9815ff440dcf30c89e449c32fc84df49cc06d79729953fc6ef3fb. These are controlled API-response fixtures, not a live account audit. No production configuration, runtime, billing, DNS or certificate changes. Authenticated provider inventory, effective ordered-rule matching and actual serving/transport evidence remain required.

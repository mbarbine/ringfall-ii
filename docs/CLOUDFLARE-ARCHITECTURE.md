# Cloudflare infrastructure, deployment and media

## December 26 full-scope infrastructure continuation

The [nested platform audit and headroom runbook](CLOUDFLARE-HEADROOM.md) covers Worker metadata, verified zone settings/rules, named R2/D1/AI Gateway/Workflow/Queue resources and optional account media summaries. [AI refinement and scheduling](AI-REFINEMENT-AND-SCHEDULING.md) documents the local scheduler and future provider adapters. Production remains the standard Worker, five SQLite DO classes and static assets until actual qualified deployment evidence establishes a change. Audit tooling does not provision or mutate resources. Do not equate checked-in configuration with active Cloudflare settings.

## December 24 audit and reliability batch

[The consolidated audit](evidence/infrastructure-realism-2026-12-24.md) records the baseline at `b1f125d7`, actual repository/build observations, implemented telemetry and persistence corrections, optional-AI waiting limits, and the ordered continuation work. The read-only `npm run audit:cloudflare` command observes only this application's metadata with scoped token credentials, redacts values, and records missing access as not run. See the [tool catalog](../tools/README.md) for scope and limitations. It does not inspect usage/billing or Worker Builds settings, change configuration, verify served assets or replace release approval.

The runtime batch uses the existing five Durable Object classes and AI binding. The initial audit observed baseline `b1f125d7`; the later owner merge of PR #129 deployed `7ffd66a5` as Worker `019734d6-8144-4602-8951-576b81c79e7e` at 100% traffic. The hosted `--fast` command and Node 26.15.1 remain in use. Later Settings confirms 10% invocation logging with persistence, Traces/Issues off. The committed configuration removes complete query strings and keeps local/preview logging and automatic source-map upload disabled. No new worker, class migration, bucket, queue or cron change was introduced.

The failed PR preview exposed account namespace exhaustion: 500 occupied, 485 preview-owned. Three merged FRWF2 previews were individually matched to 15 namespaces; all had branch-deletion-based auto-cleanup on but retained tracking branches. A single application in the Worker list does not imply a single environment or complete resource cleanup. The audit records the exact pending cleanup proposal, challenged custom-domain verification and remaining engineering boundaries.

## Proposed multiplayer and edge design

![Proposed multiplayer and Cloudflare architecture](architecture/png/13-cloudflare-multiplayer.png)

[Future multiplayer and infrastructure recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [FRWF Live diagram](architecture/png/12-frwf-live.png) · [Architecture atlas](architecture/README.md). No new infrastructure is provisioned by this proposal.

Configured topology reviewed Dec 21, 2026. [wrangler.jsonc](../wrangler.jsonc) is configuration truth, not evidence of current live version. Do not use FRWF1 D1 as FRWF2 storage.

```mermaid
flowchart TD
  C["Game / exhibition / labs"] --> D["frwf2.ja1.io"]
  D --> W["plathorm-frwf-2 Worker"]
  W --> A["ASSETS - Vite dist"]
  W --> V["CF_VERSION_METADATA / api/release"]
  W --> R["RING - RingRoom"]
  W --> L["LADDER - FederationLadder"]
  W --> S["WRESTLERS - WrestlerRegistry"]
  W --> K["CORNER - CornerCoach"]
  W --> F["LAB - FightLab"]
  W --> AI["AI - noncombat coaching / analysis"]
  Cron["Six-hour cron"] --> W
  R --> L
  R --> RS[("DO storage")]
  L --> LS[("DO storage")]
  S --> SS[("DO storage")]
  K --> KS[("DO storage")]
  F --> FS[("DO storage")]
```

| Binding | Responsibility |
|---|---|
| ASSETS | Static dist, Worker-first /api/* |
| RING | [worker](../edge/worker.js), [room](../edge/room.js): fixed steps, seats, leases, version, reconnect |
| LADDER | [ladder](../edge/ladder.js), [admission](../edge/admission.js): rating, queue, limits |
| WRESTLERS | [creators](../edge/creators.js): validated designs |
| CORNER | [corner](../edge/corner.js): notes outside authority |
| LAB | [fight-lab](../edge/fight-lab.js), [channel](../edge/channel.js), [health](../edge/health.js): show and evaluations |
| AI / metadata | Noncritical inference / rollout identity |

API routes include /api/release, /api/show, /api/fight-lab (persona, recap, telemetry), /api/ladder, /api/corner, /api/wrestlers, /api/rooms and UUID room/leave. See source for methods/schema. Standard configuration has no R2, D1, Queues or Workflows. SQLite DO storage is not D1. Local/preview separate; no local cron.

```mermaid
sequenceDiagram
  participant A as Player A
  participant W as Worker
  participant R as RingRoom
  participant B as Player B
  A->>W: Book / admission
  B->>W: Join / rules compatibility
  W->>R: Authorized seats
  A->>R: Sequenced input lease
  B->>R: Sequenced input lease
  R->>R: Fixed tick / outcome
  R-->>A: Frame, receipt, result
  R-->>B: Frame, receipt, result
  Note over R,B: Reconnect and stale lease separate gates
```

```mermaid
flowchart LR
  Git["Exact clean revision"] --> QA["Local acceptance / hardware / owner approval"]
  QA -->|pass| Build["Vite dist + manifest"]
  QA -->|fail or missing| Hold["HOLD"]
  Build --> Deploy["One approved publication route"]
  Deploy --> ID["Worker/build ID"]
  ID --> Live["api/release + served hashes + smoke"]
  Live -->|regression| Rollback["Known-good compatible version"]
```

[Game acceptance](../.github/workflows/verify.yml) retains Node 26, tests and three browser shards; [live workflow](../.github/workflows/production.yml) observes rollout, not deployment. Both were observed manually disabled on December 24. Michael's current policy runs acceptance locally and uses `./cloudflare-deploy.sh --fast` in Cloudflare Workers Builds. Verify that external production deploy command in Settings → Build; neither an npm alias nor `wrangler.jsonc` stores the hosted command. Workers Builds can independently trigger from main, including docs-only commits. Do not initiate duplicate publication or infer live from Git.

Local: `npm ci`, the required acceptance commands, `npm run dev:edge`, `npm run check:edge` and `npm run test:deploy`. Preflight the hosted path with `./cloudflare-deploy.sh --fast --dry-run`. The December 24 instruction explicitly authorizes `--fast` with acceptance performed locally: it omits acceptance suites while retaining the locked install, production/PWA build, complete asset checks, publication and release confirmation. The default wrapper retains its full checks and is still narrower than the full program gate. Deployment success does not supply missing local, physical-device or owner results. [Operations](operations.md), [asset verifier](../tools/release-evidence.mjs), [confirmation](../tools/confirm-cloudflare.mjs). Record source SHA, build and Worker IDs, served asset hashes and `/api/release`; retain rollback compatibility including rules/assets/DO storage migrations. No credentials, billing or provision changes without explicit authorization.

## Future media and async evaluation (proposed, not provisioned)

```mermaid
flowchart LR
  Raw["Approved FRWF derived media"] --> M["SHA-256 manifest / rights"]
  M --> CI["Verify / build"]
  CI --> Static["Static fallback"]
  CI -. approved post-freeze upload .-> R2[("Private R2")]
  Worker --> Static
  Worker -. optional overlay .-> R2
  Worker --> CDN["Cache / Range / ETag"]
  CDN --> Client["Progressive rig / texture / clip"]
  DO["Current DO ownership"] -. optional .-> Async["Queues / Workflows if justified"]
  Async -. optional .-> DB["D1 read models if approved"]
```

[R2 proposal](UNLEASHED-R2-MEDIA.md), [R2 tool](../tools/r2-media.mjs) are opt-in; no bucket/serving claim. Verify bytes/ranges/HEAD/ETag/fallback before switch. Keep static copies until rollback. Future services need cost, security, rights and failure design; no model dependency in hot loop. Measure cold/warm asset load, active DO cost, WAN/reconnect, 24-hour show, errors.

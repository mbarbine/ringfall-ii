# FRWF2 platform audit and stabilization snapshot — 2026-12-27

## Executed audit

Original audit baseline 8e759ac87c1032f65bad0032a3c610e466e18bc8 had six existing tests; exact-source Node 24.11.1 run with seven added regression cases was 6/13 before correction, 13/13 after and on repeat. A concurrent main commit 49b98c28bd7e7532edf8edd03957c92e3680059f added exact-host DNS, custom-domain identity, pagination and partial nested read handling. Preserve that implementation and its eleven tests; the narrower remaining three cases fail on that exact source (11/14) and pass after reconciliation (14/14, fresh repeat 14/14).

Changes: normalize hexadecimal execute IDs for distinct reads; count distinct known omissions across both traversal levels; mark all inaccessible rule phases unobserved rather than partial. Preserve attempted versus successful reads, malformed references, named-resource scope, 12 nested requests, depth two, concurrency five, response cap, privacy and no-write behavior. These are fixture observations, not live provider health or effective rule matching. Exact source blob cf0de7a4581b94685dd0718d6f90ac2c9bcc4382 and test blob b26746d901f3dfcdd408256f09f417f67b5f3193. Run `npm run test:platform-audit` on a full checkout.

Actual provider inventory returned not-run (no authorized account/token/zone in runner); both public release endpoints could not be retrieved from this environment. Full Git checkout DNS unavailable. No provider state or paid resources changed. Evidence archived privately: FRWF2-Platform-Coverage-Audit-Evidence.zip (24813 bytes, SHA256 e2b672259d2139a7c8e4f9315fd28fc26f18dee80049bfbe8c0028cbb532fea1); FRWF2-Platform-Audit-Reconciled-Evidence.zip (26580 bytes, SHA256 ffc65eec213ade530f051c4597e6c36e0ef456ff472b46896d729e74723c5629).

## Project snapshot (observed before this integration)

| Stream | Observed evidence | Remaining gate |
|---|---|---|
| Build/delivery | Main 49b98c28 provider check 160984278126 succeeded; Worker 32571496-a0ed-40aa-a6e3-5b1b785eb01a. Streamed inventory tooling 37/37 on Node 24.11.1, 48.9% less synthetic process RSS. | New candidate build, served byte identity, full checkout, rollback. |
| Edge admission | efbfc969; 14/14 supported runtime component tests. | Provider check 160981959386 failed; actual logs, workerd/DO and live cost/latency evidence. |
| Integrated stabilization | 0ec67793; previous scoped replay/edge receipt 46/46 at its own pin. | Check 160984666032 in progress; full native/browser, device, F00–F10. |
| Replay | Main fixed 12-hour expiry through highlight/playback; controlled candidate 32/32. | Actual local/online recording and playback, private physical deletion, consent evidence. |
| AI | Signed scheduling and held-claim settlement 57/57 reported at dc37a584; 2760 distinct fixture records from 173 shards. | Native/held-out/hosted admission, real costs and retention; no automatic promotion. |
| Infrastructure | Read-only platform auditor and opt-in media cache V2 implemented; coverage correction 14/14 here. | Actual metadata, workerd/Cloudflare range/cache pressure, DO CPU and WebSockets, D1 justification. |
| 1.0 | Full-scope development authorized; original 38 and expanded 62 gate groups preserved. | All required exact-revision receipts; no completion percent asserted. |

## Stabilization and execution priorities

F00 runner and F01 freeze are critical path. F02 input, F03 chains, F04 paired, F05 impact/ground, F06 ropes/air, F07 motion, F08 AV, F09 integration and F10 release all remain open for full batch acceptance. Preserve existing scoped evidence rather than treating missing complete receipts as proof of failure of every constituent implementation. Historical ledger records 539 existing IDs, 36 batch checks, sixteen stages and eleven batches; no whole-batch completion established.

1. Obtain authorized exact checkout and provider build logs; reproduce branch failures before runtime integration. Preserve green main and avoid repeated blind deploys.
2. Qualify actual freeze, multiplayer join/host input, action receipts, and hit/block/miss under long native matches and physical input. Correlate authority/render/audio/UI timings.
3. Recover installed PWA without destructive storage reset; prove exact serving Worker and assets, offline generation coherence and ordinary upgrade.
4. Run real DO/SQLite/WebSocket admission tests and measured cold/warm R2 full/range/cache behavior; no cost increase or activation before qualification. Audit exact host, security and cache metadata with least-privilege read credentials.
5. Qualify replay/highlight retention and consent-bound training; keep AI paid dispatch/promotion disabled absent policy and held-out evidence.
6. Continue visual/physics/world/AR/full-scope roadmap in parallel without reducing original visual quality or weakening archived rules. Exact candidate release and physical/user acceptance remain independent.

Source: docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md, docs/UNLEASHED-PROGRAM-GATES.md, docs/CURRENT-STATE.md, docs/CLOUDFLARE-HEADROOM.md and the pinned commit/check receipts above. This is a dated engineering snapshot, not a new release acceptance receipt.

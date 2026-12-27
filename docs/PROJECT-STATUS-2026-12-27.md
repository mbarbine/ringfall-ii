# FRWF2 engineering status and execution priorities — December 27, 2026

Snapshot: main 832b8dd701705e757c1f7105bbd1779479b7044b; AI ancestor dc37a5841fe3c9cf55953d5aaed4a281a2770d76; shared candidate 0ec67793f443e4b953468d2f91e23fe50605bd1d; edge b74cb31812e54849e250bd89043e1a3708570c22; gameplay e876e5304359b8ceaed1d65e4f4c0afbfe244189. Last confirmed successful main build: 49b98c28bd7e7532edf8edd03957c92e3680059f, check 160984278126, Worker 32571496-a0ed-40aa-a6e3-5b1b785eb01a. At this snapshot main check 160985675114 was in progress. Shared candidate check 160984666032 failed; preserve its runtime changes for qualification, not unconditional promotion. Build success does not establish served-byte or gameplay acceptance.

## Current program status

| Workstream | Evidence and gap |
|---|---|
| Combat / input / AI | Scoped input, authority and AI tooling receipts; actual freeze diagnosis, native input/visible response, and real AI evaluation open. |
| Animation / physics | Existing motion, paired and rig work; continuous contact, rendered flagged-move review and recovery open. |
| Graphics / art | Existing quality assets and historical rendering observations; current device/GPU performance at unchanged quality open. |
| Cinema / audio | Existing components; nine actual live situations, outcome feedback, settings and accessibility open. |
| World / modes | Existing launchers, rooms, worlds and saves; actual five-venue, physical mobile join/reconnect and replay qualification open. |
| Infrastructure / QA | Main has successful build receipts; shared runtime build and nested live account telemetry remain unqualified. |

The canonical [stabilization contract](evidence/stabilization-batch-contract.json) has 11 batches, 36 checks, 16 stages, and five criteria per move. Compared the complete pinned ID set against actual current [move quality ledger](evidence/move-quality.csv): 539 rows, 539 unique IDs, zero missing/extra/duplicates; 521 rows have live pacing/input/replay/audio/GPU/device review open and 18 have visual review open. All 539 signoffs remain open. Inventory coverage is not acceptance. No complete current-revision whole-batch acceptance receipt found in the audited evidence; 0/11 whole batches verified, not a claim that every implementation or prior test failed.

## Stabilization tracking

| Batch | Engineering state | Next qualification |
|---|---|---|
| F00 Runner/source | Blocked locally | Authorized exact checkout, original assets, supported Node, reproducible full build. |
| F01 Freeze/responsiveness | P0 open | Reproduce root cause; distinguish authority/render/input/UI/audio; p95 eligible press-to-start <=100 ms; 600s combat and 1800s rematch soak. |
| F02 Context/input | Partial | 29,952 base and guard variants; native/browser journeys; ten eligible presses and ten visible attempts. |
| F03 Mixed chains | Partial | Ordered native/rendered sequences, interruptions, current/preserved replay. |
| F04 Locks/grips | Partial | Both seats, acquisition/retention/escape/reacquisition, paid grip and slam outcomes. |
| F05 Impact/ground | Partial | Native hit/block/miss accounting, falls, articulated ground actions and recovery. |
| F06 Rope/aerial | Partial | All sides/corners, contested controls, sustained perch, landing and descent. |
| F07 Motion/contact | Open | Normal-speed multi-angle review, 128 flags and 36 dense-contact cases, original quality. |
| F08 AV/cinematics | Open | Nine live situations, event-synchronized feedback, settings and accessibility. |
| F09 Integration | Partial | Candidate build, real replay recording/playback/12h cleanup, saves, rooms, five venues, full PWA browser lifecycle. |
| F10 Handoff | Gated | All stages and IDs on one candidate, guide, rollback; physical/human/production gates separate. |

## Ordered high-impact execution

1. P0 coordinator: obtain one supported authorized runner, pin source and assets, diagnose shared-candidate build failure using actual provider logs, run required build and native/browser checks. Keep the last green production version and rollback evidence.
2. P0 gameplay: reproduce early-combat freeze and mobile-join host attack failure; resolve root cause with separate clocks and actual visible starts/outcomes; run both soaks, full-quality device traces, and F02-F06 journeys.
3. P0 replay: qualify real same-card playback, exact recorded outcome, highlight navigation, no career side effects, online seat provenance, and actual deletion at original 12-hour deadlines. Consent is per eligible human seat; no automatic data upload.
4. P1 AI: execute the bounded 173-shard/2760-bout matrix using the now integrated signed scheduler, exact native runner and private artifacts. Persist commands before delivery; prove actual development versus independent holdout results. First full-pipeline controlled subprocess is executed in this batch; native bouts remain unverified. Add crash-before-command outbox recovery, receipt-bound execution provenance and candidate comparison next, without automatic promotion.
5. P1 edge/visual: reproduce measured hot paths on supported devices/real provider readbacks; preserve full graphics, deterministic authority, costs and private cache boundaries. Qualify candidate admission and media changes before promotion.
6. P1 release: execute the canonical 16 stages, account for all 539 IDs across their five criteria, close F00-F10 before the full user pass. Existing full-scope roadmap continues in parallel; June 21 2027 remains conditional, not guaranteed.

## Executed in this pass

Parsed current move inventory and canonical contract; reconciled scheduler changes already merged by the concurrent AI worker; replaced controlled seed/table dependencies with exact source and reran; added actual exporter subprocess-to-signed-scheduler integration regression; reproduced post-settlement artifact permission drift; hardened bounded private regular-file/digest validation at dataset assembly while preserving legacy mode. Final isolated 58/58 serial and 58/58 repeat (Node 22.16.0, below full repository minimum; real SQLite, signatures, Git, subprocess; controlled match authority and telemetry). 173 synthetic fixture shards / 2760 distinct fixture rows; new subprocess test 16 fixture rows. No actual native evaluation, full local build, provider expenditure or release claim. [Evidence receipt](evidence/ai-scheduler-assembly-audit-2026-12-27.md).

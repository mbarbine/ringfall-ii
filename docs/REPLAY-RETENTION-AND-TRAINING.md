# Replay integrity, retention and refinement

Owner direction: repair player replays and use verified replay-derived evidence for highlights and AI training. Retain new match tapes, highlights and raw training-source data for 12 hours. Preserve archived shipped fixtures, demonstration tapes and unrelated player progress.

## Implemented components

- `src/replay-tape.js`: a versioned command tape, original initializer options and seed, bounded command timeline, selected opening/terminal authority checkpoint comparison, and deterministic bounded highlight reconstruction. No uploaded pose, damage, score or result is restored into the engine. Legacy tapes remain distinguishable from checkpointed tapes.
- `src/replay-library.js`: IndexedDB storage with fixed per-record expiration, lazy removal on access/list, legacy migration and volatile fallback when storage is denied. An undated old tape cannot repeatedly acquire a fresh volatile deadline. A first successful legacy migration dates the tape at migration time, not a known original recording date.
- `tools/replay-analysis.mjs`: offline reconstruction using the actual pinned game modules when run on a clean checkout, event ordering checks, observed highlight marks and optional consent-attested match telemetry. No raw command stream enters the output. Output marked as reconstruction evidence is NOT a trusted original match or independent consent proof. Never feed a reconstruction report directly to the training cycle; require a verified producer, per-seat consent, dataset revision/partition identity, expiry and admission controls.

The storage module enforces a logical 12-hour window. Physical cleanup of IndexedDB occurs when accessed, not while a browser is closed. No automatic upload, remote retention, data collection, account resource or live policy change is enabled. Private offline analysis files and derived raw evidence must be managed under the same deadline; the CLI writes a report, not a hosted deletion service.

## Verified scope

On Node 24.11.1, `npm run test:replay` corresponds to 12/12 passing scoped tests on both the main and integrated telemetry dependency sets. The tests use controlled authority, highlight/storage fixtures and actual telemetry; they verify input detachment, initializer identity, corruption/divergence, bounded reconstruction, expiration, quota behavior, migration and consent boundaries. They do NOT establish real IndexedDB/browser behavior, native match replay, actual online room replay, user-reported root cause, or F00–F10 release acceptance.

## Runtime integration and qualification

The foundation is deliberately unused by the deployed match loop until its integration is qualified. Wire admitted commands and the exact initializer into the recorder, save completed local tapes, provide a recent replay/highlight picker and explicit playback failures, and prevent playback from awarding wins or mutating career progress. Connect the viewer to verified highlight regeneration and expiry. Keep online authority recording separate, capture every admitted seat and reconnect/ownership boundary on the server, and never infer a missing seat from a local tape. Run real same-card playback and replay-from-highlight across all supported formats, venues, seats, keyboard/touch/gamepad and reloads; compare exact recorded result and event/state evidence. Preserve historical rules and existing demonstrations. Check memory and frame pacing, stale generation/cache recovery, both 12-hour expiry boundaries and actual native replay training admission before deploying.

The existing five-second combat freeze, input ownership, startup, rendered combat, physical-device and soak qualification remain independent release-critical work. New replay/AI/streaming development does not waive those requirements.


The offline trusted local producer and private SQLite evidence store now have controlled regression coverage; see [AI refinement](AI-REFINEMENT-AND-SCHEDULING.md#trusted-local-replay-producer-and-managed-evidence-expiry). This adapter does not enable runtime recording or independently establish live consent, hosted deletion, or multi-human replay provenance.


## Local match-loop bridge

Recovered `src/local-replays.js` and its seven focused regression cases. The optional capture boundary records only consecutive admitted ticks, rejects incomplete event histories for highlight marks, and verifies recorded opening/terminal checkpoints and expiry during playback. Node 24.11.1 replay suite: 19/19 in a fresh serial rerun using exact current source/test dependencies. The tests exercise a controlled authority, not the actual game or browser. The bridge is not yet wired into `main.js`; local match capture, library UI, online authoritative recording, native replay reconstruction and physical retention verification remain required. No automatic upload or live training is enabled.


## Dated legacy fallback expiry correction

A migrated legacy tape could expire in a long-lived library while its dated fallback remained in localStorage when IndexedDB was denied. On each library read, remove a valid expired dated fallback if its stored value is still the observed value; preserve unsupported/undated/damaged data and an observed replacement. This is best-effort browser storage cleanup, not a cross-tab atomic compare-and-delete or deletion while the browser is closed. Exact matched Node 24.11.1 replay corpus: baseline 20/22 (two new cases fail), corrected 22/22. Controlled storage and authority fixtures; live replay wiring and native/browser verification remain outstanding.


## Retained highlight and active-view expiry — December 27

Four matched regressions exposed expired highlight reconstruction at admission, across asynchronous yields and at the final snapshot, plus revival of an already-expired viewer after a wall-clock rollback. Reconstruction now checks the original deadline before processing and before each frame can leave the reconstruction boundary; an observed expiry is terminal for the open playback session. Existing fixture timestamps are supplied explicitly to the injected clock. Historical demonstrations retain their original undated playback behavior.

Node 24.11.1: expanded replay/session baseline 28/32, corrected 32/32; combined replay/edge 46/46; independently ran the main-only replay corpus 26/26. Raw log SHA-256: baseline d48b35970d6629cedf278a576fa41111cbd6d8aa921b875dc7fa8838b12ec22e, corrected 69c4025fae1988dbc8008daf39800dedbdd17224fae2fd0e719b76f78be7a1d2, combined 67d6b2bb12313368f5c28dd9b7a1b6a504e9d466732f1a9411f97fafa7a4b699, main 8d454b835e6a402ea5f7643ce265f1b7f18588bce9a2718c73a636717c8fde88. These controlled-authority/storage tests and actual SQLite tests are not native gameplay, browser storage, full build or production qualification. No clock change can restore a session after observed expiry; physical deletion while a browser is closed remains outside this guarantee.

## Candidate match-loop integration (December 27)

The shared integration candidate wires the previously tested capture/playback bridge into ordinary local match initialization, each admitted translated command and each observed authority step. The existing last-replay button now uses the private expiring library, not a new indefinite localStorage command tape. It retains only a descriptor on the desk, verifies saved opening/terminal state, rejects expired playback, and leaves result/alternate-finish paths independent of optional capture. Current demonstrations remain legacy playback; existing source fixtures are untouched. An open page schedules library cleanup and checks playback/result expiry; a closed browser cannot guarantee physical cleanup. Actual browser storage, native reproduction across modes, recent replay/highlight selection, online authoritative recording, frame timing and all release gates remain unqualified.

Six added scoped cases ran on Node 24.11.1 using the exact existing bridge, actual tape/library/HighlightDesk modules and controlled match authority/storage. They exercise 180 consecutive admitted ticks, observed throw and finish marks, bounded highlight reconstruction, opening/terminal failure, legacy and exact retention boundaries. Actual main.js wiring was source-reviewed only, not built or browser-executed. Do not promote this candidate solely on those six tests. Test blob 9ade5418c30e248c83aeec4f2387e6f0c64e174b; raw run SHA-256 0a93534b775e92fb6b31c9592ca1eacd74e6a049bdf58e0c51b4c014a90cd991. Base main 0ad237b9fd662c650d89ee7b1673668aab828a45.


### Reconciled candidate verification (December 27)

Combined exact-source replay component suite: 28/28 passed on Node 24.11.1, including the dated fallback expiry correction already on main and six retained-session fixtures. All tested source and test blob identities matched. These fixtures use controlled authority/storage, not the actual browser match loop. The provider checks on the incoming replay and edge candidates failed; preserve the failure records and require a successful actual build and relevant native/browser qualification before runtime promotion.


Reconciled with the latest main retention, AI runner and deployment/tooling updates. Exact Node 24.11.1 combined replay/edge suite 46/46; provider and native/browser qualification remain required.

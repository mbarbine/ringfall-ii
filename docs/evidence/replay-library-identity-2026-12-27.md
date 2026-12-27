# Replay library identity and retention hardening — 2026-12-27

## Executed critical-path work

Base main 74f70b5107666c0a83a42f642befe71e5a1abc04 and integrated 6cb4a9060105a9d96035076d40a71b17dc8bb5bb. Recovered eleven exact replay/storage/telemetry source and test dependency blobs from private evidence; checked both Git trees without truncation. The integrated-only session test also matched 192d95c210424e6e9478c7d736a997cba3616209. Main's deployed match loop does not import this library; code search at the time found only the library, documentation and tests. This is independently tested dormant storage infrastructure, not promotion of the staged gameplay/replay UI.

The original library retained a caller-owned mutable tape on storage failure and returned it directly. Its duplicate-ID storage rejection was caught as a quota failure, so conflicting bytes could shadow a durable recording and replace the retention window. A rejected write completing after the original deadline could also install a fallback. Reproduce these conditions and fix the ownership boundary: copy before asynchronous storage, return detached tapes, reject incompatible same-ID saves, prefer confirmed durable identities, keep unrelated fallback recordings, and refuse expired fallback installation. Retain the fixed 12-hour deadline and legacy handling. A storage outage still permits the latest compatible volatile recording. This does not establish global durable tombstones, real IndexedDB transaction timing, background physical deletion, consent or native playback.

## Actual tests

Node 24.11.1, recovered exact modules with controlled storage/authority fixtures. New regression baseline 0/8; candidate 40/40, repeat 40/40, independent main-only scope 34/34. Zero skipped or cancelled. The integrated scope includes six staged session tests. Neither a full repository test run nor a native simulation/browser claim.

```sh
node --test --test-concurrency=1 tests/replay-library-identity.test.js tests/replay-tape.test.js tests/local-replays.test.js tests/local-replay-session.test.js tests/replay-analysis.test.js
# On main omit the staged local-replay-session.test.js file.
```

Baseline library blob e03fa491ca7b677e63871274f50acbb0a48a5057; corrected 63cfcc215b106d3c33b6ccce68ad641166500cf1; new test a74f6da442a93f4ccbc2f7ba1eceb3ed2136be9c. Exact executed source, dependency hashes and baseline/candidate/repeat/main logs in private FRWF2-Replay-Library-Identity-Evidence.zip, 41744 bytes, SHA-256 eb65d6b2d2e2301ab79aa1b32a83478a4f6ac92eda91844160c144addcc214f2. Archive contents and file digests independently verified.

## F00 and remaining acceptance

Materialized historical qualification and infrastructure evidence archives. Neither contains a full Git checkout/capsule: historical 8db1a473 archive has 1529 paths, with 32 selected combined-work paths and no public assets or Git object store; infrastructure archive likewise contains selected evidence, not full source. Authorized direct Git remote access failed DNS. GitHub Game acceptance (450281627) and Live federation (450591218) are manually disabled. Latest accessible Actions runs date December 23; historical verify job 158187105305 log request returned 404. Do not enable potentially billable CI or bypass access controls without appropriate authority. Integrated preview check 160990085797 failed; failure logs unavailable. Preserve pending gameplay, replay UI and admission candidates; no claim of freeze resolution, full build, F00–F10 or live deployment qualification. Revert this isolated library commit for rollback. No provider configuration, archived rules or production runtime activation changed.

## Concurrent runtime integration boundary

Before the attempted main update, concurrent main advanced to ca13787ca469ec9995901c651b470be9e66dced9 and activated the staged replay UI, GPU input and admission candidate. The expected-SHA update failed rather than overwriting it. The integrated branch is at that same commit. The library and test dependencies remain exact; the 40/40 replay scope now includes all recovered current main replay tests plus the eight new regressions. Preserve the concurrent changes and stage the identity fix on the integrated branch for qualification. The dormant-library note above is historical, not true of the new main. Main provider check 160991178970 was in progress at readback; previous 74f70b51 check 160990533353 passed. Do not treat the concurrent source merge as browser or release acceptance.

Actual system Chromium 144.0.7559.96 launched. Attempting isolated loopback IndexedDB browser qualification failed before page load with `net::ERR_BLOCKED_BY_ADMINISTRATOR`. No browser storage assertions executed; no policy bypass. Full browser and provider qualification remains open. The original archive retains the actual Node component logs and exact tested source.

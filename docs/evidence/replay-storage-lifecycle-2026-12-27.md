# Replay storage connection recovery — 2026-12-27

Base main: `ca13787ca469ec9995901c651b470be9e66dced9`, after the owner-authorized runtime merge. The provider build for this base failed (GitHub check 160991178970). This correction is not claimed to resolve that provider failure or the whole live replay problem.

## Actual reproduced regressions

Using the exact repository replay storage component with deterministic IndexedDB lifecycle event fixtures, the following defects reproduced: a blocked open can later succeed and leave an abandoned connection open; an unexpectedly closed connection remains cached; a stale version-change callback can clear a replacement connection. Bind invalidation to the individual open promise, close late successes of abandoned requests, and clear the cache on abnormal close. Keep simultaneous reader coalescing, retry, storage transactions, retention and legacy migration unchanged.

Node 24.11.1 (supported runtime), Linux. Matched source and dependency Git blobs. New lifecycle suite: baseline 2/5, corrected 5/5, repeat 5/5. Recovered ten existing source/test files from the private replay expiry evidence archive; each Git blob was verified against the base. Combined existing replay tape, replay analysis, local replay, replay session, and lifecycle suites: **37/37**, no failures, skips or cancellations.

- Original storage: `e03fa491ca7b677e63871274f50acbb0a48a5057`
- Corrected storage: `542048fc11fd1ba3d9d45b2e912305e652e6de75`
- Lifecycle tests: `8224c1cb9d09d1960aa703c60c20a5a92e95aaa4`
- Replay tape: `fd6e128ac3e6a201031533603ffdedc1e2ea9e36`
- Raw logs SHA-256 baseline `660ed6e23a9831d85e39dff28b23d28249b56de9cacfcb54378e4fd21da5821d`, corrected `09a51127f3637e70d284f33d5482a83eb82bfacbfd34f01f415f5cdd863fab90`, repeat `6e3662029316275255259a33f63e8e072a8fab55b6bb4e8f1cd897638a453cdb`, combined `1df759e027a3b910220b4f98769c11f1872981ed47f66723f8d42e9308ad28db`.

Command: `node --test --test-concurrency=1 tests/*.test.js` in the isolated source subset containing the five named suites. The lifecycle fixtures simulate event ordering rather than operating a real browser database. No full build, native/browser storage session, production serving, complete checkout or F00–F10 qualification established. No authority, retention deadline, archival fixtures, access controls or production configuration changed. The named replay test command includes the new regression file.

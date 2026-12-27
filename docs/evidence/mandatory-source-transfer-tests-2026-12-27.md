# Mandatory source-transfer regression checks — 2026-12-27

Verified base main `80fe35d42e2059606be3443627e01d8a768d2d31`; test-suite baseline blob `5a322321edf5ca4d3fccbf21916269c1dc599755`. Current exact source-transfer tool/test blobs also verified against main: snapshot `cac5ea16cfd28b21c5159fdaf82edef22095d410`, capsule `f1a20c642e178c0ae28731c552acd5f33aaaef66`, snapshot tests `0f232413790714638e105e7a25bcea2c19503d9e`, capsule tests `33e9725ee56f10d0257828ce5d7d58c183b510b1`.

The mandatory npm test runner previously executed only the root test glob and two out-of-glob PWA/static-cache tool tests. The source-transfer suites (including private file permissions) were omitted. This patch explicitly requires snapshot, capsule, and runner regression suites without removing existing checks. Missing required files or failures prevent the fight-card stage; independent checkout and nested deploy lock ownership remain unchanged.

## Actual execution

Linux, Node 24.11.1, Git 2.47.3. Exact baseline runner and existing source-transfer files matched by git hash-object. Seven subprocess-based tests run the actual runner with temporary fixture suites and a fixture npm fight-card marker; they do not claim to execute full gameplay. The two real source-transfer suites run actual local Git repositories.

- Expanded baseline: 2/7 pass, 5 failures (exit 1).
- Corrected combined runner/snapshot/capsule: 16/16 pass, zero fail/skip/cancel/todo (exit 0).
- Independent repeat: 16/16 pass, zero fail/skip/cancel/todo (exit 0).
- Intermediate fixture failure preserved: inherited NODE_TEST_CONTEXT prevented a child Node test runner from executing normally; corrected the fixture environment before rerunning baseline and candidate. Not a product result.

Commands: `node --test --test-concurrency=1 tools/tests/test-suite.test.mjs` for baseline; `node --test --test-concurrency=1 tools/tests/test-suite.test.mjs tools/tests/repo-snapshot.test.mjs tools/tests/repo-capsule.test.mjs` for corrected and repeat, using the installed supported Node binary.

Tested runner blob `0018c8043c174c6090ba4295ff2c4ab37798cd9b`; regression test blob `6c511d1a86a8d726e56fa0d9da8564338ca22223`.

Raw log SHA-256:
- Baseline: `2dad516370f2df3c0f4dd5ccb8fab0babbc8990c41aa83bd48538bfecbb3af6c`
- Corrected: `0e02272e7ac31f69747ce5f6f438cfc892d65d01feb0e625f7f68b6ee11237bb`
- Repeat: `5ceded3492e738e618765760181627223f2d98b5d730835c36a7b9615cf62628`

No runtime, game assets, provider settings, or archived rules changed. Full project build and actual complete npm test remain not run: authorized local Git checkout unavailable due to DNS resolution failure. No full release or production claim.

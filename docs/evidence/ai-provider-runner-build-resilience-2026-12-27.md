# Provider runner build-suite compatibility — 2026-12-27 UTC

Intelligence-owned test and evidence; work package A01 / P0 build recovery. Reproduced at a07120aed410bdd7de29c793ddb2cf4cb57cf180; reconciled current main e28b42477e64aa6816fb9fd401167a9f8626d86e; prior AI 66f9b3ea5cbcca858df7cbf049d001c3f60cf3f2; integrated e28b42477e64aa6816fb9fd401167a9f8626d86e. Exact nontruncated source tree inspected and every executed original dependency/test blob matched. No shared build configuration, runtime source, archived authority or provider setting changed.

## Reproduction and fix

The real provider runner now imports the shared isExactSyntheticCheckout function from the proxy exporter (after e3e7edb80ad4780bb3158007d18d88297c05ba67). The existing controlled provider exporter fixture omitted that named export. All 15 original runner tests failed during ESM module import with SyntaxError: The requested module './refinement-proxy-export.mjs' does not provide an export named 'isExactSyntheticCheckout'. Re-export the actual committed checkout guard from the exact production exporter copied into the temporary fixture and include its real import dependencies. Keep only the controlled plan/exporter and shard verifier doubles. Do not replace the source guard with a permissive stub. Two new regressions exercise hidden tracked-file edits under assume-unchanged and skip-worktree before admission and a child process hiding a tracked mutation before terminal settlement.

## Actual qualification

Node v24.11.1; isolated exact-source harness, real SQLite, Ed25519, Git, child process and filesystem. No game simulation or native matches. Baseline: node --test --test-concurrency=1 tests/refinement-provider-runner.test.js, 0/15, 15 module-import failures, duration 677.243522 ms. Corrected runner test file: 17/17, duration 4762.794992 ms; independent repeat 17/17, duration 4405.590816 ms. Combined budget, dispatch and runner suite 42/42, duration 5009.151239 ms. Fresh serial repeat with restrictive umask 077: node --test --test-concurrency=1 tests/refinement-provider-budget.test.js tests/refinement-provider-dispatch.test.js tests/refinement-provider-runner.test.js; 42/42, duration 4658.002503 ms. Zero failures, cancellations, skips or TODOs in all corrected runs. These are scoped component tests, not the entire provider or application test corpus.

Exact changed test blob tests/refinement-provider-runner.test.js: original 2084c89a95f52d1e42dfc94ccfd13c8d1b37626b; tested replacement 17dd7ea3690d98eaa87dfc4b62ebc4f7d0d65856.
Unchanged original dependency identities:
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-provider-budget.mjs 1ebecbf2fce77404fe694f4cd960bbcf041211c3
- tools/refinement-provider-dispatch.mjs 557d12e66e933e9aab40f8d61d0968ed4ae228cb
- tools/refinement-provider-execution.mjs be8525a4cd70dfad5dab1640b4329a57c9c3cd38
- tools/refinement-provider-runner.mjs 355bbca7b43b340e50afa43046bfb468d253e061
- tools/refinement-proxy-export.mjs 10c90f0548c23a5248b1c7b9bef080c244b3e5b0
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- tests/refinement-provider-budget.test.js bf41f8fd5e273512a294690c68df06ba9751bc80
- tests/refinement-provider-dispatch.test.js 31d0b52307b35abfbb295db4a378f564c5f62ba5

Raw logs SHA-256:
- baseline.log 1dc8f18cee954776e45963dabc7e14fdce16adb66cefd415fc2abeb4b341bf5c
- corrected.log c513a4bd51fd9d5601e60600e81a114c83fcedfc0bfc9a75e27593bcd9f592f4
- repeat.log d1a9bd5c4b25837182329ed381823daa4699d7005d67878d718a4377e80c5270
- combined.log 25171a628d86ab169b9d75ede326bafce0ef388a6f2b79b44bd232b8bca9944d
- combined-077.log df78049ea754491ddf80a136e66ede33c0ce1ecb8f207e2833d6f207c2bc7822

Private evidence archive FRWF2-AI-Runner-Build-Resilience-Evidence.zip, 51447 bytes, SHA-256 7679a57caffe879a57163ece9249426e60bb317359c45a2cd6fa0ed2a0cfab9a. ZIP integrity verified. Includes tested source and fixtures, original test and actual logs; no production keys or player records.

This is a reproduced build-suite regression and does not establish that the same failure occurred in Cloudflare. Latest previously observed main check 161015537373 failed without accessible detailed logs. Full native, full project build, served-version verification and release acceptance remain separate. No paid resources, provider changes, runtime promotion or automatic AI promotion. Rollback by reviewed source revert, never force push or weaken checkout integrity.

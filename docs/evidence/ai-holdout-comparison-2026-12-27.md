# Matched reciprocal holdout comparison — December 27, 2026 UTC

Initial main b7204465c5ebe2497aed42a4d32fb2aaf5ceb6b7; refreshed main 95da437a4d2ca63a71b9a288598984363a205acb; AI 95da437a4d2ca63a71b9a288598984363a205acb. The five unchanged dependency Git blobs below matched the local test corpus. Only offline evaluation tooling, regression registration and documentation changed.

Actual Node v24.11.1, isolated module harness with canonical createProxyPlan, runProxyShard and assembleProxyDataset from the repository. Commands: node --test --test-concurrency=1 tests/refinement-holdout-compare.test.js and node --test tests/refinement-holdout-compare.test.js. Final serial 8/8 (17690.494963 ms), repeat 8/8 (17281.272511 ms), zero failures, cancellations, skips or TODOs. Initial version also passed 8/8; polished version additionally rejects reused manifest identifiers. Tests construct full controlled baseline and candidate matrices (2,760 records each), compare 690 matched reciprocal holdout pairs and 1,380 holdout bouts per matrix, validate seat counts and group coverage, exclude development outcomes from comparison metrics, handle draws and seat bias, reject mismatched plans, pins, revisions, shard/record identity and missing/reused manifests, and exercise real CLI subprocess and private file permissions. Test manifest identifiers are explicitly fixture placeholders derived from plan hashes, not signed execution attestations. No real native bouts, training, actual candidate acceptance, automatic promotion, provider calls or player records.

Executed new Git blobs: tools/refinement-holdout-compare.mjs bbdb7d765cdd33b8276b403a838db146e4db72e5; tests/refinement-holdout-compare.test.js d291fabcb9db8955ce8a27ef0d8e416a26b3a15e.
- tools/refinement-proxy-export.mjs a725334d719d6ca0c855d5f67cd35465cbc17a6d
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752

Log SHA-256: serial-final.log 5194632886d2b2baa948354ec0cfe85e1682f1dee2b31c94e76362cf251c521b; repeat-final.log cd1241bbfa518dd2c3d904f6d8e6d328a15c3839c8bc960c435ade906af536cd. Private evidence archive FRWF2-AI-Holdout-Comparison-Evidence.zip, 22612 bytes, SHA-256 cc166f451470b63c06c51884f3f1d9db40fae263267f691cfced9a37bf1965f7, ZIP integrity verified.

Local authenticated clone attempt failed DNS resolution; authorized GitHub connector can inspect the exact repository but no complete native source capsule or matching current CI execution was available. This is independently tested component tooling, not a native qualification receipt. A comparison pin is not a timestamp and supplied manifest identifiers alone do not prove provenance. Require independently precommitted candidate and holdout, private source and runner evidence, real native execution, and independent reviewer acceptance. Preserve all game, archived rules, security and release gates.

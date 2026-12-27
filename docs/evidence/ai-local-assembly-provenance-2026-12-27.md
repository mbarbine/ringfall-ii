# Local full-matrix assembly provenance — December 27, 2026 UTC

Base main and AI 0a6f0e5775bd57c32be6ed04069555cfe36b8d48; observed integrated candidate 51031973134250b47237bd7a42bec1d779a1ecb0. Main Cloudflare check 160994321936 completed successfully, version 4cd37377-d9b3-4bc9-9fb5-ea09cf082930. This tooling patch changes no runtime or deployment configuration.

Baseline: original driver delegated directly to unchanged ProxyDispatch.assemble. On a SQLite backup of a completed controlled fixture with relocated paths, corrupting budget and scheduler receipt digests and stdout log still allowed all 2760 rows to assemble. Baseline promotionAuthorized remained false. New driver assembly checks a complete scheduler/budget/execution snapshot, authenticated exact command and submitted/terminal receipts, recorded permit digest, private journal and log integrity, artifact digest and timing consistency. It publishes a deterministic manifest digest with explicit local-only provenance. The journal remains trusted local state, not independent proof of native execution.

Executed Node v24.11.1, actual SQLite, Ed25519, temporary controlled authority and telemetry checkout and real exporter subprocesses. Serial isolated test suite (four test files) 45/45, no failures, skips or cancellations, 142292.633074 ms. Full new regression runs 173 actual exporter subprocesses, yields 2760 unique synthetic fixture records (1380 development, 1380 holdout), verifies deterministic reassembly after reopening, rejects modified billing and scheduler receipts, stdout log, admission permit and missing published receipt, verifies zero cost and no promotion. Baseline was a direct original assembly-path reproduction, not a full baseline suite. These are controlled records, not real native gameplay.

Exact changed Git blobs:
- tools/refinement-local-driver.mjs d04feaa85eae5a9bb3a4f9702c02bf94e61e2400
- tools/refinement-provider-runner.mjs 8344790886d8fd74ff358992585e4d0d51ace672
- tests/refinement-local-driver.test.js 75fba158b136a2f05d5f9d0cae615632200fc298

Exact unchanged tested dependencies:
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-provider-budget.mjs 1ebecbf2fce77404fe694f4cd960bbcf041211c3
- tools/refinement-provider-dispatch.mjs 557d12e66e933e9aab40f8d61d0968ed4ae228cb
- tools/refinement-provider-execution.mjs be8525a4cd70dfad5dab1640b4329a57c9c3cd38
- tools/refinement-provider-scheduler.mjs 35e059168aa9b1fa189ebdd96965c90dc8db65f7
- tools/refinement-proxy-dispatch.mjs 8d725e4716457a8fb4f7c5ef9452d654a28f1acb
- tools/refinement-proxy-export.mjs a725334d719d6ca0c855d5f67cd35465cbc17a6d
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- tests/refinement-provider-budget.test.js bf41f8fd5e273512a294690c68df06ba9751bc80
- tests/refinement-provider-dispatch.test.js 31d0b52307b35abfbb295db4a378f564c5f62ba5
- tests/refinement-provider-outbox.test.js 330543ac7277beea781af24d1d9840d6ed21664f

Private evidence ZIP FRWF2-AI-Assembly-Provenance-Evidence.zip, 71227 bytes, SHA256 5fca2c4fd0233e951f12f02730197346826252fe5b45f9d7278a98798e64992d. ZIP integrity verified; contains source/test corpus, logs and checksums, no private keys, raw replay data or SQLite state. serial.log SHA256 205d911e84fbecd9967bc7370f0c5900025822e5e4532a108936110f6e5de444; baseline-assembly.log SHA256 573de29d8dbffa18ea6041074ef22ebb2ac416b9eae0caf73c375d1e4d198ea2.

Not demonstrated: authorized complete native checkout and assets, real development/independent holdout gameplay, actual player consent/withdrawal, live retention purge, hosted provider execution, full build or release acceptance. No AI promotion, paid resources or production runtime change.

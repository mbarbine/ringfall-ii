# Local synthetic evaluation driver — December 27 UTC

Initial reviewed main ca13787ca469ec9995901c651b470be9e66dced9; refreshed base 818b8a979d292d2f322dfc0c7656cb9d5b7c5f6e; AI 74f70b5107666c0a83a42f642befe71e5a1abc04; observed integration 818b8a979d292d2f322dfc0c7656cb9d5b7c5f6e. Retained concurrent direct receipt binding and replay/gameplay/runtime changes. The new offline driver does not modify runtime, game authority, rules, privacy policy, or release criteria.

Actual Node v24.11.1 (Playwright bundled Node executable), isolated exact-source module harness, real SQLite, Ed25519, temporary Git checkouts, actual exporter subprocesses, actual journal recovery, and explicitly controlled simulation and telemetry fixtures. Initial driver tests 8/9 (missing-directory error expectation); corrected final serial and independent repeat each 44/44, no failures, skips or cancellations. Four exact test files: 11 new local-driver cases, 12 existing budget cases, 13 current direct-dispatch cases, 8 existing outbox cases. Commands: node --test --test-concurrency=1 tests/*.test.js; node --test tests/*.test.js (isolated corpus). Matched two-case baseline without scheduler-clock fence and using the original runner blob: 0/2, real clock rollback started a child and FIFO read reached subprocess timeout; corrected cases passed in both final runs. Existing outbox corpus settles 173 controlled shards and 2,760 controlled records, not real native bouts. New driver tests execute actual exporter subprocesses producing 16 fixture rows per eight-pair shard, reconcile missing settlements, reject corrupt journals and prevent uncertain retry. Positive full-plan native execution and CLI assembly are not tested in this scope.

Executed changed Git blobs: tools/refinement-local-driver.mjs 073a65328d9a4713eb1988ad825fd5701c761ac3; tools/refinement-provider-runner.mjs a8b8b1003549f25af5299f0683ee7efa0e046713; tests/refinement-local-driver.test.js e53089094ab8571b19a476177db4f0fcbce5c22e. Original runner b6a1e4cc5538cc69ffb587d1d973d3d370d030a9. Exact unchanged dependencies and test blobs:
- tools/refinement-provider-dispatch.mjs 557d12e66e933e9aab40f8d61d0968ed4ae228cb
- tools/refinement-provider-budget.mjs 1ebecbf2fce77404fe694f4cd960bbcf041211c3
- tools/refinement-provider-scheduler.mjs 35e059168aa9b1fa189ebdd96965c90dc8db65f7
- tools/refinement-provider-execution.mjs be8525a4cd70dfad5dab1640b4329a57c9c3cd38
- tools/refinement-proxy-dispatch.mjs 8d725e4716457a8fb4f7c5ef9452d654a28f1acb
- tools/refinement-proxy-export.mjs a725334d719d6ca0c855d5f67cd35465cbc17a6d
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- tests/refinement-provider-budget.test.js bf41f8fd5e273512a294690c68df06ba9751bc80
- tests/refinement-provider-dispatch.test.js 31d0b52307b35abfbb295db4a378f564c5f62ba5
- tests/refinement-provider-outbox.test.js 330543ac7277beea781af24d1d9840d6ed21664f

Raw logs SHA-256: final-serial.log 3f980d45a4147313c810fee408e53cb7fe4ebc8254a148142df1fad5e2c55b02; final-repeat.log cb9f329099f8f89a7e38d6291e9ec97e0ab6a3daf211b99eae9a08013688247e; baseline-recovery.log 61c3bf6eb6029a9a40660a4fac40c5790fd1a8e515f5fbf2f8181239e4c3edc1. Private archive FRWF2-AI-Local-Driver-Evidence.zip (71547 bytes, SHA-256 4b0eeba364521c38e228172cf4f5b13f095d21b3897651be66548ba15b4b928b), ZIP checked, exact source/test corpus and logs. No production keys or player data in evidence.

No full authorized checkout, full build, native game bouts, browser/device/soak acceptance, real player consent/ingestion, remote transport, expenditure, or model promotion demonstrated. Prior observed main Cloudflare check 160991178970 for ca13787c failed; subsequent check 160992602995 for 18ff6e3d was in progress when inspected. Do not infer release qualification or serving version from this tooling commit.

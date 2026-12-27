# A01/R03–R04 — local proxy scheduler clock and lease identity, December 27, 2026

Trusted base 3b0e6c60b832f68ebfc117940aba943d9ed100fc, tree cab6d87f5f96217d25d7f20f627cb5c88f386c72; AI branch bc20085270720141dce1fb068d3beff16ee2f92b, ancestor-only (48 behind, zero unique commits). PR #154 merged; recovery target e9026977f06943f228480c83b68b5797aaef08b4. D01 remains active, coordinator is sole build owner; do not move remote refs or create competing builds. Prior baseline-clock fix preserved unchanged. Latest observed base Workers build check 161162752409 succeeded; not evidence for this candidate.

Local proxy dispatch previously accepted an expired receipt after rollback/reopen, forgot idle observations across handles/plans, lacked legacy time migration, and accepted a modified lease deadline. Persist a mode-specific SQLite local_clock high-water mark in the existing transaction; initialize from observed claimedAt/endedAt only, reject regressed claim/settlement times, retain time for validly formed but stale settlement attempts, and compare the exact issued lease deadline using the existing sameClaim predicate. Preserve existing retry, bounded capacity, artifact validation, provider authority, and promotion hold.

Matched source/test fixture command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Actual Node 24.11.1, Linux x64, SQLite 3.50.4, Git 2.47.3, umask 077, minimal ESM corpus (not full checkout). Baseline 83/87, four reproduced failures; corrected 87/87 twice, zero failures/skips/cancellations/TODOs. Exact raw SHA256 baseline 06565951c31ac25fed7ebc5cb9cb7592e84682f4d0144ff4941163c1503a6646; candidate abf0339d43190642640f074022d2f8f8f25d490058bfc784af09fac9b7cfcbfb; repeat f34bd766d0811923ca7a239788ca5898c9b62128b271647a2f78fb4e02b0a0c2.

Exact Git blobs (base -> candidate):
- tools/refinement-proxy-dispatch.mjs 6d9ae945c6cf64866d201c9b4f249a47d512ce1b -> 802e7ec03f6f4a177d3f1c7a81ff08553360b2fc
- tests/refinement-proxy-dispatch.test.js f8e283ae4e449e91005383df03094f6c9824a78f -> b286a012b3804912d7a6e3ac6b541f0dbde4206a

Unchanged exact fixture inputs:
- tools/refinement-ledger.mjs fc05b2da34ec001732f799811db76c0a9efd6e4b
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- tools/refinement-proxy-export.mjs f31765cdbc1d81aff2cc211594463299acdf9beb
- tools/refinement-provider-dispatch.mjs 557d12e66e933e9aab40f8d61d0968ed4ae228cb
- tools/refinement-runner.mjs 8c1315e446db788c9088c4e93162deae1d527e14
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- src/cpu-personalities.js 627c53bc49189ec30ab6cb86cb865ec04071b5c5
- src/match-telemetry.js b389575e37f8727d1836a9095c7b53de1c51cd8e
- src/proxy-evidence.js 66c121515bd6c43a510bd6d1b67a8b7fbd6077cf
- tests/refinement-ledger-private-state.test.js acce648d46be3371fe70af6abae39f70e980dee1
- tests/refinement-native-authority.test.js 70d1f9a9251dffc2ec1ddc0e5282f70ddcabd85e
- tests/refinement-proxy-ledger-isolation.test.js 5800366bc5e2e3288fc56e72693b983379a4e24c
- tests/refinement-runner-isolation.test.js 5244a9dbfb1cccad05b4dbfb91c5dbd3300ade06

Package/lockfile unchanged ac117fb72594e323c1e29337191ca2848ed9accb / 52d1157dfcc367b62a9bea0b719d01c87103e583. Local tests use controlled synthetic fixtures, not native gameplay or actual consent. Caller clock is trusted, not independently secure; older binaries do not enforce this guard. Migration cannot recover unrecorded historic observations; no destructive cleanup. No full locked checkout/install/build, native evaluator, new provider request, or serving verification. Raw evidence capsule retains only synthetic fixtures and logs. The 173 native shards/2760 bouts, genuine holdout, replay consent/physical expiry, full build and release gates remain open. Rollback: reviewed isolated revert; preserve additive table and prior evidence. Coordinator may integrate only after current-base reconciliation and affected-test recheck.

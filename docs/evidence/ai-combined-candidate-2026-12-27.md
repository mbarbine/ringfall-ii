# A01/R03–R04 — Combined pending intelligence candidate

Exact tested main 2cceb0e487a19f6eddeefdb9295ba1d0491ac2c5, tree 4e86f1a93a8d9ee34b0496c8695b8c2ac0a55c9d. Current specialist ref bc20085270720141dce1fb068d3beff16ee2f92b (ancestor, 79 behind); integrated recovery ref e9026977f06943f228480c83b68b5797aaef08b4 (ancestor, 78 behind); PR #154 merged. D01 remains active. Consolidate the three disjoint detached candidates c43d17fc94390a6892504fd8371ff9a7779c8140, c60c9b2cc29e36ec22abe54017ddd2e5edd4005d, a92dcd9ace994ac465303f35b28f69e93835237f against main after the immutable shard-plan and replay changes. Preserve all original commits and receipts. No remote ref or provider settings changed.

Verified 15/15 local baseline source/test blob IDs against exact main; 6/6 combined changed source/test blobs match the prior detached candidates. Baseline uses the same expanded tests as the candidate, including the already-merged immutable shard regressions. Node 24.11.1 (Playwright driver), SQLite 3.50.4, Git 2.47.3, Linux x86_64, umask 077, isolated minimal ESM fixture (not a full locked checkout). Command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Baseline 103/113, 10 reproduced failures: six private receipt admission, two raw log binding, two Git replacement-ref namespace bypasses. Combined candidate 113/113 twice; zero failures/skips/cancellations/TODOs. No new production AI behavior, consent inference or policy promotion.

Raw TAP SHA256:
- baseline 591cb5c3baa2853df1d6569fdce6cede33deb1c9c23dc3278c21caae4d5d3a74
- candidate 14cd06e7d44e79dc8c06054bbe1a9c471b81d6e295a6244472a9d2f1488815b0
- repeat d144577b3583920ed07f755307aa9d0d24f1c803a975a246dad64d640c955591

Changed source/test/evidence blobs:
- tools/refinement-runner.mjs e61812d6461628da912989ecfca6124fa02506e4
- tests/refinement-runner-isolation.test.js 7d20c0e7a54cf97f6741dca6c7518205d420e86e
- tools/refinement-proxy-dispatch.mjs 28f3bac729080ce867b9d3d56dceb9eb6c458a1c
- tests/refinement-proxy-dispatch.test.js 6c1f2a97a8ca28b6a1a156980ba248d1e07ff939
- tools/refinement-ledger.mjs e6acc7de56dc27f31cbc18ba72aad90f615fa014
- tests/refinement-ledger-private-state.test.js 5a895496356d30f08205dd294a2e3552cdf30840
- docs/evidence/ai-native-git-environment-2026-12-27.md 2f14121c0066e0d7ed9192774b9510226004293f
- docs/evidence/ai-local-shard-log-binding-2026-12-27.md b4967e7368ec60497ba60505453ca6235b31019d
- docs/evidence/ai-baseline-receipt-private-io-2026-12-27.md a86d420169bbe50e2cc18fd3f1567fed829b37c3

Trusted policy ecc69367ef31207291a6d058d0ba96bc7d1d3485; complete base tree 4152 entries, 4040 leaves, nontruncated. Package and lock remain ac117fb72594e323c1e29337191ca2848ed9accb and 52d1157dfcc367b62a9bea0b719d01c87103e583. Base provider check 161373465136 success at 23:08:04 UTC, build 89676a96-633d-475b-80e8-11e4fe8a650d, version 1e54a76f-9d2d-4dc0-ae59-47e38cf41fbb; candidate not built. Public search does not establish serving. Coordinator to verify complete candidate tree, re-read main, rerun affected tests if changed, and serialize integration. Full authorized checkout, native 173 shards/2760 bouts, independent holdout, independently verified consent, served version and acceptance remain open. Rollback: reviewed first-parent revert of combined batch.

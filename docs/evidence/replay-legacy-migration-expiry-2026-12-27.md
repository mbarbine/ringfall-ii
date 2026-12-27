# C01 — Legacy replay migration deadline race — 2026-12-27

Trusted base c3029d1a5e03b1b744bda8161d4eea1a8474b703, tree c061e5d7c39690d64f214d771caf84cedd1d448b. Coordinator-owned source, regression and evidence only. A legacy recording that cannot be stamped in localStorage can still be migrated directly into durable storage. If that queued write finishes at its original 12-hour deadline while a different replay is requested, the baseline leaves the expired durable row behind. The candidate rechecks the monotonic observed cutoff on completion and uses the existing identity-safe durable pruning boundary. Successful unexpired migration, rejected writes, identity conflicts, concurrent replacements and original undated bytes on failed writes retain their existing behavior.

Actual supported Node 24.11.1, Linux x86_64, Git 2.47.3. Exact recovered source with controlled storage-adapter and clock fixtures. Command: node --test --test-concurrency=1 tests/*.test.js (isolated directory containing the four files below; not the full repository glob). No browser IndexedDB, native gameplay, provider or production verification implied.

- src/replay-library.js: a2c8be1e401eb4796c7706b0aebb3323d3773592 -> 3dfa5a5e10d351acf2ee98ab2cf41b5b9e3982ac
- src/replay-tape.js: 2506bc6f7c5768a76a5c7635c962302d1e8ed944 (unchanged dependency)
- tests/replay-legacy-migration-expiry.test.js: ea859c68e619081d573396704fc07155a4528a8d
- tests/replay-library-expiry-race.test.js: 3a7ec59a6223e1b23f127d3c139cd9e2a7fafcac (unchanged)
- tests/replay-library-identity.test.js: a74f6da442a93f4ccbc2f7ba1eceb3ed2136be9c (unchanged)
- tests/replay-storage-lifecycle.test.js: 8224c1cb9d09d1960aa703c60c20a5a92e95aaa4 (unchanged)

Matched new fixture: baseline 3/5, candidate 5/5 twice. Combined exact suite: baseline 21/23, candidate 23/23 twice, zero failures/skips/cancellations. Baseline failure evidence: expired row count actual 1, expected 0; concurrent replacement test found no legacy-last cleanup read at deadline. Raw combined log SHA256: baseline ee4a90f4cb1a15428a82d9a527c0dd05f66c045e2c7160e53c2b2292e2cd4584; candidate 90272624a1aa971df4a22774fd7f979bf904887d56d1ff477c48a0bd7851008f; repeat 9c7290dd0b92c128e85fc81aa3fd827f84bba33870490fc975b70d569d7616b6. Original targeted raw logs and combined logs retained in the private evidence capsule.

Cleanup remains best effort when durable storage is unavailable. This is not proof of physical deletion while the browser is closed, across blocked storage, or across all devices. No change to historical undated retention policy, replay authority, careers, PWA caches or server provenance. Full browser/device replay and expiry acceptance remain open. Rollback: ordinary reviewed revert of this isolated patch, not a force reset or provider mutation.

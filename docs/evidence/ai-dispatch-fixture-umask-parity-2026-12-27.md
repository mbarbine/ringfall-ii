# A01/R03–R04 — private fixture permission parity

Base 4f3d43f4e7f20d8b78cd8b86b72cd3e0b8597e9e, tree edb98b42dcc921f0c3168b13f28b509aef74e84d, original test blob 6c1f2a97a8ca28b6a1a156980ba248d1e07ff939. Prior A01 finite-command reconciliation exposed nine shared failures when the synthetic shard helper inherited umask 022. This isolated test-only patch creates new synthetic evidence exclusively with mode 0600 (wx) and asserts its mode and successful settlement. Existing public-file, hardlink and symlink rejection tests remain unchanged. No runtime privacy policy or deployment source is modified.

Actual Node 24.11.1 Linux x86_64, Git 2.47.3, isolated ESM fixture corpus (14 exact original Git blob pins; minimal type-module package scaffold, not full checkout). Matched four test files, one additional regression included in both variants; umask 022 baseline 87/97 (10 failures), candidate 97/97; umask 077 baseline 97/97, candidate 97/97. No skipped or canceled tests. Durations ms 4420.155, 4305.921, 4496.031, 4471.274 respectively. Raw log SHA256:
- baseline 022 c411f40dff09aa1244050dbd6651ff914108f073d9d43156cb93c47a843067c9
- candidate 022 86d01cf15b99d33c7f240a5ca30fae10c1d3e5dcd06beb5b686b268416f71f8d
- baseline 077 e8b7a1aa454783e2efeda6b8a308c5889b47f9c2a6b30857fea2f589e8b4d526
- candidate 077 366ee7358d3b64a45040a810a4be919683d2a53b5b069c214e937b8ab23ba868

Candidate test blob ae967ca4778327a6439f881c3af4872b348d422c; SHA256 33a57b550818d170e48290280832d3e2f982e2415188d3925eb102736a0c36a3. Test and evidence paths only; package script, lockfile, Vite entrypoints, Worker and asset configuration unchanged. Commit-derived release metadata can still change; no artifact reuse or hosted savings claim. Base provider check 161488966333 successful 04:08:02 UTC Dec 28. Serving unverified (DNS resolution failed, public search yielded no relevant result). No new provider run, full locked build, native bout, holdout, consent or release certification. The prior finite-command candidate 38d2821d remains separate and must be preserved by the coordinator. Rollback omit or revert isolated test-only commit.

# Release metadata boundary hardening — 2026-12-27

Baseline main 832b8dd701705e757c1f7105bbd1779479b7044b; reconciled main 20c4476d3cdc1434dda21d4c6e33a0c2f4981c32 retains all eight baseline release and test dependency blobs. Its prior provider check 160986875888 passed (Worker ac3836ed-fe24-406c-9828-ac3b2a1ce6a6).

## Reproduced and corrected

Full verification previously accepted a no-store fragment inside a quoted cache-control extension, an invalid no-store value and an unterminated extension. It also accepted JSON content served under text/plain. Both full and fast paths buffered unbounded release metadata. Use one shared decoder: exact no-store directive, quote-aware comma parsing, application/json media type and a streamed 64 KiB byte ceiling on each authoritative metadata read. Cancel rejected or oversized bodies without waiting for an unrelated branch of a tee. Preserve the existing initial/final revision, origin and asset verification logic. No game runtime or provider configuration change.

Actual Node 24.11.1 exact recovered source tests: baseline new regressions 9/18 passed (nine failures); combined candidate 66/66 passed on three separate serial runs, zero skipped/cancelled. Includes both verifier paths, initial/final responses, stream cancellation, existing release receipts, fast rollout loopback HTTP, generated headers, streamed inventory and static-cache policy. Fixture package is not the full checkout. This receipt does not certify live metadata, full Vite/Wrangler build, native gameplay or provider acceptance.

Exact candidate Git blobs: release-evidence 06750fda3b20f69c8860ab4278ef310b35b0f719; fast-rollout fab2de869c4ccf96dade33db914238f7b3f9ea3d; shared decoder 7bf83ac5f6e83e2020b2cf8814ba95de19cf2d7f; regression test a11a0e4e8592efc708cf5ffebffa0c0db02976f5.

Private archive FRWF2-Release-Metadata-Hardening-Evidence.zip, 39123 bytes, SHA256 4270981634ba912b333dbcc5ee29c0e6ab2875ab7af92412722762e60d7d9e3e. Contains exact baseline and candidate sources, original failing logs, three successful runs, fixture dependencies and independently checked file manifest. Keep private.

## Integration and remaining gates

Independently safe tooling only; leave pending admission runtime and replay/gameplay candidates isolated. Last observed edge b74cb318 check 160985676908 failed, integrated 0ec67793 check 160984666032 failed and gameplay e876e530 check 160986045422 failed. Actual failure logs are not available through the GitHub check receipt. AI workstream 20c4476 is already on main; its commit reports 58/58 controlled provider scheduler tests twice, not native training. Four separate workstream tasks remain enabled. Full F00–F10, native freeze/input, replay, PWA, actual Cloudflare/DO/R2 and live asset qualification remain outstanding. No paid resources or runtime promotion. Revert the tooling commit to roll back.

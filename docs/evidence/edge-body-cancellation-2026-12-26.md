# Oversized request cancellation — component evidence (2026-12-26 ET)

Base: 0ed10432a06ca0f589379a32e695815b77b184b3. Recovered source edge/request.js blob d8d7e64167590ef2756fa8fa647167b87427b698. Candidate source ac0097009fbf867f19b6a4ac5644ca36828f64ee; new test 33041e25ec96b6e80951598c8dc54b31aa8dbdfb. Existing tests/edge-limits.test.js ed57bec22a7cf743758707640a55edad886c4a9e, edge/admission.js 63d3d05ecdf10976251f4b5de69d9306a7f55d33 and edge/sql-indexes.js e84d4ccd0143b5980c0ba26679d2042e394a70a6 verified against GitHub blobs.

Observed on Node 22.16.0, recovered subset (below repository engine minimum 22.19.0; not full checkout). New test on baseline: 3 pass, 2 fail. Pending underlying stream cancellation prevented response before 250 ms; rejecting cancellation produced 400 instead of known 413. Patched subset: 5/5 pass, then 7/7 with existing limits and real SQLite admission tests. No skips/cancellations. Commands:
- node --test --test-concurrency=1 tests/edge-body-cancellation.test.js
- node --test --test-concurrency=1 tests/edge-body-cancellation.test.js tests/edge-limits.test.js

Log SHA-256 baseline 50929128fb6c436b8e2e39ef5fee55897255322d252275e018a0e10d6b282538; candidate a885f3cbd0d9623d2cf25d16f0f95dbf212c214dd0740a1506cdd9aa07b1d2f7; combined 9951caa1477b455f4ccf0e3c4779750f088adaea702afb4a2756de2ee9703c13. Logs retained in private execution workspace.

Correction preserves the existing byte ceiling and 413 semantics, initiates best-effort cancellation without awaiting transport cleanup, ignores zero-byte chunks, releases the reader lock, and retains forwarding headers and exact UTF-8 bytes. No new limits, authority, feature activation, or provider resources. Roll back this isolated commit if provider behavior differs.

Remaining: supported Node version, full checkout, workerd/Workers transport cancellation, actual abusive/normal request latency and CPU, integrated build and F00–F10 gates. No claim that this resolves the unrelated Cloudflare build failure or proves a production incident.

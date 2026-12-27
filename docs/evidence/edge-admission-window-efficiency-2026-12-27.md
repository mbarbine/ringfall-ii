# Admission window index write avoidance — 2026-12-27

Base: 0ad237b9fd662c650d89ee7b1673668aab828a45 (main). Prior edge head: e0d4724060f6f580f7e5b34e29844a686c5f080d, verified ancestor. The concurrent integrated head 7275744f647558f80380d25f54fd05bb9eb8bf10 adds only local replay files, package and documentation; all seven recovered source and existing test blobs were independently checked unchanged there. Keep the edge commit based on main to avoid importing unrelated unmerged gameplay. Candidate is a separate, reversible workstream commit; no Cloudflare settings or deployed code changed.

Same-slot admission counter hits update only the hits field. New windows, changed expiry, mismatched slots (including clock rollback), cleanup, caps, denial headers, source separation, and transaction boundaries retain the existing behavior. This is a small equivalent SQL-path optimization, not an experimental live feature flag or an authority change.

## Actual component execution

Recovered source subset; verified exact Git blobs before execution. Node 22.16.0 / SQLite 3.49.1 (not the package-supported >=22.19.0 runtime). In-memory SQLite with the real AdmissionLedger and transaction adapter.

- Baseline new tests: 2/3, expected row-identity regression reproduced: rowid 1 -> 180 for one 180-hit connect window, zero in-place updates.
- Candidate new tests plus existing admission/index/lease/body/limit tests: 14/14, no failures, skips or cancellations.
- Same workload: rowid 1 -> 1, 179 in-place counter updates; same 180 admitted hits and 429 on the next hit.
- Actual SQLite EXPLAIN for the replaced statement: 33 listed opcodes, 1 IdxDelete and 2 IdxInsert instructions; new statement: 26 listed opcodes, zero IdxDelete or IdxInsert instructions. Static program instruction counts are not measured executed CPU, physical I/O, D1 billing, or latency.
- Exact boundary, clock rollback, independent sources/kinds and full 4096-window capacity checked.

```sh
node --test --test-concurrency=1 tests/admission-window-efficiency.test.js tests/admission-lease-efficiency.test.js tests/admission-index-wiring.test.js tests/edge-body-cancellation.test.js tests/edge-limits.test.js
```

Candidate source blob cd46168a3e106269af16b162ded915ae2f09cf90; test blob 9c95dfdd40ea1daba315f734f3071fc48e315da2. Baseline source ec6c3ca670bed1a135c6ac5156a3134a527fef27. Original logs and exact recovered subset archived as FRWF2-Admission-Window-Evidence.zip, SHA-256 42b7e948bc3f33a4901d712040bfee3a7cf8883e0ba8ae3d06a584e966020738, 16588 bytes.

Qualification still requires supported Node, full checkout, real workerd/Durable Object SQLite and provider metrics, build, gameplay and rollback gates. No credentials or public DNS resolution in local runner. No claim of live savings, runtime deployment or F00–F10 acceptance. Full test discovery already includes the new file. No schema change; revert this commit to roll back the counter update.


Independent supported-runtime rerun: Node 24.11.1, all 14 exact admission/index/lease/body/limit tests passed; the same 179 in-place counter updates, zero unchanged index mutation opcodes, covering source index and zero row changes for 1,000 identical lease retries were observed. Component evidence only. Incoming preview build failed; require the real provider build and runtime qualification before promotion.

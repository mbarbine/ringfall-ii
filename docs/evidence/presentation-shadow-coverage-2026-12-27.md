# P01 — Allocation-free shadow coverage roster scan — 2026-12-27

Trusted main 5d063de2da0e58d77900dffd793b68f03255c442, tree cd71dad00f8d69ab7fa49de5a9ed0ced1152da63. Presentation lane. The real arena-light.js call site (blob f9d94cd8079b575453b803ff9ada3cebf887e87a) consumes shadowCoverage each lighting update. Baseline uses filter to allocate a live roster and map to allocate radii in focused cinema. Instrumented Array subclass reproduced both calls. Retain only the first two valid live players while accumulating coordinates in original roster order; retain sparse-array semantics. No change to shadow resolution, half extent, texel snapping, quality, active/reduced-motion gating, or caller.

Exact Git blobs: baseline src/presentation-detail.js 279db6c1fdee25076c3c6f0626251bad57b69dc6; candidate 2d695dc885cba6a2dce71e3f72a9a2501ff6fc41; tests/presentation-shadow-coverage.test.js 63e7c6abb818bb7ec6a2f6e4c2d77cf33ae19d83. Isolated exact source and test files with minimal ESM package marker, Node 24.11.1 Linux x86_64: baseline 3/4 (expected filter/map allocation regression), candidate 4/4 twice, zero skips/cancellations. 20,000 deepStrictEqual matched output comparisons on deterministic generated rosters across quality, venue, mobile, active, performance, eliminated, invalid-coordinate and sparse cases.

Measured CPU wall time for 500,000 calls per sample, 7 paired samples alternating order after 2 warmups per mode, 256 prebuilt two-player rosters, same Node process and result consumption: cinema median 133.735413 -> 57.089473 ms; high median 52.283765 -> 29.676451 ms. These are isolated helper CPU timings, not native FPS/GPU or full render savings. Native unchanged-quality camera/lighting and full build qualification remain open.

Raw log SHA256:
- baseline.log fd7766f756cd697b45a99dc7ac7c51303ada2cfe22873ce72be15a0d8df9ce90
- candidate.log 11ac5fe32bf224a37372215f859a69cd19ead3bc0841ad9d1a2b608aa7d7f1ea
- candidate-repeat.log 3e21dd5f3b245e0b496aa08fc929b842c1e6d0383eac93e431138f5bd15294ff
- compare.mjs d19fb987dc22923f64d9027d5ac0f51270597c4c97b272ab8d218f107758a7c5
- compare.log ed2289a56d670abe6921afa99ce123a47abb56a98fafdf56d08cd5f67b3c442c

D01 single build owner: detached coordinator handoff; recheck main, rerun affected tests and use single serialized integration. Rollback ordinary scoped revert; preserve prior history. No remote ref, provider settings or billing changes. Raw evidence capsule FRWF2-P01-shadow-coverage-evidence.zip.

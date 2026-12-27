# P01/R06 — Recycle opt-in frame-phase diagnostic buckets (2026-12-27)

Trusted base cf2b7c3db7512381d1797d9485b58d5f0c9cf326, tree 0996a126ce47f3594662554857cf453a6b20f9af. The actual src/main.js call site (blob 2c7300deab9135b8a3013bcc31eb1a7fb88a4d90) calls framePhases.frame() during valid opted-in frame measurement. On a full 180-frame rolling window the old helper shifts the array and constructs fresh records every frame. In a controlled 540-frame steady-state regression the baseline recorded 540 shift calls and 540 bucket constructions; candidate records zero of each. Rotate and reuse the evicted phase record; retain original capture reset, sample counts, rolling means/p95, incomplete diagnostics and operation behavior. No resolution, visual quality, timing authority or shared call-site changes.

Exact local Git blob IDs: old src/frame-phase-timing.js 9e9b85fbefd66b1278a1d12fe2ff7de363d93e61; candidate 260d4f46e34594a28a36fe2c4a853fbeaee8a634; new tests/presentation-frame-window.test.js 5c651cc27c1b5ad63712d77e1f912545c769fbf7. Node 24.11.1, Linux x64, isolated ESM source/test fixture. Expanded baseline 5/6, candidate 6/6 twice, no skips/cancellations. Independent rolling reference comparisons across window sizes 1, 2, 17, 180, repeated wraparound, reset, detached summaries, unavailable measurements, zero durations. No full checkout or existing full test-suite execution.

Seven paired runs alternating execution order after two paired warmups, 1,000,000 measured record/frame iterations per sample with two phase measurements, exact final summaries equal. Baseline median 330.410317 ms; candidate median 108.352904 ms. Isolated diagnostic CPU wall time only, not browser FPS, GPU time, native gameplay, or actual frame-time savings.

Raw evidence SHA-256:
- baseline.log 8930de08e65957e6c121457220cdfed1d69b649d3b4108d37f7c9d5d5a730683
- candidate.log 4d38448d5256cc31c49e2fecec52f7cd8d6f86c2ee2b1d12b98006ae7be5b30e
- candidate-repeat.log 65bf63d6f37bc56cddf7275870d15e99778d17ffb1000060d810090e91314dc2
- compare.mjs 7c6b8b4dbd73f59298e3a3868bb1c62e57324952fc3eb284bfed31d7367ac6bd
- compare.log 04cdb74af82a3bd2ff847f3b9e1218508b3abe93645bf7660908acc1c14d1ad2

D01 single-build-owner hold: detached handoff only. Coordinator rechecks exact latest main, full ownership gate, existing tests/frame-phase-timing.test.js and other affected tests, then coordinates integration. Rollback isolated ordinary revert. Native/browser/GPU/full-build/current provider capacity, logs and served identity remain unqualified. No remote refs, provider settings or resources changed.

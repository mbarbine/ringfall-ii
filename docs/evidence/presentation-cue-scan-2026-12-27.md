# P01 — Single-pass recorded cinematic cue selection (2026-12-27)

Trusted main 72e7d44e3b079f043906f3372da3c5f914c0d15d, tree 208b45b4e851c7396df023b2f492ce2ee74feb12; ownership policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. Simulation source caps recorded events at 24. Existing exchangeCinema performs independent reverse searches, revisiting the same record(s). Resolve both selectors in one reverse traversal; preserve original selection by array order, time window, contact precedence, original cue values and graphics quality. No new state or simulation/interface changes.

Exact source/test blobs:
- Baseline src/exchange-cinema.js e030841efd29df9c885c1e7ca029da6318f7918f
- Candidate src/exchange-cinema.js 7cfad60d942af75d5fbfc1ede883c01e55c5a4da
- Existing tests/exchange-cinema.test.js b59b1acf2a98c9b438e0b17ec31aa7ff0dd5b38f
- Existing tests/presentation-slam-camera-release.test.js 1e33db82eaaa8ee971200a04d1ffb4af43aff6a1
- New tests/presentation-cue-scan.test.js 0223d26919ec4c45cdfa237827fa0b3bca7a24ce

Linux x86_64, Intel Xeon Platinum 8573C, Node 24.11.1. Exact isolated source and tests; node --test --test-concurrency=1 tests/*.test.js. Expanded baseline 12/14: full history reads 48 not 24, same-event selectors read 2 not 1. Candidate 14/14 twice, no failures/skips. Two independent benchmark executions each compared 6000 complete cue objects exactly equal. 150000 calls per sample, nine paired samples per workload, alternating order after warmup; actual Node wall-time, not native game CPU/GPU or FPS. First implementation was rejected after outcome-only and split regressions; final version checks event eligibility before age. Final median ms (baseline -> candidate), run 1 / run 2:
- no matching cue: 224.922 -> 132.150 / 250.622 -> 148.728
- newest outcome only: 138.635 -> 128.572 / 203.564 -> 155.982
- both on newest: 74.334 -> 61.585 / 73.225 -> 63.802
- separate records: 130.554 -> 92.426 / 106.358 -> 99.659

Timing is variable on shared CPU; no end-to-end performance or savings claim. No full checkout, native visual qualification, provider or live serving claim.

Raw SHA-256:
- baseline.log ea281bb9c179cef19a483086464dd96b503687c75e2995b0a3c8899a21a77493
- candidate.log ec0706611981134d3a1f02f79e309fb4f6b8fba847b2ed5a34b27c972b101d12
- candidate-repeat.log 8f4e533f8eb700014e81fd3599ed72c0540bbb10f60bb2e77a60b31d0778ec8f
- compare.log 39f1f17542dca67ded199a7640a77b2211507363c1f72e6dbf061df9735da8b9
- compare-repeat.log ef1576b3a01ac5be6c3dbf84528892c5fccf7b3d528878094b97c35e614b04b5
- first-attempt-compare.log dabf06581c414d83f238682dff90b0bd45676a3991f66075d3c36502a801877c
- compare-cues.mjs c798f7770871c3879d6f83ec5c7324e7deab45527a48f3bdf6ee89ee8e2d1a67

Private evidence capsule FRWF2-P01-cue-scan-evidence.zip. Coordinator integrates after latest-main reconciliation; no independent ref updates while D01 remains active. Rollback scoped revert of source/test, retaining evidence and other history.

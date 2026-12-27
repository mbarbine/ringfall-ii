# P03 — Stable over-the-shoulder framing for coincident actors (2026-12-27)

Trusted main 3b0e6c60b832f68ebfc117940aba943d9ed100fc, tree cab6d87f5f96217d25d7f20f627cb5c88f386c72. The exact match-cinema source yielded a zero forward vector and collapsed both authored camera offsets when two finite actor positions coincide. This was reproduced with ordinary coordinate records, not observed in a live match. Use the positive X ring axis solely at exact zero distance, retaining the existing back, side, height and target parameters. No authority, motion, timeline, visual quality, accessibility or shared-entrypoint change. The canonical fallback direction is an explicit presentation choice; no inferred fighter facing.

Exact isolated source/test blobs:
- baseline src/match-cinema.js 91486d844067635f8bf662b8b2e307c14f124045
- candidate src/match-cinema.js f1a18f8198f1c58cb12c828fc13d7b0618231425
- unchanged tests/match-cinema.test.js 2f3dfa5263c0969fe9cfbc252d3b120f207bbdbd
- new tests/presentation-ots-overlap.test.js de788ad75d3647358ca409cffbc4ddd12010da2e

Node 24.11.1 Linux x86_64, isolated exact module and test files: node --test --test-concurrency=1 tests/*.test.js. Expanded baseline 6/8 (two overlap failures), candidate 8/8 twice, zero skipped/cancelled. Independent comparison: 9261 exact identical outputs for noncoincident positions, seven directions including a very short sightline, three lens configurations. No native camera review, full build or GPU/FPS claim.

Raw SHA256:
- baseline.log b6e7a758b3a3d56ec75d1d62139db6a51393ff2df443665a3ba45c4bfd6f401a
- candidate.log b6e8c04954cd217372c097438d6d3d0744b78286ba958b2f7b19ddb96572cf6f
- candidate-repeat.log 5c156fdd9499cc4c8d9563db6fe82382eee5c0389fd040111d0c521329f9b113
- compare.mjs f018be3845ba9ea8b525e0892c17d134965952e87ed81da3ae4bd71cab7c2a80
- compare.log 3771e0b54c37464c0b48cfad1cc7b9f8e7860585460e404cf09132e097cd814c

D01 single build owner remains active. Coordinator reconciles current main and reruns affected tests before integration. Rollback by ordinary scoped revert; retain evidence and concurrent history. Private evidence capsule FRWF2-P03-ots-overlap-evidence.zip. No provider mutation or independent ref advancement.

# P03 — Finite recorded impact accents (December 27, 2026)

Trusted base 51fa0e069de04705be5b8952ba285dc923166534, tree 1763f5188d02b002f689b352962d274263fc3e1d, policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. Independent of pending P01 cue traversal candidate a07d87622bd4912e166a13c1811622ce08679222; no overlapping paths.

Reproduction: a confirmed, current recorded hit with malformed optional landingForce or impulse produced NaN force and pulse in impactAccent. Validate optional force metadata as finite numbers, preferring landingForce then impulse then the existing 0.65 default. This is a presentation-only boundary guard, not evidence that the live simulation currently emits malformed force. No change to recorded contact eligibility, valid force clamp, pulse waveform, deck response, move data, selected quality, camera, assets, input or authority.

Exact tested blob identities:
- src/impact-accent.js baseline 56588af3fb155b0b8f8944e1acc851b74faa1c0e
- src/impact-accent.js candidate cd5b410d427f5f74e8a6f6d4636ca224577b73f8
- tests/presentation-impact-finite.test.js af43946749acf90d2be16692ef4b91451a6a50d3

Linux x86_64 Node 24.11.1, exact-source isolated fixture. node --test --test-concurrency=1 tests/*.test.js: matched baseline 3/5 (two reproduced NaN failures), candidate 5/5 twice, no skips/cancellations. Independent comparison script verified 43,680 exact baseline/candidate results across finite/absent force inputs: 10,920 accent and 32,760 deck gain comparisons, including age boundaries and zones. No native gameplay, GPU measurements, existing full registry integration suite or full application build executed.

Raw SHA256:
- baseline.log 78a0737044a32d3f6aa3c4442d0e743d35f91a56c604b8873a399dd50d05263d
- candidate.log 5538c4626faef242b15d9278966e573bc744b15cc9d906680d9473528135aa0d
- candidate-repeat.log 3203fefc4a63f8be4f7dba0ae83a1b12b8ff84df418952598e7b3c09d92d8aae
- compare-cues.mjs 5ec1d46abeeb80eab8f6d348eb7a4d53efa383b17d055aace786ebfc49dfeee6
- compare.log 05ecd4c0cc6b8798b4b0cb72cbe208fe47b7f3c4273f05e2014cf5a95b0dacbb

Rollback: restore baseline source and remove new test via ordinary scoped revert; preserve evidence and concurrent history. Coordinator controls integration while D01 remains active. No remote ref, provider configuration or resource changes.

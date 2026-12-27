# P01/P03 — Two-seat cinematic pose scan (December 27, 2026)

Trusted base d28dd91f54bf8f97e6b33e9718ac30a6faca58c4, tree 8569a919668e7d44ff0beafd6361d360b08422b5, policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. The function admits exactly two fighters, but repeatedly scans their modes and filters an attack array. Read the two pose modes once, preserve first-seat choice, paired attack exclusion, active lifts, mobile/exterior framing, event window and all cue values. No asset, graphics setting, authority or shared interface changes.

Exact baseline source 7cfad60d942af75d5fbfc1ede883c01e55c5a4da; candidate 84ce4fa5cbe453d6acade0ed78f25fbfcd46ee27. New test 8a037da9be5d2d6a0a5872dd1ec31a2bd12d662c. Unchanged tests exchange-cinema b59b1acf2a98c9b438e0b17ec31aa7ff0dd5b38f, presentation-slam-camera-release 1e33db82eaaa8ee971200a04d1ffb4af43aff6a1, presentation-cue-scan 0223d26919ec4c45cdfa237827fa0b3bca7a24ce.

Linux x86_64, Intel Xeon Platinum 8573C, Node 24.11.1. Isolated exact-source ESM fixture, node --test --test-concurrency=1 tests/*.test.js. Expanded baseline 15/17: 18 mode reads instead of 2, one filtered list instead of zero. Candidate 17/17 twice, no skipped/cancelled tests. Two independent comparisons each verified 182520 exact cue outputs over mode combinations, event scenarios, time, phone and venue inputs. Nine paired 250000-call samples per workload, alternating run order after warmup. Median ms baseline -> candidate, first/repeat: ordinary 172.389 -> 131.569 / 235.942 -> 138.261; simultaneous 166.980 -> 128.301 / 172.291 -> 130.703; mixed 134.616 -> 98.534 / 134.038 -> 99.540. Shared CPU variation; helper wall time only, not native FPS, device or GPU qualification.

Raw evidence SHA256:
- baseline.log 9b22a95b6f811356c2769110be98e1e4251fe51969e97346f33c15843f540292
- candidate.log 6da087c110b89a86314a668a0ffa3651d5961c90109bae196eda24d411eb3845
- candidate-repeat.log 634b646e329968ac89f0d2cdbab879bc08e19fa4ef5f8f9e46099ab1ad030051
- compare.log f3e1633c62924e88d5cfc835b2eaaf5d3cbaaa5c12834a451c406e31b4779836
- compare-repeat.log 3d2b3b043d07b89573ab429c5f142b4ac0fff88eb1bd3528b8a9685a70c74ed4
- compare.mjs 2f2ff1392193322d442cfa796b5687e34aa9216cea105201dbaddfea4ee4d529

Separate from earlier staged frame window candidate 19765c0dd33bee2c06cf82bd5590fb7608c88172. Coordinator integrates both after reconciliation and affected tests; no branch or main updates during D01. Rollback scoped source revert; retain evidence. No complete checkout, full build, native nine-situation acceptance, provider logs, namespace capacity or served version proof. Raw evidence capsule accompanies specialist run.

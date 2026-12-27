# Replay analysis post-merge fixture portability — 2026-12-27 UTC

Work package A02, intelligence-owned regression and evidence only. PR #153 merged at e71aeea366039bb8e3ee0d5b1647727c0b923899. The coordinator has already applied the previously tested private dataset fixture change (tests/refinement.test.js c2a2752a00f6abce666bd008ef19e05d82553e5b). Do not duplicate that change. Current main base 82f32cd1dd59943c33256897ce8872e9911114d8; AI 82f32cd1dd59943c33256897ce8872e9911114d8; integrated 82f32cd1dd59943c33256897ce8872e9911114d8. No runtime, privacy rule, provider configuration or shared ownership changes.

Reproduction: with the shared fixture fixed, the existing exposed-output-directory test creates mode 0755 via mkdir. A restrictive 077 umask instead creates mode 0700, so the supposedly exposed directory is private and the CLI correctly accepts it; the test fails. Explicitly chmod the controlled test directory to 0755 after creation. This is fixture-only and does not relax the actual privacy boundary.

Actual supported Node v24.11.1 (Playwright bundled executable), isolated exact-source harness, real Ed25519, SQLite, subprocess and filesystem tests. Command under each indicated umask: node --test --test-concurrency=1 tests/refinement-replay-admission.test.js tests/refinement.test.js.

- Original merged fixture with shared correction, umask 077: 22/23, one reproduced failure, duration 1848.57122 ms.
- Corrected fixture, umask 022: 23/23, zero failures/skips/cancellations/TODOs, duration 1676.433008 ms.
- Corrected fixture, umask 077: 23/23, zero failures/skips/cancellations/TODOs, duration 1461.264794 ms.

Changed source identity: tests/refinement-replay-admission.test.js baseline dae3130f5112343615ec2ac4d2dd37ac942849fb; tested replacement 6cb760300dc1e5dc82185a1a3b3bd32a0d85cf6c. Remaining exact dependency identities:
- tools/refinement-replay-admission.mjs adf995c5e0c2480bf2ff4d4e071b5cb78d3ea645
- tools/refinement-cycle.mjs 746f85cba4790c04514894dae6e1199b03afd140
- tests/refinement.test.js c2a2752a00f6abce666bd008ef19e05d82553e5b
- tools/refinement-cohorts.mjs 97b5d3f5a6060fb5c7e68ddbf0609ee76cf376c1
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- src/telemetry-analysis.js ad8973cfb2bf9f61a801a44adc11b0cffad12924

Raw log SHA-256:
- baseline-077.log 95b90817188507ce16a6af5f630e0be330d1fe1503cd39de31fab0ce1fdbe347
- corrected-022.log 3807a35112beeefea9bce88a98626ec13a5ff4efeaefb8ee2536ded47e099238
- corrected-077.log 450427c44b6e9d56c38851685656165ffed267414aee5178b30bf34af5101e9d

The full repository build, native gameplay, live consent/withdrawal, physical retention, production deployment and F00–F10 acceptance were not executed by this scoped pass. Preserve private original-deadline deletion and all historical gates. No external expenditure or model promotion. Rollback by ordinary reviewed test-only source revert, not history rewrite or restoring expired evidence.

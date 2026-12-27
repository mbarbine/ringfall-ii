# A01/R03–R04 — native Git environment parity, December 27, 2026

Trusted main 8258a3ddfb0d4a1d94d0be63ec45000711e22184, tree 26716bdca4904c88e414b9a37d42f185857899ec. Intelligence branch bc20085270720141dce1fb068d3beff16ee2f92b is an ancestor, 74 commits behind, zero unique commits; preserved. PR #154 merged; recovery ref e9026977f06943f228480c83b68b5797aaef08b4. D01 remains active. Main Workers Builds check 161285749836 completed success. Candidate not built, served revision unverified.

The native child already receives a bounded environment, but its parent Git integrity checks inherited ambient Git ref-namespace overrides. Controlled real Git fixtures show GIT_REPLACE_REF_BASE can conceal active replacement refs before a claim and can hide child-created replacement refs at postflight, falsely passing identity. Use the same existing bounded nativeEvaluationEnv for the shared checkout guard's Git subprocesses; retain no-replace-objects, raw tracked source hashes and the existing settlement behavior. A separate ambient configuration override compatibility control passed both versions. No claim of protection from a hostile same-user mutator, PATH replacement, ignored dependencies, local Git config or all native build inputs. No provider, runtime, package or lockfile change.

Node 24.11.1 (installed Playwright driver), SQLite 3.50.4, Git 2.47.3, Linux x64, umask 077. Fifteen exact source/test inputs recovered from the prior private fixture capsule and independently verified against the complete nontruncated main tree; package/lock and trusted policy pins also match. Minimal ESM fixture manifest, not a full locked checkout. Matched command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Baseline 97/99: missing expected rejection and false identityPreserved=true. Candidate 99/99 twice, zero failures/skips/cancellations/TODOs. Durations 6208.722257, 6152.302157, 8003.416855 ms respectively.
Raw TAP SHA256:
- baseline b1fb37255df6f77f9e533b6f13f217b599d0b947153ba8408ad3a87a2cea65e7
- candidate 307d3a8776f23ba196a677c740a68692afb49773cdc76f46724514b68be1551e
- repeat fb0a697fc6ebd8391e53caaf20eeb0a489c54f6d0a9c2b175a1433ff6c2687d9

Exact source/test Git blobs (base -> candidate):
- tools/refinement-runner.mjs d8f9354a58750be1974cf5d705d9fec67419be01 -> e61812d6461628da912989ecfca6124fa02506e4
- tests/refinement-runner-isolation.test.js 51131a1b376dcd99e448e0fb555f0eaee0b23509 -> 7d20c0e7a54cf97f6741dca6c7518205d420e86e

Trusted ownership ecc69367ef31207291a6d058d0ba96bc7d1d3485; package ac117fb72594e323c1e29337191ca2848ed9accb and lock 52d1157dfcc367b62a9bea0b719d01c87103e583 unchanged. No full native checkout or provider/serving qualification; 173 native shards/2760 actual bouts, independent holdout, all-seat consent, physical expiry and release acceptance remain open. No new paid resources, player data or promotion. Coordinator to serialize integration after reconciling exact main and rerunning affected tests; rollback isolated revert, preserve original evidence.

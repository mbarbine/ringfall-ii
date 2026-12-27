# A01/R03–R04 — native child environment parity, December 27, 2026

Trusted main cf2b7c3db7512381d1797d9485b58d5f0c9cf326, tree 0996a126ce47f3594662554857cf453a6b20f9af; intelligence ref bc20085270720141dce1fb068d3beff16ee2f92b is ancestor-only (63 behind, zero unique commits). Recovery ref e9026977f06943f228480c83b68b5797aaef08b4; PR #154 merged, D01 remains active. Main Workers Builds check 161234738795 succeeded, not candidate or serving evidence.

The baseline runner and legacy local reciprocal dispatcher inherited ambient environment, unlike the signed provider runner. Two matched controlled subprocesses reproduced rejection of the unintended child environment (synthetic sentinel, NODE_OPTIONS/NODE_PATH, locale/time zone). Use the same bounded child environment as the signed provider runner (PATH, LANG=C, TZ=UTC, Windows SystemRoot when present), retaining FRWF_DEPLOY_LOCK=held only for the baseline runner. Do not alter provider authority, scheduler lease/receipt handling, seed matrix, gameplay or deployment scripts. A preload fixture also exercises a pinned failing harness and expects its real exit 7. The bundled Node 24.11.1 binary ignored NODE_OPTIONS --require in a direct diagnostic; preload bypass was not reproduced on this binary. The actual reproduced regression is ambient environment inheritance; no actual credentials were used or logged. This does not attest the parent process, PATH/Git configuration, native dependencies or external runner integrity.

Actual Linux x64, Node 24.11.1 (installed Playwright driver), SQLite 3.50.4, Git 2.47.3, umask 077. Exact 15 original source/test blob pins matched the current main tree; minimal ESM test manifest, not a locked production install. Matched command node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Baseline 93/95: two failures. Candidate 95/95 twice, zero skips/cancellations/TODOs. Diagnostic first pass reproduced 1/95 failures, corrected 95/95 twice; retained separately. Raw matched log SHA256 baseline edccbd6f4472f321e6c6af1dfc71ada30f0bca4b2638f71af8d6f52f71bf98cc, candidate c024f9731f8be5c696c85d010ecb5006196124c49d5946443b5af97308a5d826, repeat a7d3915154f8caf08eba44cc3040f5bf68f3405b468c62caa5e97b9b700923bf.

Exact changed blobs (base -> candidate):
- tools/refinement-runner.mjs e6af877d6735d998bcf056f1b98565a0772cbf5f -> d2876599a5b69552b3abffdbbd0b9adbd6772a36
- tools/refinement-proxy-dispatch.mjs 802e7ec03f6f4a177d3f1c7a81ff08553360b2fc -> 6ba9ea95dba75559ab2a322f0848edacbe1a9eb8
- tests/refinement-runner-isolation.test.js 6a5c265cf7a45ab416014d8a149df253d4bdbbaf -> 041b02f26efe616bf6e92f731d5c967f6c34683a
- tests/refinement-proxy-dispatch.test.js b286a012b3804912d7a6e3ac6b541f0dbde4206a -> cdcca009353ea0948a77d299a6134f97878d9c9b

Unchanged source/test inputs:
- tools/refinement-ledger.mjs 68fe33ca3e5b785eb4ca2cedbfc360ab4d1c0e28
- tools/refinement-provider-dispatch.mjs 557d12e66e933e9aab40f8d61d0968ed4ae228cb
- tools/refinement-proxy-export.mjs f31765cdbc1d81aff2cc211594463299acdf9beb
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- src/cpu-personalities.js 627c53bc49189ec30ab6cb86cb865ec04071b5c5
- src/match-telemetry.js b389575e37f8727d1836a9095c7b53de1c51cd8e
- src/proxy-evidence.js 66c121515bd6c43a510bd6d1b67a8b7fbd6077cf
- tests/refinement-ledger-private-state.test.js d5f28fbb7cff24f774fe90da5bcb0c16c4e4b091
- tests/refinement-native-authority.test.js 70d1f9a9251dffc2ec1ddc0e5282f70ddcabd85e
- tests/refinement-proxy-ledger-isolation.test.js 5800366bc5e2e3288fc56e72693b983379a4e24c
Package and lock unchanged: ac117fb72594e323c1e29337191ca2848ed9accb / 52d1157dfcc367b62a9bea0b719d01c87103e583. Provider-runner source read-only 355bbca7b43b340e50afa43046bfb468d253e061; signed provider suite not rerun in this isolated corpus.

Scope review: trusted policy ecc69367ef31207291a6d058d0ba96bc7d1d3485; five intelligence paths, no frozen/shared files. Complete recursive tree review and detached handoff only; no CLI ownership check on a full checkout, no remote ref update or independent provider build. Prior full native checkout unavailable; no new repeated clone attempt without changed access. Native 173 shards/2760 bouts, actual consent, independent holdout, full locked build, production serving and release acceptance remain open. Coordinator alone serializes integration. Rollback: reviewed isolated revert of the two source changes/tests/evidence commit, retain historical receipts. No paid resources, promotion, or player data.

# Replay analysis admission and private receipt publication — 2026-12-27 UTC

Work package A02 (intelligence). Initial reviewed main dfa71f0afa65f66cb06280021652117204df7b0d; refreshed main 093bb0f12cbb0b4e0dea4790578bffb0e5ae4c5c; prior AI da88e67ddc9307d46bb4bb13ad7a7dbaf79e28fe; shared integration 093bb0f12cbb0b4e0dea4790578bffb0e5ae4c5c. Exact Git blob identity checked for all ten baseline dependencies and tests. Intelligence-owned source, tests and evidence are staged; no shared package, runtime, provider or archived-rule change.

## Required coordinator handoff before main integration

The base ownership policy resolves tests/refinement.test.js to coordinator (the intelligence tests/refinement- prefix does not match this filename). Do not integrate the new stricter CLI without the tested one-line fixture correction. The coordinator must apply this exact edit and verify the resulting blob, or grant explicit ownership first:

```diff
-  writeFileSync(input,JSON.stringify(dataset(cohort(20))));
+  writeFileSync(input,JSON.stringify(dataset(cohort(20))),{mode:0o600});
```

Original shared test blob 01ec38f778a6cc5f9c6347cbce288b6c8cd00fc4; exact executed replacement c2a2752a00f6abce666bd008ef19e05d82553e5b, already uploaded as a Git blob and retained in the private archive. The AI workstream tree deliberately leaves the coordinator-owned test unchanged. The 23/23 result below is the candidate including that shared fixture correction, not a claim that the staged tree alone passes the full combined suite. Require coordinator integration with the shared correction before main. Do not weaken the privacy rule to make the old unsafe fixture pass.

## Reproduction and corrected behavior

The previous admission boundary accepted alternate base64url encodings of the same signature and a regressed/invalid final analysis clock. The old CLI also accepted group-readable datasets, followed symlinks and could publish aggregate output inside the checkout. The corrected boundary validates canonical signature encoding and the final clock. The CLI shares a nonregressing observed clock across analysis and publication; bounds actual reads with nonblocking, no-follow file opens; requires private external directories and a private singly linked regular dataset; bounds public key input; and stages only minimized aggregate output before exclusive publication. A deadline or clock failure observed at the final checks removes the newly published receipt and staging data. The late-publication baseline fails because the original CLI lacks the callable cycle API; this does not directly reproduce a timing-specific failure on the original CLI. This is local trusted POSIX filesystem handling, not guaranteed physical deletion under process death, hostile directory owners, backups or unobserved clock changes. Use mode 0700 private directories, mode 0600 dataset files, and continue original nonrenewing 12-hour raw-data deletion. Public verification keys need not be secret. No raw input or player identifiers are retained in this test evidence.

Actual Node v24.11.1 (Playwright bundled executable), real SQLite, Ed25519, filesystem and subprocess tests in an isolated exact-source harness, with synthetic consent/replay records and controlled native-runner fixture. Command: node --test --test-concurrency=1 tests/refinement-replay-admission.test.js tests/refinement.test.js. Expanded original source: 17/23, six failing new cases; corrected: 23/23 (1554.967697 ms); independent repeat node --test tests/refinement-replay-admission.test.js tests/refinement.test.js: 23/23 (1127.297241 ms). No failures, cancellations, skips or TODOs in either corrected run. Both fixture dataset writes use mode 0600 in tested candidate. New tests also reject a multiply linked dataset, FIFOs, public output directories and late clock rollback; preserve prior receipts; confirm private output mode and aggregate-only evidence. The baseline first-failure assertions do not independently demonstrate all later subcases.

Exact tested changed Git blobs:
- tools/refinement-replay-admission.mjs adf995c5e0c2480bf2ff4d4e071b5cb78d3ea645
- tools/refinement-cycle.mjs 746f85cba4790c04514894dae6e1199b03afd140
- tests/refinement-replay-admission.test.js dae3130f5112343615ec2ac4d2dd37ac942849fb
- tests/refinement.test.js c2a2752a00f6abce666bd008ef19e05d82553e5b (coordinator-only handoff; not modified on AI branch)

Original and unchanged dependency Git blobs:
- tools/refinement-replay-admission.mjs e8c0093c1bedf0b56bca684fca34815172f861ae
- tools/refinement-cycle.mjs 0aece20f099f8380088d0fa77d4ba6f79d1b88e7
- tests/refinement-replay-admission.test.js 4339f453aafd144504efd21327fae8243381e464
- tests/refinement.test.js 01ec38f778a6cc5f9c6347cbce288b6c8cd00fc4
- tools/refinement-cohorts.mjs 97b5d3f5a6060fb5c7e68ddbf0609ee76cf376c1
- tools/refinement-ledger.mjs e5c67346185c94755e02070f63d65526ce10dc33
- tools/refinement-runner.mjs 19147c33deb86069be07c48d187650120cfd3e72
- tools/refinement-schedule.mjs 9e9e30bccf53548a2d139445c3fbd79e403ffa68
- src/cpu-difficulty-table.js e1abd8a5369cfa541ce583d6f44a123e0b429752
- src/telemetry-analysis.js ad8973cfb2bf9f61a801a44adc11b0cffad12924

Raw log SHA-256: baseline.log fecf7a4f45ec2bad42619ea1b3e6ab9d363b4ebcf45d1dfe7a16cc9ebe2af000; corrected.log fc36c880a66478a5d7036d4ea71fa4d1c43b899a5159ea56bcf946f669dfdd78; repeat.log 5b520b0d13dd0172651407ef72b57525bed4d21eeb542f88fc52f0eb7855816d. Private archive FRWF2-AI-Analysis-Privacy-Evidence.zip (45426 bytes, 20 files) SHA-256 27364af0ef96b231ec62e58fe34a94d9b3f6a97330e2084ecfbf940982c457cb; ZIP integrity verified; exact source/tests/originals/logs, no actual private player records or keys. Use an ordinary reviewed source revert of this batch for rollback; do not restore expired data, weaken consent verification or move existing branch/tag history.

Not executed: complete authorized checkout (local git ls-remote DNS resolution failed), full project build, actual native bouts, live consent/withdrawal or physical purge, browser/device/soak, hosted execution and release acceptance. No automatic model promotion or external spending. No tag or production release created by this batch.

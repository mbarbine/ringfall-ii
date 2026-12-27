# Build efficiency and diagnostics

Fleet standard adopted December 27, 2026. Fetch exact main before editing; preserve unique commits, no force pushes. Keep local baselines current without advancing remote preview refs for unchanged status checks. During the build incident the coordinator alone updates the single integrated recovery branch and coordinates provider builds. Use a new remote build only for an intended candidate; do not create competing preview environments or waste minutes on blind retries.

```sh
git fetch origin main
node scripts/build-observe.mjs compare --base "$(git rev-parse origin/main)" --head "$(git rev-parse HEAD)"
node --test tests/build-observe.test.mjs
node scripts/build-observe.mjs run --stage build --log-level debug --receipt /private/new-receipt.json -- npm run build
```

Comparison requires complete Git ancestry; observations never write refs or establish artifact reuse. Identical trees alone are insufficient: exact commit-derived metadata, locked dependencies, toolchain, target/config, environment, required gate receipts and digests must match. Keep full release/native/browser/quality acceptance separate from stage success.

The wrapper preserves child exit status and measures duration. `--log-level quiet|info|debug` controls wrapper verbosity; debug adds Node/platform/architecture without argument or environment dumps. Child logs are still visible and are not automatically redacted. `--receipt` reserves a new owner-only JSON file in a trusted existing directory, without raw logs, arguments or credentials. No automatic retry, deployment or remote ref write. Keep existing timeouts and locks.

Game acceptance workflow now triggers automatic validation for main pushes and PRs (rather than duplicate branch push and PR runs), supports manual branch checks, cancels superseded validation per ref, prefers cached locked npm downloads, and emits timed install/test/rooms/browser stage markers. Optional repository variable BUILD_LOG_LEVEL selects quiet/info/debug, default info. Retain the same tests, Node parity, browser shards, art/archive gates and evidence. Both existing Actions workflows were manually disabled when audited; do not enable them without coordinated resource review. Cloudflare build settings, namespace ownership and provider budget are not changed by this patch. Preserve the existing incident and last green rollback reference.

Shared tool and tests passed 10/10 twice on Node 24.11.1 with real Git histories and child processes; no full application build or provider deployment. Log SHA256: 460dda08820ebc9d42b119570e917d6d4ffbb2648511525420d3050422d2b35f and 5e15470896a4b6f7b5b6ac09c1105cacf06935fabc368cb221580429284d5541.

## Optional bounded validation stages

For noninteractive install, compile, lint and test commands, use an explicit stage budget only where measured duration and the release contract support it.

```sh
node scripts/build-observe.mjs run --stage build --log-level debug \
  --timeout-ms 900000 --grace-ms 5000 \
  --receipt /private/new-build-receipt.json -- npm run build
```

- `--timeout-ms N`: opt-in, integer 1..86400000 milliseconds. Unset by default. A timeout reports exit 124 even if the child handles SIGTERM and exits zero.
- `--grace-ms N`: integer 1..30000 milliseconds, default 5000; allow orderly exit after cancellation, then escalate to SIGKILL where supported.
- Explicit SIGINT/SIGTERM interruption records exit 130/143 respectively. Ordinary child exit codes and missing-command exit 127 are preserved.
- The receipt and stage summary distinguish completed, timeout, interrupted, child-signal and spawn-error outcomes. A canceled or timed-out stage is failed, never accepted. The wrapper forwards cancellation to its own POSIX process group; descendants that detach into another session are outside that boundary. Windows cancellation is direct-child only. Kernel-level or permission failures can still prevent cleanup; do not claim universal process-tree termination. This wrapper is intended for noninteractive build commands, not services that deliberately daemonize.
- Never configure an automatic deadline on an active provider upload, migration, destructive operation or production activation just to save minutes. Use provider-aware cancellation policy and exact deployment receipts for those stages. No retries or provider mutations are introduced.

The standard FRWF2 test runner now treats tests/build-observe.test.mjs as mandatory; a missing or failing suite blocks the subsequent fight-card checks. No separate duplicate workflow is added.

Exact Node 24.11.1 Linux isolated comparison: baseline 17/24, candidate 24/24 twice, zero skipped/canceled. Observer-only baseline 11/16, candidate 16/16 twice. Real subprocesses, POSIX group cancellation, private receipts, Git ancestry and fixture test-runner boundaries exercised. Full application build, native gameplay and hosted savings are not established by these tests. Logs SHA-256 (combined): baseline a4103f2fbc43bac8c3bac70ec64ed7c3fb8a480d4eb513420ab72b6321fbc715; candidate 36e85763d9c572e390985cfd1945585022303a0ca30bb31ab246eee44dd11c55; repeat a47251bdcff8ea1a1eb25cf55349ec5e8a268be5f9eb2f489fa98be3908e67b3. Preserve the exact tested source and test blobs during fleet adoption.

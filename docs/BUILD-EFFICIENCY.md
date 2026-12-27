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

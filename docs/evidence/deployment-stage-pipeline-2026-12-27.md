# Build recovery: distinguish provider, local logging and lock failures — December 27, 2026

Integrated recovery candidate based on main `fe6b013788d1c441147facd1189e2e29c5e61f55`, tree `93f4c8fafb076eada895f44adca74fd318486cba`. All four inspected workstream branches contained zero unique unmerged commits before the candidate; preserve them without unnecessary preview-triggering ref updates. One recovery branch and one PR to main. No direct main mutation or provider configuration change.

## Reproduced defect and correction

Bash pipefail returns the rightmost nonzero pipeline status. The existing deployment wrapper treated this as the Wrangler upload exit, misclassifying a local tee failure and potentially discarding Wrangler's real provider error when both commands failed. Checkout-lock acquisition also omitted the structured failure stage.

Record both pipeline statuses immediately; report the actual upload and log-write outcomes independently. On dual failure preserve Wrangler's exit status, and never run confirmation after either failure. Record the lock stage without removing any existing lock or changing resource ownership. Keep deployment arguments, credentials isolation, acceptance, dry-run, full asset inventory, confirmation, and cleanup behavior intact. This is diagnostic and exit-status correctness, not proof of today's Cloudflare root cause or a fix for historical namespace quota error 10067.

## Actual execution

Node 24.11.1, Bash, isolated exact deployment script and regression source. Fixture processes replace npm, node stage subprocesses, Wrangler and the failed log sink; no installation, build, upload or provider credentials were used. Three new cases reproduced on the exact baseline, 14/17 passing. Corrected 17/17 passing, repeated 17/17, zero skipped/cancelled. Bash syntax check passed. Scope: wrapper stage diagnostics and process-boundary behavior only, not a complete application build or hosted deployment.

- Baseline source: `1b42374fe1523136164811b98692afe8dde48173`
- Baseline test: `37d35f12e6f7b2cd86593b5398c2fd9e2b564b43`
- Tested candidate source: `25f66b3b3040d1cb7aec02aae2bef56b3432658a`
- Tested regression: `24a8e1d4832c4f6eef16bc0a9fc5e9b7d0d5b948`
- Baseline log SHA-256: `63cb5c96644067a5521fcebec1ded94d4ed86f62a4cd9425c3893ec9497cd55d`
- Candidate log SHA-256: `b5efb519dd68bcb27089a9b580fecf585b1c2207d04777b5d3c91fd281151267`
- Repeat log SHA-256: `130e46bfc861f3feca8793128c4649ef55cc0ad4fa67ed48a9858ee5b3ea478f`

Retain the existing recovery plan, original graphics, all F00–F10 and native/production gates. Current provider failure logs and current namespace inventory are not available to this runner. Rollback: revert this isolated correction. Do not remove previews or namespaces solely from historical counts.

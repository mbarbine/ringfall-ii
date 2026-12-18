# Source qualification baseline

From a checkout with both commits available:

```sh
node tools/qualification-baseline.mjs \
  --baseline 9220a43c285ee1fe26ba65d15e81e83318392633 \
  --candidate "$(git rev-parse HEAD)" --guard
```

The baseline is the exact main revision immediately after PR #38. Archive the JSON output with the candidate's release evidence. This command does not write to the repository, contact production, run tests, or read uncommitted work.

The report inventories Git object IDs, modes and blob bytes for frozen replay authorities, replay runtime, remaining source/Worker modules, static assets and release inputs. It reports a whole-scope SHA-256 digest, per-group digests and counts, and added/modified/removed paths. A changed mode or heritage gitlink is a change even when other file bytes match. New snapshots are listed, not silently marked runtime-compatible.

`--guard` exits 1 when the candidate does not descend from the baseline, the baseline has no frozen replay objects, or an existing frozen object changed or disappeared. Invalid inputs and missing Git history exit 2. Fetch the required history from the same repository before running in a shallow checkout. If an intentional, reviewed archive change requires a baseline re-pin, keep both the prior and replacement reports with its review.

A passing source guard is not runtime, licensing, device, or production evidence. Run `npm run test:legacy`, the current rules tests, and the release verifier separately. Compare the actual serving Worker version to the candidate's Cloudflare build receipt and test the rendered build on real devices.

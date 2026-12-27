# D01-P02 / R01 — capacity and build-status evidence candidate

Trusted source base: `2330240de378df3fb636b395a4ed9650dd781626`, tree `c6456d41507050213d6a85eba7df93ebe3162888`. Presentation branch `66f9b3ea5cbcca858df7cbf049d001c3f60cf3f2` was an ancestor in the previous comparison. Exact current complete tree: 4,069 entries, nontruncated. No new file names found in the base; all five proposed paths resolve to presentation by the trusted policy `ecc69367ef31207291a6d058d0ba96bc7d1d3485` (tools/capture-, tests/edge-, docs/evidence/edge-); no exact override or frozen path. This is a local file-level review against the retrieved policy and tree, not an executed repository ownership CLI check or complete candidate Git tree review.

Baseline defects: the existing `tools/cloudflare-audit.mjs` blob `91ad1dff73c74ce911c404cd44fcd8b36bba3cdf` explicitly excludes quotas and Builds settings. The actual same-head GitHub latest-only observation showed failed check 161015537373; retrieving all runs additionally showed successful production check 161014763717. No existing capacity collector or build-status helper in the complete tree. The candidate implements two new dependency-free read-only components, so there is no claimed matched historical executable unit-test baseline. The incident build/check identifiers are used in a regression fixture, not native/provider execution.

- `tools/capture-cloudflare-capacity.mjs`: bounded GET-only account namespace scan, count and paging consistency, duplicate-ID rejection, response/timeout budgets, no raw names or credentials in the receipt, account-scoped fresh limit, verified projected allocation and reservation inputs, fail-closed recommendation. Limits are caller-supplied from independent provider evidence; no guessed account plan. Inventory is not atomic and cannot establish ownership or safe deletion. Recheck under a coordinator serialization mechanism immediately before actual provisioning.
- `tools/capture-cloudflare-build-status.mjs`: all-checks-only and complete-page verification, provider-metadata association by exact build and commit, distinct production/preview/unclassified outcomes, separate active deployment and served-content state. Caller must retrieve authoritative branch/environment and complete page provenance. No status inferred from a dashboard URL or check ordering.

Run in an authorized complete checkout using the repository-supported Node version (>=22.19, preferably matching actual provider):

```
node --test tests/edge-preview-capacity.test.js tests/edge-build-status.test.js
node tools/check-workstream.mjs --owner presentation --base FULL_MAIN_SHA --head FULL_CANDIDATE_SHA
```

Actual isolated execution here: Node 22.16.0 (below repository minimum), 32/32 pass, repeated; fixtures only, no network or provider mutation. No complete application build, native or Cloudflare qualification. The fixture package.json only supplies ESM metadata and is NOT part of the patch. No remote ref updates or release promotion.

Coordinator integration: reconcile with latest exact main, run full supported-runtime tests, connect helpers to the existing audit tool and deployment admission/receipt pipeline. Use Cloudflare's documented GET namespace inventory endpoint and Builds APIs; independently establish current effective namespace cap, actual allocation and pending reservations. Build metadata must come from verified provider records. Fetch every check-run page with `filter=all`. The existing coordinator owns CLI wiring, package scripts, deployment orchestration and all provider settings. No new paid resources or cleanup, no production resource sharing. Rollback: omit/revert these isolated new files and their separate coordinator wiring. No existing application or asset paths changed.

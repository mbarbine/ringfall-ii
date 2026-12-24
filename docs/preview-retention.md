<!-- docs/preview-retention.md -->
# Preview inventory and retained review plan

These tools address the observed FRWF2 Preview namespace-capacity blocker without changing Cloudflare, GitHub, application runtime, build settings or branches. They were included in runtime candidate `327f84cd` after isolated review and have not been run against a live account. The later selected compiler pin `41c21740` changes garment traversal and adds its fixtures; it does not change these retention tools or provide a new live inventory. The separate authenticated dashboard observations and engineering-preview deployment below do not constitute a live CLI inventory run.

The inventory uses bounded **GET requests only**. The offline planner returns `disposition: "retain"` for every resource. An exact historical match can receive `classification: "manual-review-candidate"`; that is a request for resource-specific review, never deletion permission. There is no apply command, deletion implementation, automatic retry, credential login or scheduling integration.

## Current retained engineering preview — December 24

`feat/unleashed-native-gpu-playable-arena`, formerly associated with merged PR #61, is the retained engineering-review branch associated with [PR #131](https://github.com/mbarbine/plathorm-FRWF-2/pull/131), which is now merged. Its expected-head, non-force update to `327f84cda9ba915b60ba54eb21bdee5303df5395` produced a successful engineering-preview deployment at **21:51:28 UTC / 16:51:28 EST**; the same five namespace IDs were observed before and after. The branch later advanced non-force to the `9b53dcfd` fixture/CSS follow-up, the earlier verified preview release at **22:40:12 UTC / 17:40:12 EST on December 24**. That later observation did not independently reread the namespace IDs; the earlier five-ID continuity receipt remains the resource evidence. Local `dd10b0f9` changed only the multiplayer fixture and was unpublished at its run. Its child **`41c21740b1174326e59d9422939f24ea1bdcf563`** selects the bounded garment traversal compiler. It was subsequently delivered through documentation merge `5c57e7cb`, with a successful build at 23:26:40 UTC and matching full manifest declarations. No namespace IDs were freshly reread for that delivery; the prior five-ID continuity remains historical.

Account `mbarbine` merged PR #131 at **23:37:35 UTC / 18:37:35 EST** as `a3a29463166ceb1fdfcfa5f53d2cac3fa2fb73d7`, tree `34c257a13193dcdd2de87b6bc7c011f58c7e43c1`, exactly matching final documentation revision `68df5d72` with runtime `41c21740`. Production build `418489ea-fde1-4d6f-a054-be2a0e4bbb8b` passed at **23:39:03 UTC / 18:39:03 EST**; live `/api/release` matched Worker `e5cd0c97-6b52-4eea-9f17-30bf63d91180`. This does not provide a fresh namespace inventory or end the recorded engineering-review need. The installed production client remained on an older script with blocked update confirmation; the [late receipt](evidence/performance-multiplayer-2026-12-24.md#late-production-merge-and-installed-client-observation) keeps that separate from successful preview updating. No merge or deployment result authorizes namespace deletion.

The [batch receipt](evidence/performance-multiplayer-2026-12-24.md) preserves completed `327f84cd` checks, `9b53dcfd` delivery/rebuild and native UI observations, both failed `dd10b0f9` browser journeys, the modified-Worker diagnostic and the compiler's separate exact-output CPU results/costs. [Targeted compiler integration passed](evidence/performance-multiplayer-2026-12-24.md#exact-source-integration-receipt--41c21740) on clean `41c21740`: geometry/input tests, exact original-rig comparisons, edge/local inventory/modern checks and five actual-client room-input checks. Those local checks are not a full-suite rerun or namespace verification. The later delivery has its own receipt and does not expand resource-use or capacity evidence. No native FPS improvement is established. None of these results changes the recorded retain decision or authorizes deleting the active preview or its namespaces. No namespace was deleted or reset and no account-wide capacity recovery was measured.

The retained decision is **`protected-current-engineering-review` / retain** for this branch, Preview and its five observed namespaces. It supersedes the historical PR #61 cleanup rationale. It is **review intent, not an installed Cloudflare protection policy or branch-protection setting**. Preview builds and branch-deletion-based auto-deletion remain enabled; preserve the tracking branch and resources during review. Future explicit evidence must list the active ref and observed resource IDs in the appropriate activity/protection exclusions. The earlier open PR independently blocked the planner's merged-only review candidate. PR #131 is now merged, so that particular gate no longer applies; the recorded active engineering-review exclusions and resource-specific retain decision still do. Refreshed evidence must preserve those exclusions. Merged status alone is never deletion permission.

PR #40/#49 remain historical review entries requiring fresh resource-specific evidence; none of these records authorizes deletion. The earlier metrics snapshot had zero summary invocations but nonzero request-distribution rows, so existing use and stored state remain unknown. `retained-preview-decision-pr131-327f84cd.json` and `preview-delivery-327f84cd.json` preserve the decision and subsequent namespace-continuity observation separately; historical pending fields are not silently relabeled.

## Run the tools

Use the repository's supported Node version. These modules use only Node built-ins and need no new dependency.

For a subsequently authorized inventory, supply an existing least-privileged account-scoped token through `CLOUDFLARE_API_TOKEN` and the FRWF2 account through `CLOUDFLARE_ACCOUNT_ID`. The account must match the existing pinned deployment account. The Worker is fixed to `plathorm-frwf-2`; the planner's repository is fixed to `mbarbine/plathorm-FRWF-2`. Global API keys, email credentials, credential files and Wrangler login state are ignored. The program does not verify the token's permission policy; that scoping remains an operator responsibility. Namespace enumeration requires account-level namespace read visibility.

```sh
# tools/cloudflare-preview-inventory.mjs
node tools/cloudflare-preview-inventory.mjs --output /absolute/review/preview-inventory.json
```

After collecting explicit GitHub evidence against that inventory:

```sh
# tools/preview-retention-plan.mjs
node tools/preview-retention-plan.mjs \
  --inventory /absolute/review/preview-inventory.json \
  --github-evidence /absolute/review/github-preview-evidence.json \
  --output /absolute/review/preview-retention-plan.json
```

Omitting `--github-evidence` produces a blocked, retained plan. Files are created exclusively with mode `0600`; an existing output is never overwritten. Use a new output filename for each observation. CLI errors omit raw response bodies, credentials and arbitrary input text.

`--minimum-age-days` changes the review threshold, from 0 through 365 whole days; its default is seven days. This is a tool review policy, **not a configured Cloudflare retention policy**. Changing the threshold never changes the retain-only disposition. The merged-only requirement cannot be disabled.

## Inventory contract

The tool reads these fixed-origin endpoints:

| Read | Purpose |
| --- | --- |
| `/accounts/{account}/workers/workers/plathorm-frwf-2/previews` | All target Previews, with page/per-page and explicit totals |
| `/accounts/{account}/workers/durable_objects/namespaces` | All account namespace identities; unrelated Worker names and classes are omitted |
| `/accounts/{account}/workers/workers/plathorm-frwf-2/previews/{id}/deployments/latest` | Latest metadata for an explicitly deployed Preview; modules and source maps are not requested |

The tool enumerates Previews and namespaces, reads applicable latest deployment metadata, and enumerates both lists again. Each page must report consistent page number, page size, row count, total count and total pages. Duplicate IDs, missing metadata, inconsistent totals, failures and exceeded bounds leave enumeration incomplete. Two identical partial lists never establish completeness. No server-provided next URL is followed.

The retained `coverage` separates two facts:

- `complete` means all page facts pass validation on both enumeration passes.
- `stability` compares the normalized, allowlisted list metadata across those passes. It does not compare omitted settings, secrets, tags or URLs, and it is not an atomic snapshot or future lock.

Inventory `status: "partial"` can coexist with complete, unchanged enumeration. For example, ordinary namespaces often omit the optional Preview-owner field. The planner revalidates page facts and checks each resource's identity and ownership; it does not equate a partial status with an empty or useless inventory, and it does not trust a serialized `complete` boolean alone.

Retained metadata includes normalized resource IDs, Preview names/slugs/timestamps, exact deployment commit/repository/PR annotations, Durable Object binding descriptors, namespace class/storage kind for the target, and explicit namespace Preview ownership when present. UUID-form IDs are normalized to lowercase 32-character hexadecimal form. Foreign Worker names/classes, free-form tags/messages, URLs, author identifiers, binding values, modules, asset tokens and raw errors are omitted. Deployment binding class names remain available for self or omitted-script references; external or unknown script scopes explicitly project `className: null` and remain held by the planner. The supplied account identifier and bearer token are also redacted before sealing the receipt.

Only explicit `deployed_on: null` establishes `never-deployed`. A missing field or a failed latest-deployment read, including HTTP 404, remains unknown. All these cases are held for review. Bindings establish references, not ownership: an absent namespace `preview.id` is not reconstructed from names, class names or binding IDs.

### Bounds

| Bound | Default maximum |
| --- | ---: |
| Individual request, including streamed body | 10 seconds |
| Whole network observation budget | 120 seconds |
| Response bytes | 1 MiB |
| Aggregate received bytes | 16 MiB |
| HTTP requests | 400 |
| Target Previews | 250 |
| Account namespaces | 5,000 |
| Pages per list | 50 |
| Each offline input file | 8 MiB |
| Records per GitHub evidence array | 1,000 |

Only smaller transport limits can be supplied through the JavaScript API for testing or stricter callers. Redirects are refused; streams are counted even when `Content-Length` is absent or false. An exhausted bound produces an explicit incomplete or unknown result, never a narrowed complete inventory. Failed reads are not retried. No Durable Object instances, database rows, room state, billing records or production settings are queried.

## Explicit GitHub evidence

The planner accepts `frwf2-preview-pr-evidence-v1`, an allowlisted transcription of independently collected evidence. It does not fetch GitHub, authenticate the transcription, infer PR identity from a slug, or promote the existing historical candidate lookup into current evidence. Retain original GitHub responses/source links separately with the review record.

The complete evidence must be collected after the inventory finishes, refer to its exact `integrity.sha256`, and be no older than 24 hours when planned. Every individual PR/branch/coverage/exclusion timestamp must fall after inventory completion and at or before the evidence's final `observedAt`. A new inventory requires a new evidence association and current observations.

The following shape is illustrative. Placeholder identifiers are deliberately invalid; this is not evidence for an existing resource:

```json
{
  "schema": "frwf2-preview-pr-evidence-v1",
  "repository": "mbarbine/plathorm-FRWF-2",
  "inventorySha256": "<exact inventory integrity.sha256>",
  "observedAt": "<final evidence time in ISO 8601>",
  "openPullRequests": {
    "repository": "mbarbine/plathorm-FRWF-2",
    "state": "open",
    "complete": true,
    "pagesRead": 1,
    "totalCount": 0,
    "observedAt": "<actual coverage observation time>",
    "records": []
  },
  "pullRequests": [{
    "number": 123,
    "state": "closed",
    "merged": true,
    "headRepository": "mbarbine/plathorm-FRWF-2",
    "headRef": "upgrade/example",
    "headSha": "<40-character Git commit SHA>",
    "baseRef": "main",
    "observedAt": "<actual PR observation time>",
    "closedAt": "<actual closure time>",
    "mergedAt": "<actual merge time>"
  }],
  "branches": [{
    "headRepository": "mbarbine/plathorm-FRWF-2",
    "headRef": "upgrade/example",
    "exists": true,
    "headSha": "<current 40-character branch tip>",
    "protected": false,
    "observedAt": "<actual branch observation time>"
  }],
  "retention": {
    "complete": true,
    "defaultBranch": "main",
    "observedAt": "<actual exclusion review time>",
    "protectedRefs": ["main"],
    "activeRefs": [],
    "protectedPreviewIds": [],
    "activePreviewIds": [],
    "protectedNamespaceIds": [],
    "activeNamespaceIds": []
  }
}
```

Open-PR records contain `number`, `state: "open"`, `headRepository`, `headRef` and `headSha`. The evidence collector must exhaust the open-PR list; `pagesRead` and `totalCount` are explicit collection assertions, not proof independently verified offline. An empty list is not assumed complete.

Every candidate branch needs a current explicit observation. For an observed absent branch, use `exists: false` and `headSha: null`; still record the protection review. Omission is not absence. Protection and activity exclusions are explicit reviewed lists, not a claim that all unlisted resources have zero activity. Never substitute a failed or forbidden API read for a negative finding. Main is always protected, even if an evidence file omits it from the protected list.

## Review rules and remaining gates

A manual-review candidate must match the latest deployment's exact repository, PR number and commit; a currently merged, closed PR targeting main; the exact Preview name/head ref; and an unchanged or explicitly absent current branch. Any open PR on that head repository/ref blocks it, regardless of SHA. A changed current tip, later PR reuse evidence, duplicate/conflicting records, missing provenance, active/protected exclusions or unknown namespace ownership holds it.

Age is measured from the latest of Preview creation/update/deployment, latest deployment creation, and PR closure/merge. An old merge cannot make a fresh redeployment old. Complete, unchanged pagination is necessary, but unknown details for another resource do not become invented facts about this one.

Every row remains `retain`, including a manual-review candidate. The review still needs current resource identity, active rooms/shows/builds, a stored-data retention or backup decision, cross-Worker/Preview dependencies and resource-specific owner approval. Failed reads of another Preview's deployment cannot prove it has no dependency; no cross-Worker dependency inventory or data inspection is performed. An unchanged surviving branch can recreate the Preview on a future push, and a current tip is not a complete history of branch reuse.

The plan records observed owned namespace IDs but never promises reclaimed slots. `guaranteedNamespaceSavings` stays `null`, `appliedChanges` stays `0`, and `deletionAuthorized` stays `false`. No live cleanup has been performed by these tools. A canonical SHA-256 seal provides change detection and evidence association, not authenticity, safe-deletion proof or release acceptance.

## Validation and integration

```sh
# tests/cloudflare-preview-inventory.test.js and tests/preview-retention-plan.test.js
node --test tests/cloudflare-preview-inventory.test.js tests/preview-retention-plan.test.js
```

Tests use synthetic responses and explicitly supplied fake credentials. They cover exhaustive and failed pagination, changed inventories, deadline/byte budgets, redaction, protected/open/closed/reused branches, unknown ownership, never-deployed cases and exclusive file creation. No live-account integration test or application-runtime qualification is claimed.

The current dependency-free preview suite passes **40 tests**, including external/unknown Worker-class redaction, preserved self/omitted-script class names, and retained planner outcomes across all four scopes. The historical **39-test isolated receipt** remains scoped to its recorded source hashes. The existing `tests/*.test.js` selection in `tools/test-suite.mjs` includes these tests after integration; any combined candidate checks retain their own receipt. The explicit command above provides the focused operational-tool check. No live-account execution of these CLI tools or namespace cleanup has occurred. The separate dashboard/deployment observations above retain their own scope. Preserve the current freeze and unrelated source work.

## Primary API references

- [Cloudflare List Previews](https://developers.cloudflare.com/api/workers/previews/methods/list/) documents the fixed Worker list endpoint and page parameters.
- [Cloudflare List Durable Object Namespaces](https://developers.cloudflare.com/api/durable-objects/namespaces/methods/list/) documents account enumeration and page parameters. The optional `preview.id` ownership extension is not listed on that page; installed Wrangler 4.176.2 also consumes it. Its absence stays unknown.
- [Cloudflare Get Preview Deployment](https://developers.cloudflare.com/api/workers/previews/deployments/methods/get/) documents `latest`, deployment annotations and optional inclusion of modules/source maps.
- [Cloudflare Previews](https://developers.cloudflare.com/workers/previews/) describes separate Preview configuration and lifecycle. These tools do not configure or delete a Preview.

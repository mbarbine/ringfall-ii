# Running, verifying and releasing Ringfall II

## December 26 operational continuation

Full-scope engineering is authorized; preserve exact candidate and release gates. Run `npm run test:refinement`, `npm run test:platform-audit`, and, on an authorized runner, `npm run audit:cloudflare:platform -- --output /private/platform-receipt.json`. The [AI refinement runbook](AI-REFINEMENT-AND-SCHEDULING.md) defines the offline cycle/ledger/runner commands and manual review boundary. [Cloudflare headroom](CLOUDFLARE-HEADROOM.md) documents nested settings and the pending runtime candidate. No provider mutations or real dataset ingestion were performed by the tooling-only consolidation. Keep credentials and evaluation datasets private, use exact source/Worker/asset identities and verify rollback before rollout.

**Current operational entry points:** [Cloudflare diagrams and deployment](CLOUDFLARE-ARCHITECTURE.md) · [full test and Playwright runbook](TESTING.md) · [current release blockers](CURRENT-STATE.md). Existing operational recipes below remain, but do not bypass freeze acceptance or infer current production from source. Verify actual automated build settings before any approved deployment.

**Contact Repair · 0.5.1 · rules 39**

[Play guide](../README.md) · [Runtime](liveness-upgrade.md) · [Release evidence](evidence/0.5.1-validation.md) · [Source review](branch-review.md)

The integration combines main through `75a5a692`, Contact Repair `d9b9a70` and the separate room edits. Record the full commit tested and compare the main head again before promotion. Keep the other working tree intact. See the [validation record](evidence/0.5.1-validation.md) for completed checks, omissions and deployment status.

New bookings use rules 39. Preserve the archived simulation, codecs and Arena dependencies for rules 30–38. The [rules 38 reference](051-source-reconciliation.md) is Block Party `05cb6b72`. Other sources with the same rules number can differ. An ambiguous unstarted invitation must be recreated. Never infer its rules from the current default. [Historical reports](evidence/0.5.0-source-attribution.md) apply to their original builds.

## Local work

Use Node 22.19 or newer. Match the [CI environment](../.github/workflows/verify.yml) when reproducing an acceptance run. Run `npm ci` in the root with registry access or a complete npm cache. The npm scripts use the committed lockfile. Keep the separate pnpm files used by the connected build environment. A normal runtime build uses the bundled art. Loading the private historical submodule is optional.

| Need | Command | Boundary |
| --- | --- | --- |
| Work on the client | `npm run dev` | Vite and local play |
| Inspect a built client | `npm run build` then `npm run preview` | Static entries. Use the edge command for rooms |
| Work on rooms and APIs | `npm run dev:edge` | Builds, then starts Wrangler with the local configuration. Use separate browser sessions for each seat |
| Build a Worker bundle | `npm run check:edge` | Build and Wrangler dry run with installed dependencies |
| Exercise the wrapper without publishing | `./cloudflare-deploy.sh --dry-run` | Includes a fresh install and acceptance. Registry access may still be needed |

The [Vite configuration](../vite.config.js) builds the desk and exhibition. The [Worker configuration](../wrangler.jsonc) binds `dist`, routes API requests through the Worker, sets the custom domain and provides version metadata. The production configuration has Workers AI and the six-hour trigger. The local configuration has no custom route, AI or cron. Local coaching uses authored material. Keep secrets out of source and client bundles.

## Paired rules comparison

The comparison commands below retain their documented historical rules pairs. The release build must also run the prescribed legacy, full rig, contact and guard gates in [the release evidence record](evidence/0.5.1-validation.md). A narrow comparison is not a substitute for those gates.

Compare rules 28 and 29 with `node tools/crossfire-card.mjs 0 --pursuit` and `node tools/crossfire-card.mjs 800000 --pursuit`. Compare both miss and short outcomes against the sum of hits, blocks, evades, shorts and misses. Standing starts include interruptions. Signature outcomes also include finishes from grips. Only a hit carrying the pursuit flag counts as a landed follow-step. Run `node --test tests/pursuit.test.js tests/mat-rig.test.js` for timing, contact and replay checks.

Run `node tools/crossfire-card.mjs` for 115 hard CPU bouts per format and ruleset. Run `node tools/crossfire-card.mjs 800000` for a second schedule. Both commands compare rules 27 and 28 in singles and Brawl. Each schedule reports outcomes, repeated hits, distinct moves, counter and ground exchanges, finishes and unobserved new profiles. Use `node tools/pressure-card.mjs` for the previous comparison.

The [Aftershock comparison](evidence/0.28.0-validation.md) remains pinned to rules 26 and 27; the [Crossfire comparison](evidence/0.29.0-validation.md) remains pinned to rules 27 and 28; the [Follow Through comparison](evidence/0.30.0-validation.md) uses rules 28 and 29. Compare completed contacts separately from the arena and room checks. The preserved `--contact` mode compares historical rules 29 and 30; the incoming paired schedules both informed tuning. These commands do not publish or qualify rules 39, and its proposed measured CPU setup is not adopted without new paired/holdout evidence.

## Acceptance at freeze

Run the integrated check after the work is assembled. Save the exact revision, Node version, command results and any omissions. Use one isolated checkout so stale files or shared dependencies cannot mask a missing asset.

### Current testing and deployment policy — December 24, 2026

Michael directed that testing run locally and Cloudflare use the deployment
script's `--fast` parameter. Local acceptance and the F00–F10 evidence gates
remain separate from publication. Both Game acceptance and Live federation
were observed as `disabled_manually`; this change does not re-enable either
workflow. The older Actions observations below are historical.

The authenticated December 24 dashboard audit at **12:56:03 EST / 17:56:03 UTC**
confirmed production `b1f125d7a36c9ed2082195bf81d57494839ec39e` at **100% traffic**,
Worker version `6ae13b5f-f64e-4acd-922b-8544545ee574`. The hosted production
command is `./cloudflare-deploy.sh --fast`, with an empty separate build
command, root `/`, production branch `main`, build cache enabled and Node
**26.15.1**, matching `.nvmrc`. The current committed verification and Node-24
job budgets are **90 minutes**; browser shards retain 15 minutes. These budgets
do not enable the disabled workflows or substitute for acceptance evidence.

The retained build log verifies **244 static files / 129,718,234 bytes** through
the workers.dev origin at deployment time. Its custom-domain confirmation
remains unverified after a Cloudflare challenge. A later Security Events
review identifies the corresponding definite-bot rule; current independent
served-byte verification and rollback remain separate checks. The later rollout is recorded next. See
the [consolidated audit](evidence/infrastructure-realism-2026-12-24.md) for the
time-bounded dashboard evidence, event correlation and full limitations.

### Later PR #129 production observation — December 24, 2026

The owner merged PR #129 at **14:11:19 EST / 19:11:19 UTC** as `7ffd66a57f611f2672d0518d8b0d628f3eb22de8`, with the same tree as reviewed head `eafa37e1`. Production build `4a314293-7278-43fe-b436-c81a04026e07` succeeded and the deployment dashboard showed **100% traffic** on Worker **`019734d6-8144-4602-8951-576b81c79e7e`**. Its log verified **244 static files / 129,718,632 bytes** through workers.dev at 19:13:17 UTC; the custom-domain challenge remained unresolved. Later Settings confirms Logs, invocation logging and persistence on with **10% sampling**. Traces and Issues remain off. These observations do not close native-GPU, sustained-play, rollback or full engineering acceptance.

The branch preview failed separately with error **10067**, after its client build succeeded: the account had **500 Durable Object namespaces, including 485 owned by Previews**. PRs #40/#49/#61 have three exact matching Preview environments owning 15 observed namespace bindings. Their auto-deletion setting is enabled but triggers on branch deletion; the merged head refs still exist. The concrete cleanup request is pending. Preserve the exact preview/namespace manifest and recheck ownership and active builds before approved whole-Preview deletion. Verify reclaimed headroom afterward. The general Worker inventory and recent ten-preview selector are not complete preview inventories; the read-only production audit command does not perform retention. See the consolidated audit for the scoped resource names and proposed recurring process.

### Earlier Workers Builds observation — December 23, 2026

Cloudflare's `Workers Builds: plathorm-frwf-2` Check Run
[`159022648349`](https://github.com/mbarbine/plathorm-FRWF-2/runs/159022648349)
completed successfully for merged PR #124, commit
[`bee48373`](https://github.com/mbarbine/plathorm-FRWF-2/commit/bee4837318d307fee64e54aadac2beb8864c545c),
on December 23 at 18:07:49 America/New_York (23:07:49 UTC). It reported Worker
version `101d0dcc-bcd3-46f6-85cf-a7f398d52181` in
[build 9865643b](https://dash.cloudflare.com/f1ac50e4b31352abecc790ae1cde443a/workers/services/view/plathorm-frwf-2/production/builds/9865643b-6008-4386-a183-22161eeab86d).
The legacy combined-status endpoint had no statuses; use Check Runs for this
integration. Direct reads of the custom domain were blocked by the review
environment (`x-openai-site-blocked`), so live serving identity remains
unverified here. This is not an observed origin failure.

That earlier successful build alone did not identify the external deploy
command. The December 24 dashboard audit above subsequently confirmed it.

### Observed GitHub Actions availability — December 21, 2026

After cleanup commit [`f8787c7`](https://github.com/mbarbine/plathorm-FRWF-2/commit/f8787c7d697d82963fb308678cdab609b823bfd4), the live [repository Actions settings](https://github.com/mbarbine/plathorm-FRWF-2/settings/actions) showed **Disable actions** selected. GitHub states that this hides the Actions tab and prevents workflows from running. The acceptance workflow page was unavailable, and no Actions run existed for that commit. An individual workflow's API metadata can still say `active`; that alone does not establish repository-level availability.

The initial cleanup left execution policy and billing unchanged. In the owner-authorized follow-up, Actions was re-enabled using **Allow mbarbine, and select non-mbarbine, actions and reusable workflows**, with only the external action refs used by the two committed workflows:

```text
actions/checkout@v7.0.1, actions/setup-node@v7.2.0, actions/upload-artifact@v7.0.2
```

The broad GitHub-created and Marketplace-verified allowances remain off. Default workflow token permissions remain read-only for repository contents and packages; fork pull-request workflows and Actions creating or approving pull requests remain off. Billing controls were not changed.

[Game acceptance #81](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50911289537) was manually dispatched at **17:10 EST / 22:10 UTC on December 21** against `9e4d5a88e92ac0924efaa1ed96363c43ccc86890`. GitHub reported failure after 15 seconds, with all five jobs blocked before any step ran. Each job's annotation identifies failed account payments or a spending limit that needs increasing. This is a current account execution block, not a failed game assertion or a completed acceptance run. The [December 13 job](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49145266626/job/151179343919) is retained as separate historical evidence. The account owner must resolve the payment or spending-limit condition, then run acceptance on the intended main revision and record its actual SHA and results.

The manual acceptance dispatch did not start Live federation; the observed run list still showed its last run on December 13. Future pushes to `main` trigger both workflows independently. Live federation includes real production room, reconnect and forfeit checks; it is not gated on Game acceptance succeeding. Cloudflare Workers Builds is a separate integration, and its successful checks for `f8787c7` and `9e4d5a8` do not replace acceptance.

On December 22, [Game acceptance](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50991098692) and [Live federation](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50991098749) both triggered on `31db4312`. All six jobs reported the payment or spending-limit block before checkout. Resolve the account condition in [Billing & plans](https://github.com/settings/billing), then rerun both workflows for the intended SHA. Confirm that steps actually execute before interpreting results. The [local combat checks](TESTING.md#local-combat-review) can run independently while hosted execution is blocked.

At that historical revision, the `verify` and `node24-parity` job budgets were raised to **45 minutes**, retaining every existing command. The successful local Node 24 run recorded in [responsive-controls evidence](evidence/responsive-controls.md#december-21-2026-linux-x64-snapshot-follow-up) took **1,276.243 seconds (21 minutes 16 seconds)** for its 5,307 unit tests, before the 252-booking card and other job steps. That exceeded the former 18-minute budget. Hosted-runner timings were unmeasured because no runner started; the higher limit addressed the measured duration risk and did not resolve billing. The current 90-minute limits and local-testing policy are recorded above.

### Original assets recovered — December 21, 2026

All 13 files missing from the sparse local workspace were recovered from the authenticated GitHub file connector at revision `9e4d5a88e92ac0924efaa1ed96363c43ccc86890`, using its base64 encoding. Each decoded file matched its committed Git blob ID and byte length before it was written. The ten staged cinema assets also matched their own SHA-256 and length manifest. No replacement art or repository asset changes were introduced.

`npm run verify:art` passed: **136 original runtime files, 24 selected venue assets and 15 responsive venue images** verified. No `assets/` or `public/` paths remain missing from that revision's inventory, and their working-tree diff is clean. This closes the earlier local asset blocker. It does not initialize or byte-qualify the separate private `heritage` submodule; `verify:archive -- --bytes` remains a distinct preservation check.

### Release qualification pipeline

Run `npm run qualify -- --revision <full-sha> --receipt /absolute/path/receipt.json` from a complete, clean checkout with dependencies, Chromium and original assets installed. The wrapper acquires the shared checkout lock, pins a detached copy of the input receipt, and verifies HEAD and the working tree before and after every subprocess. Its [stage plan](../tools/qualification-plan.mjs) runs the modern boundary, art, archive, controls, full suite, legacy, timing, contact, rooms, browser, Fight Lab, show and Unleashed gate checks in that order, then records the release-evidence asset manifest from the built `dist`.

Results are written to a unique ignored `test-results/qualification-*/receipt.json`, with every planned stage marked pass, fail or not-run. Execution stops at the first failing stage; a preflight failure creates no qualification receipt. Success is recorded as `local-checks-passed` with `releaseAuthorized: false`. The wrapper does not commit receipts or deploy. See [testing](TESTING.md#local-qualification-wrapper-and-remaining-gate-limits) for gate scope and remaining acceptance requirements. The commands below provide setup and individual checks, including the separate Worker dry run; the stage plan defines the wrapper’s exact sequence.

```sh
# Repository root
git rev-parse HEAD
node --version
npm ci
npm run verify:art
npm run verify:archive
npm test
npm run test:timing
npm run test:contact
npm run test:legacy
npm run test:rooms
npx playwright install chromium
npm run test:browser
npm run check:edge
```

- `npm test` runs the Node suite and a 252-bout card. `npm run test:card` repeats only the card. `npm run test:rooms` builds and starts a local Worker with a fresh temporary data directory for each run so admission quotas and catalog state do not carry over. The [browser configuration](../playwright.config.js) starts its own local Worker on port 4187. `FRWF_CHROMIUM` can specify an installed executable. Software-rendered browser results cannot establish physical GPU performance.
- For policy or animation changes add `npm run test:show`, `npm run test:rematches -- --venues` and `FRWF_FULL_CARD=1 node --test tests/exchange.test.js`. The rematch command compares 506 ordered non-mirror pairings across five venues under rules 17 and the current rules. For current-versus-candidate comparisons run the same fixture on both pinned builds.
- `node tools/roster-sweep.mjs > bouts.csv` exports a broader report. Keep generated reports out of runtime assets. Capture representative failure seeds, both seat orders and examples at full speed before stepping through contacts.
- Check [Game acceptance](../.github/workflows/verify.yml) and [Live federation](../.github/workflows/production.yml) for runs on the intended revision. Record local checks, CI results and Cloudflare deployment receipts separately. [Earlier workflow observations](branch-review.md) describe their own dates and revisions.
- Run `node tools/rhythm-card.mjs` to compare 360 seeded standard CPU singles. It counts grip transitions and real attack starts, and fails if a bout cannot finish within its budget.

### First strike and replay checks

For a client-only check, run `FRWF_STATIC_PREVIEW=1 npm run test:browser -- ultra.spec.js first-bell.spec.js gamepad-stall.spec.js`. Leave the variable unset for Worker, room and API tests. Run the rig suite and Chromium in sequence on machines with limited memory.

1. Load Rush on a fresh profile. In separate royal matches, press K during the entrance and tap Kick once at the bell. Compare assist on and off. Check the attack, opponent HP and any block or clash.
2. Toggle sound during a scheduled impact, resume and play an impact replay. Turn blood off, reload and confirm the setting persists.
3. Open [Air surge at frame 46](https://frwf2.ja1.io/?film=surge&frame=46&angle=reverse) on the target build. Step one tick and copy the link. Reopen it and check the camera and tick. Inspect both long and short hair after switching scenes and check all [nine shots](ultra.md#try-a-sequence) for shader errors. See the [current replay controls](../README.md#film-room-and-surge).

### Reproduce the Second Wind review

Run these after assembling the build. Run WebGL tests with one browser worker, separate from memory-heavy roster sweeps. On constrained Linux runners, `FRWF_SOFTWARE_COMPOSITOR=1 npm run test:browser -- --workers=1` keeps WebGL on SwiftShader while limiting the compositor to two raster threads. Browser crashes invalidate the affected cases. Look for shader errors as well as a finished match.

| Command | Evidence |
| --- | --- |
| `node tools/contact-card.mjs` | All 506 ordered non-mirror grip pairs. Read hand and support errors in millimeters |
| `node tools/performance-card.mjs ledger.json` | 96 routes, three size fixtures, two seats, two directions and three responses |
| `node tools/season27.mjs > season.jsonl` | 2,530 rules 26 venue bouts, 360 rules 25 controls, 360 matched rules 26 bouts and 360 fresh rules 26 seeds |
| `node tools/resilience.mjs` | Delayed input and packet loss simulation plus an accelerated schedule using eight recycled fixture results |
| `npm run test:browser -- --workers=1` | Real browser controls, replay, score and fitted rendering. Preserve logs and inspect screenshots |

Use `node tools/season-report.mjs season.jsonl` to verify the counts and produce the [breakdown](evidence/0.27.0-season.json). The season tool accepts an optional zero-based shard index and total. Concatenate all shard files before aggregating by group. Never count incomplete shards. The accelerated schedule cannot establish production Worker cost or wall-clock uptime. Compare `health.ready`, `health.delayed` and `health.retries` with observed turnover and verify that public cards have no finish data.

## Production deployment

**PR previews.** Cloudflare runs `npx wrangler preview` for a branch build. The [preview block](../wrangler.jsonc) binds metadata and the five same-Worker Durable Object classes. Cloudflare [allocates separate namespaces for each preview](https://developers.cloudflare.com/workers/previews/resources/#durable-objects). The production cron, custom domain and AI binding stay out of previews. Use authored coaching there. Check the branch commit and preview release manifest separately from the main build.

**Connected path.** A merge into `main` triggers Cloudflare Workers Builds. Capture its commit, deployment outcome and Worker ID. This path is independent of GitHub Actions. Verify the build in Cloudflare or its commit status, then compare the public manifest and bundles. A successful upload alone does not establish acceptance.

The intended **production deploy command** is `./cloudflare-deploy.sh --fast`
(equivalently `npm run deploy:cloudflare`). `--fast` belongs to this repository
script, not `wrangler deploy` or `wrangler preview`. Configure it in Workers &
Pages → this Worker → Settings → Build. [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
are stored in Cloudflare, separately from `wrangler.jsonc` and npm scripts.
Read back the saved production command after changing it. The wrapper owns
installation and the Vite build, so the separate production build command can
be empty; do not duplicate the build or add acceptance tests there. Preserve
the existing branch-preview command/build settings, bindings, token and
production branch. Record the actual saved values and the next build's commit
and command before marking this configuration complete.

**Direct path.** Use this for an intentional release of the current checkout. It can publish files outside main. Check the revision and working tree. Authenticate with Wrangler’s stored login or supply a scoped `CLOUDFLARE_API_TOKEN` for the existing Worker and domain through a secret store. The script pins the existing Cloudflare account and rejects a conflicting `CLOUDFLARE_ACCOUNT_ID`; supplying that account variable is optional. Avoid running this path during an active connected deployment.

```sh
# Repository root
./cloudflare-deploy.sh
```

The default [script](../cloudflare-deploy.sh) installs locked dependencies, verifies art and archive, runs the engine and seeded card, builds once, runs room checks against that build, checks expected output and deploys the production configuration with the local Wrangler binary. Credentials are removed from the install and build subshell. The script leaves browser and show qualification to separate local commands. In the hosted `--fast` path all acceptance suites are omitted; the install, production build, mandatory PWA outputs, complete asset validation, deployment and live confirmation remain required.

| Option | Effect |
| --- | --- |
| `--fast` | Runs no acceptance suites; use exact-revision local results. Keeps locked install, production build, mandatory PWA files, complete static inventory, upload and live confirmation. Mutually exclusive with `--skip-tests`. |
| `--skip-tests` | Skips art, archive, engine, card and rooms. Keeps install, both HTML entry files, required asset checks, upload and live confirmation |
| `--dry-run` | Removes deployment credentials and bundles locally. Skips upload and live confirmation |
| `--fast --dry-run` | Local preflight of the hosted path. Installs dependencies, rebuilds, checks required output and bundles without publishing |
| `--help` | Prints usage |

The [confirmation step](../tools/confirm-cloudflare.mjs) reads the version ID from Wrangler, then checks up to 24 times at five-second intervals. In `--fast` mode it never touches the custom domain: against the workers.dev origin it requires `/api/release` to name that Worker ID, the package version and the current rules, and every JavaScript module the entry pages name to answer with a JavaScript content type. The other modes verify against the custom domain and check the Worker ID, package and rules before and after downloading the [complete static build](TESTING.md#fast-deployment-and-cloudflare-challenges); for those, check the origin and any custom domain warning alongside the file count, byte count and digest. If it exits after upload, inspect production before repeating the command.

### Settle and pin

One build settles before anything is verified against it. After a deploy:

1. **Settle.** Do not start the next deploy, and do not verify against a version that is still being superseded. A deploy day that produces a stream of per-minute versions has no stable target to qualify — wait until the intended build is the live one and no further deploy is in flight.
2. **Pin.** Read [the release record](https://frwf2.ja1.io/api/release) and write its identity into the release record for this release: the Worker version ID, package version, rules, build time, and the exact Git commit the build was made from. The pinned record is the one thing later verification refers to; "production" is not an identity.
3. **Verify against the pin.** Run the release-evidence verifier (`tools/confirm-cloudflare.mjs` for the deploy just made, `npm run test:live -- --rollout` for endpoint checks) against that settled, pinned version — its Worker ID, package version and rules must match the pin, and its asset bytes must match the built manifest. A mismatch means the settled build is not the intended one: stop and identify what is actually live before deploying anything else.
4. Only then does the next deploy begin. One pinned release record per intended release is the acceptance unit; this is what closes the production source-identity item in the §9A register.

## Verify or restore

1. After promoting this revision, confirm [the release record](https://frwf2.ja1.io/api/release) reports **0.5.1 / rules 39**. Match its Worker ID to the build for the exact Git commit. Package version alone cannot distinguish two deployments. The release endpoint supplies a Worker ID and build time. Use the build record to relate them to Git.
2. Run `npm run test:live` for public endpoint checks or `npm run test:live -- --rollout` for retries. These check the game bundle, shared schedule, Fight Lab, ladder and wrestler catalog. Scheduler GETs may initialize state or repair a missing alarm; they are not a guarantee of zero storage side effects. Open both [the game](https://frwf2.ja1.io/) and [the show](https://frwf2.ja1.io/exhibition.html). Confirm an advancing clock and the correct controls.
3. For a deliberate live play check, run `node tools/live-play.mjs`. It exercises real production services including a private four-seat booking, reconnect and forfeit. Keep those actions out of a read-only audit. Record the command output and whether browser artifacts were produced.
4. If the build, rooms, content or API regress, identify the last compatible verified Worker and its static assets in deployment history. Check compatibility with any stored schema changes before restoring. Coordinate a source revert or corrective PR so the next main build preserves the fix. Recheck identity, both entries, show progression, and an isolated reconnect. Avoid resetting live player or league data.

## Runtime services

### Rules 39 operational changes

- The browser sends held-control heartbeats every 250 ms. The room leases movement, Run and Guard for at most 1,000 ms from a fresh server receipt, using a monotonic clock. Historical rules 30–38 retain their published 600 ms lease. Replayed sequence numbers and client timestamps cannot refresh that lease. Explicit neutral input also cancels queued offense; an ordinary zero-axis heartbeat does not.
- A successful human seat admission cancels old pending commands and starts that seat’s physical-press namespace again. Neutral input, heartbeat, lease expiry and a refused or duplicate admission do not reset it. The other player’s namespace is unchanged.
- Room setup, creator, ladder and telemetry JSON are byte-limited while streaming, before parsing or forwarding. The application admission ledger reuses the LADDER binding under a separate named object. It bounds active rooms and per-source creation, queue, connect, design and telemetry traffic. Telemetry permits 30 accepted submissions per source digest per hour; a shared public IP shares that reporting allowance, without limiting local gameplay. Source digests rotate daily; raw IP addresses are not stored in the application admission ledger. This is an application budget, not a claim of infrastructure-level DDoS protection.
- A room writes its started marker before the bell. If an in-progress authority restarts without its transient simulation, reconnect reports an interruption and closes ranked participation without inventing a winner. A previously persisted completed result is preserved. Seamless match checkpoint recovery remains open.
- Old LAB/show epochs retire their own alarms based on immutable object identity. A rules-field rewrite cannot make an old object canonical. Missing alarms are repaired without defeating a stored retry backoff. Health distinguishes stale scheduling and degraded operation; the live checker validates freshness against time as well as rotation structure.
- After the initial full snapshot, compact rules 39 packets send only new action transitions and input receipts. Clients retain bounded histories and reconstruct action boundaries before interpolation. Rules 30/31 retain their 67-field packets, rules 32 its 70-field packet, rules 33–37 their 72-field packets and canonical public 38 its 78-field packet. New rules 39 packets have 86 fields, including action instances, receipts, dated haul/velocity, crawl and regional damage; none are reinterpreted through historical indices. Private release choices remain private until their dated public cue. Legacy authority and presentation dispatch remain separate compatibility gates.

Anonymous client telemetry remains explicitly unverified and separate from scheduled-evaluation aggregates and CPU proposals. Historical mixed keys remain intact; the new scheduled report can remain empty until its next evaluation. Each completed evaluation saves its card, aggregate, report and proposal in one atomic checkpoint. Optional coaching/persona/recap inference races a 2.5-second timeout and uses authored fallback on timeout or failure; this is not an end-to-end response-time guarantee. Unresolved inference suppresses another call on the same in-memory binding instance in that isolate, without canceling provider computation or imposing an account-wide concurrency or spending ceiling. Persona and recap GET requests can write their caches but do not own the evaluation mutation queue.

The production configuration deployed through PR #129 enables invocation logs at 10% sampling and removes complete query strings, including room `host` and `resume` parameters. Cloudflare's sampled request metadata can retain ordinary headers, including client IP addresses. Request and response bodies are excluded. Sampled records persist in Workers Logs, whose documented maximum retention is seven days; this patch does not configure an application retention period. Traces, Issues, automatic source-map upload, and local/preview observability remain disabled. Sampling can omit failures and is not a billing limit. Application log messages must not include request URLs, room credentials, headers, bodies or player data. The initial December 24 baseline audit observed logging OFF; the later post-merge Settings snapshot confirms the enabled 10% invocation/persistence policy. Query removal was validated from configuration, not a captured production request. See [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) and the [audit record](evidence/infrastructure-realism-2026-12-24.md).

Runtime deployment does not itself change account-wide settings, WAF policy, billing controls, GitHub Actions policy or Durable Object class migrations. The separately authorized repository Actions change is recorded in the availability section above. State added to the existing classes must remain compatible with rollback; a Worker code rollback does not erase newer stored data. Review the exact recovery tests in the release evidence.

| Binding | Owner | Review surface |
| --- | --- | --- |
| RING | `RingRoom` | Private and ranked sessions, authoritative ticks, seats and reconnects |
| WRESTLERS | `WrestlerRegistry` | [Public designs](https://frwf2.ja1.io/api/wrestlers), ownership and reports |
| LADDER | `FederationLadder` | [Standings](https://frwf2.ja1.io/api/ladder) and room-owned rating updates |
| CORNER | `CornerCoach` | Seven-day advice cache and approved playbook cues. AI is a production binding |
| LAB | `FightLab` | Separate named instances for [evaluation](https://frwf2.ja1.io/api/fight-lab) and [broadcast scheduling](https://frwf2.ja1.io/api/show) |

## Source and preservation

The original [FRWF source](https://github.com/mbarbine/platphorm-frwf/tree/7b11c651b4d881f51f0581bfc4b0b412e327d2b7) is pinned at `7b11c651b4d881f51f0581bfc4b0b412e327d2b7`. The [inventory](../preservation/source-tree.tsv) and [file modes](../preservation/file-modes.json) reconstruct tree `7ea89ff24b109c988fe3afce9edde899d7d955c2` with 6,936 entries. The [runtime manifest](../preservation/runtime-assets.json) covers 136 original files. The [venue manifest](../public/kit/sources.json) covers 24 selected assets. Release verification also checks 15 responsive venue images.

```sh
# Repository root, with permission to read the private archive
git submodule update --init --checkout heritage
npm run verify:archive -- --bytes
```

The byte check verifies the checked-out commit and tree and runs Git object verification. For deliberate catalog regeneration use `node tools/import-catalog.mjs` after checking out the archive. Review the resulting diff. For venue asset reproduction use `python tools/pack-venue-kit.py "/path/to/Archive 2.zip" --check` with NumPy 2.3.5 and Pillow 13.0.0. Omitting `--check` writes generated models. Keep the [poster manifest](../public/archive/manifest.json), [sound provenance](../public/audio/provenance.json) and per-asset rights with their sources.

# Running, verifying and releasing Ringfall II

## Ultra deployment checks

For a local client-only check use `FRWF_STATIC_PREVIEW=1 npm run test:browser -- ultra.spec.js first-bell.spec.js gamepad-stall.spec.js`. Leave the variable unset for Worker, room and API coverage. On memory-constrained machines run the rig suite and Chromium in sequence. Check for shader errors on all nine shots and inspect both long and short hair after changing scenes.

For the polish on main, compare the production Worker version with the build for the exact GitHub revision. Check the [paused reverse shot](https://frwf2.ja1.io/?film=surge&frame=46&angle=reverse), step one tick and copy its link. In a fresh royal match, try K during the intro and a single touch Kick after the bell in separate runs. Check the opponent's HP, mute, resume and reload. The tag predates these changes.

Confirm [production](https://frwf2.ja1.io/api/release) reports 0.5.0 and rules 38. Walk through the [film controls](ultra.md) and load Rush on a fresh profile. Check a live kick and an impact replay. Make sure blood-off persists after reload. The prior Breakneck Worker was `ba4fc63f-4a20-4afb-a860-9f77d20b3fd2` at `316e4aa`. Keep its matching client assets together for rollback.

For the current card, play an [Air surge](https://frwf2.ja1.io/?film=surge), watch the [reverse angle](https://frwf2.ja1.io/?film=queen) using the camera control, toggle sound, seek without triggering impacts and restore the overlays with F2. Reload after pinning a card and compare the visible seed before starting it again. Recheck both orientation changes on the Kick control.

## Breakneck deployment checks

Verify `/api/release` returns 0.39.0, rules 38 and the Cloudflare build's Worker ID. Check `/api/show` and `/api/fight-lab` after warm-up. Open [Rush](https://frwf2.ja1.io/?quick=rush&cam=live) and [Change Levels](https://frwf2.ja1.io/?wild=levels&cam=live) in fresh tabs. Verify new invitations and a rematch with both seats. Old unstarted rooms return 410 after a rules change. A slow local emulator can set `FRWF_SPRINT_TIMEOUT_MS=200000` to allow more wall time. The game must still ring the sprint bell at tick 3600.

Use the connected main branch path for production. To roll back, redeploy the previous verified Worker with its matching assets. The preceding Full Contact receipt was `c8995a64-0eca-4d1e-9d45-88dc05b3f329` for `8c8a608`.

[Play guide](../README.md) · [Runtime](liveness-upgrade.md) · [Breakneck evidence](evidence/0.39.0-validation.md) · [Branch review](branch-review.md)

## First Bell checks

Check the [combat evidence](evidence/0.32.0-validation.md). Confirm the Ten kicks drill finishes with ten separate keyboard presses, then with ten button clicks. Confirm Headbutt works without a modifier. Check all four style openings and compare the same saved card after reloading. Test a canceled burst and a disconnected player before joining a fresh room. Check both new client controls and rules 31 on the release endpoint.

## Contact Repair checks

Run `npm run test:contact`, `node tools/check-legacy.mjs` and `node tools/crossfire-card.mjs 0 --contact` alongside the checks below. The replay fixture uses Node 24 on Linux and the exact JSON representation of each sample. If a digest changes, rerun on the reference runtime and compare individual snapshots before updating a fixture.

Rooms renew held controls every 150 ms during play and release them after 600 ms of silence. A restarted authority rejects a previously started card with HTTP 410. Follow the existing ranked decision and expiry path. There is no live checkpoint restore. The ledger and seats still have different lifetimes.

After a rules change, visit `/api/show` and `/api/fight-lab`. Allow the new channel to warm, then verify both rules numbers, two distinct show bookings, the live clock and fresh lab health. Old alarms compare immutable object IDs and retire when invoked. Inspect actual alarm counts and costs before declaring cleanup complete. Keep the prior Worker version and static build together for rollback. A rollback cannot restore an in-memory bout.

## Local work

Use Node 22.13 or newer. The retained workflow definitions reference Node 24. Run `npm ci` in the root with registry access or a complete npm cache. The npm scripts use the committed lockfile. Keep the separate pnpm files used by the connected build environment. A normal runtime build uses the bundled art. Loading the private historical submodule is optional.

| Need | Command | Boundary |
| --- | --- | --- |
| Work on the client | `npm run dev` | Vite and local play |
| Inspect a built client | `npm run build` then `npm run preview` | Static entries. Use the edge command for rooms |
| Work on rooms and APIs | `npm run dev:edge` | Builds, then starts Wrangler with the local configuration. Use separate browser sessions for each seat |
| Build a Worker bundle | `npm run check:edge` | Build and Wrangler dry run with installed dependencies |
| Exercise the wrapper without publishing | `./cloudflare-deploy.sh --dry-run` | Includes a fresh install and acceptance. Registry access may still be needed |

The [Vite configuration](../vite.config.js) builds the desk and exhibition. The [Worker configuration](../wrangler.jsonc) binds `dist`, routes API requests through the Worker, sets the custom domain and provides version metadata. The production configuration has Workers AI and the six-hour trigger. The local configuration has no custom route, AI or cron. Local coaching uses authored material. Keep secrets out of source and client bundles.

## Paired rules comparison

Compare rules 28 and 29 with `node tools/crossfire-card.mjs 0 --pursuit` and `node tools/crossfire-card.mjs 800000 --pursuit`. Compare both miss and short outcomes against the sum of hits, blocks, evades, shorts and misses. Standing starts include interruptions. Signature outcomes also include finishes from grips. Only a hit carrying the pursuit flag counts as a landed follow-step. Run `node --test tests/pursuit.test.js tests/mat-rig.test.js` for timing, contact and replay checks.

Run `node tools/crossfire-card.mjs` for 115 hard CPU bouts per format and ruleset. Run `node tools/crossfire-card.mjs 800000` for a second schedule. Both commands compare rules 27 and 28 in singles and Brawl. Each schedule reports outcomes, repeated hits, distinct moves, counter and ground exchanges, finishes and unobserved new profiles. Use `node tools/pressure-card.mjs` for the previous comparison.

## Acceptance at freeze

Run the integrated check after the work is assembled. Save the exact revision, Node version, command results and any omissions. Use one isolated checkout so stale files or shared dependencies cannot mask a missing asset.

```sh
# Repository root
git rev-parse HEAD
node --version
npm ci
npm run verify:art
npm run verify:archive
npm run test:timing
node tools/check-legacy.mjs
npm test
npm run test:rooms
npx playwright install chromium
npm run test:browser
npm run check:edge
```

- `npm test` runs the Node suite and a 252-bout card. `npm run test:card` repeats only the card. `npm run test:rooms` builds and starts a local Worker for integration. The [browser configuration](../playwright.config.js) starts its own local Worker on port 4187. `FRWF_CHROMIUM` can specify an installed executable. Software-rendered browser results cannot establish physical GPU performance.
- For policy or animation changes add `npm run test:show`, `npm run test:rematches -- --venues` and `FRWF_FULL_CARD=1 node --test tests/exchange.test.js`. The rematch command compares 506 ordered non-mirror pairings across five venues under rules 17 and the current rules. For current-versus-candidate comparisons run the same fixture on both pinned builds.
- `node tools/roster-sweep.mjs > bouts.csv` exports a broader report. Keep generated reports out of runtime assets. Capture representative failure seeds, both seat orders and examples at full speed before stepping through contacts.
- [GitHub Actions is disabled for this repository](https://github.com/mbarbine/plathorm-FRWF-2/settings/actions) as of 13 December 2026. [Game acceptance](../.github/workflows/verify.yml) and [Live federation](../.github/workflows/production.yml) remain as reference definitions. Pushes, pull requests and manual workflow dispatch cannot run them while the policy is off. Record local command results, revision and scope with the release.
- Run `node tools/rhythm-card.mjs` to compare 360 seeded standard CPU singles. It counts grip transitions and real attack starts, and fails if a bout cannot finish within its budget.

### Reproduce the Second Wind review

Run these after assembling the build. Run WebGL tests with one browser worker, separate from memory-heavy roster sweeps. On constrained Linux runners, `FRWF_SOFTWARE_COMPOSITOR=1 npm run test:browser -- --workers=1` keeps WebGL on SwiftShader while limiting the compositor to two raster threads. Browser crashes invalidate the affected cases. Look for shader errors as well as a finished match.

| Command | Evidence |
| --- | --- |
| `node tools/contact-card.mjs` | All 506 ordered non-mirror grip pairs. Read hand and support errors in millimeters |
| `node tools/performance-card.mjs ledger.json` | 96 routes, three size fixtures, two seats, two directions and three responses |
| `node tools/season27.mjs > season.jsonl` | 2,530 current venue bouts, 360 rules 25 controls, 360 matched current bouts and 360 fresh seeds |
| `node tools/resilience.mjs` | Delayed input and packet loss simulation plus an accelerated schedule using eight recycled fixture results |
| `npm run test:browser -- --workers=1` | Real browser controls, replay, score and fitted rendering. Preserve logs and inspect screenshots |

Use `node tools/season-report.mjs season.jsonl` to verify the counts and produce the [breakdown](evidence/0.27.0-season.json). The season tool accepts an optional zero-based shard index and total. Concatenate all shard files before aggregating by group. Never count incomplete shards. The accelerated schedule cannot establish production Worker cost or wall-clock uptime. Compare `health.ready`, `health.delayed` and `health.retries` with observed turnover and verify that public cards have no finish data.

## Production deployment

**PR previews.** Cloudflare runs `npx wrangler preview` for a branch build. The [preview block](../wrangler.jsonc) binds metadata and the five same-Worker Durable Object classes. Cloudflare [allocates separate namespaces for each preview](https://developers.cloudflare.com/workers/previews/resources/#durable-objects). The production cron, custom domain and AI binding stay out of previews. Use authored coaching there. Check the branch commit and preview release manifest separately from the main build.

**Connected path.** A merge into `main` triggers Cloudflare Workers Builds. Capture its commit, deployment outcome and Worker ID. This path is independent of GitHub Actions. Verify the build in Cloudflare or its commit status, then compare the public manifest and bundles. A successful upload alone does not establish acceptance.

**Direct path.** Use this for an intentional release of the current checkout. It can publish files outside main. Check the revision and working tree. Inject `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_API_TOKEN` for the existing Worker and domain through a secret store. Interactive Wrangler login and stored browser sessions are unnecessary. Avoid running this path during an active connected deployment.

```sh
# Repository root
./cloudflare-deploy.sh
```

The [script](../cloudflare-deploy.sh) installs locked dependencies, verifies art and archive, runs the engine, seeded card and room checks, rebuilds, checks expected output and deploys the production configuration with the local Wrangler binary. Credentials are removed from the install and build subshell. The script leaves browser and show qualification to separate commands.

| Option | Effect |
| --- | --- |
| `--skip-tests` | Skips art, archive, engine, card and rooms. Keeps install, both HTML entry files, required asset checks, upload and live confirmation |
| `--dry-run` | Removes deployment credentials and bundles locally. Skips upload and live confirmation |
| `--dry-run --skip-tests` | Shortest wrapper check. Still installs dependencies, rebuilds, checks required output and bundles |
| `--help` | Prints usage |

The [confirmation step](../tools/confirm-cloudflare.mjs) reads the version ID from Wrangler, then checks up to 24 times at five-second intervals. It requires the live ID, package version, rules, both HTML entry references and JavaScript response types. If it exits after upload, inspect production before repeating the command.

## Verify or restore

1. Compare the deployment’s commit and ID with [the release record](https://frwf2.ja1.io/api/release). Package version alone cannot distinguish two deployments. The release endpoint supplies a Worker ID and build time. Use the build record to relate them to Git.
2. Run `npm run test:live` for public reads or `npm run test:live -- --rollout` for retries. These check the game bundle, shared schedule, Fight Lab, ladder and wrestler catalog. Open both [the game](https://frwf2.ja1.io/) and [the show](https://frwf2.ja1.io/exhibition.html). Confirm an advancing clock and the correct controls.
3. For a deliberate live play check, run `node tools/live-play.mjs`. It exercises real production services including a private four-seat booking, reconnect and forfeit. Keep those actions out of a read-only audit. Record the command output and whether browser artifacts were produced.
4. If the build, rooms, content or API regress, identify the last compatible verified Worker and its static assets in deployment history. Check compatibility with any stored schema changes before restoring. Coordinate a source revert or corrective PR so the next main build preserves the fix. Recheck identity, both entries, show progression, and an isolated reconnect. Avoid resetting live player or league data.

## Runtime services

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

# Tool catalog

## Player-informed evaluation and full-platform audit

- `npm run test:refinement` — cohort/consent/provenance, schedule/lease, SQLite and runner fixtures.
- `npm run refine:cycle -- --input FILE --output RECEIPT --slot UTC_ISO` — private, bounded analysis and cycle receipt.
- `npm run refine:ledger -- --db FILE --action register|claim|settle|attest|status` — persistent local job ledger; pass cycle/job/receipt arguments as documented.
- `npm run refine:run -- --root CHECKOUT --db FILE --cycle ID --output PRIVATE_DIR` — claim and execute a supported evaluation in the exact clean checkout. Keep database and artifacts outside the source tree. Does not apply a model or grant acceptance.
- `npm run test:platform-audit` and `npm run audit:cloudflare:platform` — scoped nested provider settings; no writes, no real credentials in Git.
- Integrated runtime only: `npm run test:infra` — build inventory, static cache, SQL, media budget and proxy attribution checks, plus platform audit.

See [AI and scheduling](../docs/AI-REFINEMENT-AND-SCHEDULING.md) and [Cloudflare headroom](../docs/CLOUDFLARE-HEADROOM.md) for the exact commands, required environment and limitations.

## Read-only Cloudflare metadata audit

Run `npm run audit:cloudflare` with `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` supplied by the authorized shell. The tool uses only those two credential variables and does not load dotenv files, global API keys, browser sessions or Wrangler credentials. The target is fixed to `plathorm-frwf-2` and `frwf2.ja1.io`; an optional `--worker` argument must name that exact Worker. `--output <path>` chooses the receipt destination. The default is a new timestamped JSON file under `test-results/`; existing output files are refused before network work starts.

```bash
# tools/cloudflare-audit.mjs
npm run audit:cloudflare
node --test tests/cloudflare-audit.test.js
```

The observer makes six GET requests to the fixed `api.cloudflare.com` origin: active deployment before and after the four independent settings, schedules, workers.dev and filtered custom-domain reads. Each request has a ten-second deadline and a one-MiB response ceiling. Redirects are refused. Receipts include source revision and dirty status; binding names/types/class and script names; compatibility flags/date; CPU/subrequest limits; returned observability booleans/sampling, including query-string redaction; deployment/version IDs and traffic percentages; cron expressions; and target-domain/workers.dev state. Active deployment entries require unique version IDs and finite percentages from zero to 100 totaling 100, allowing zero-traffic entries and fractional canaries. Binding values, author emails, deployment messages, destination identifiers, account IDs, tokens and raw error bodies are excluded.

`observed` with exit 0 means the selected metadata was read with an unchanged active deployment across the window. Independent reads are not an atomic account snapshot. This result does not certify the served assets, healthy gameplay, a rollback or release acceptance. A disabled endpoint or absent domain/deployment is an observed inventory value, not an outage diagnosis. Missing credentials produce a `not-run` receipt with no network calls. Failed, malformed, omitted or paginated metadata and deployment drift produce explicit unknown/partial observations and exit 1. Argument/output errors exit 2. Unreturned settings remain null/unknown, including limits and sampling; provider defaults are not inferred. The tool inventories actual responses and does not duplicate or enforce Wrangler configuration. Billing, usage/quotas, Worker Builds configuration, DNS/certificate health and production acceptance need separate evidence.

API references: [script settings](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/), [deployments](https://developers.cloudflare.com/api/workers/deployments/methods/list/), [schedules](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/), [custom domains](https://developers.cloudflare.com/api/workers/domains/methods/list/) and [workers.dev state](https://developers.cloudflare.com/api/workers/legacy/scripts/subdomain/methods/get/). The settings and subdomain endpoints are documented legacy/deprecated APIs; an unavailable endpoint stays unobserved. The tests use local response fixtures and do not establish live account state.

## Global combat research tools

[Offline research viewer](../docs/research/combat-atlas/index.html) · [Research specification](../docs/research/combat-atlas/spec.json) · [SVG integrity manifest](../docs/research/combat-atlas/manifest.json) · [Semantic review CSV](../docs/research/combat-atlas/semantic-review.csv).

From the repository root:

```bash
node tools/combat-research-atlas.mjs --check
node --test \
  tools/tests/combat-research-atlas.test.mjs tools/tests/combat-motion-review.test.mjs \
  tools/tests/combat-route-audit.test.mjs tests/environment-moves.test.js \
  tests/environment-move-wiring-88.test.js tests/environment-overhead-presentation.test.js \
  tests/object-context-boundaries.test.js tests/object-context-calls.test.js \
  tests/context-call-revalidation.test.js tests/grip-sequence.test.js \
  tests/throw-reachability.test.js tests/ground-catalog-paired.test.js \
  tests/table-material.test.js tests/continuity-review.test.js \
  tests/kinetic-recovery.test.js tests/kinetic-presentation.test.js \
  tests/kinetic-timing.test.js tests/rope-samples.test.js
node tools/combat-fitted-review.mjs --check
node tools/check-combat-motion.mjs
node tools/check-combat-shortcuts.mjs
node tools/combat-research-reconcile.mjs --check e851ddd61febfa30aa1b16b210bf2c268e6c064f
```

The final command checks the ledger against the recorded quality CSV blob. After an evidence change, run `node tools/combat-research-reconcile.mjs --write <verified-quality-commit-sha>` then `node tools/combat-research-atlas.mjs`. Review the diff and update the verification revision. Use `--cases` on the atlas generator for JSONL export.

[Paired motion review](../docs/research/combat-atlas/motion.html) and [source coverage](../docs/research/combat-atlas/provenance.json) are offline research tools. The atlas check includes the current registry, historical samples, semantic links and preset route classifications. Run `node tools/combat-motion-review.mjs --check` for the paired samples, current command probes and [97-entry route audit](../docs/research/combat-atlas/route-audit.csv). The semantic check validates review source declarations and the ledger. Neither command modifies the quality register. See the [review method and limitations](../docs/research/combat-atlas/README.md).

## Supplemental platform architecture tools

[Eight supplemental PNGs](../docs/architecture/platform/README.md) are generated from [spec.json](../docs/architecture/platform/spec.json) using the existing deterministic renderer. Run from repository root:

```bash
node tools/platform-atlas.mjs
node tools/platform-atlas.mjs --check
```

The original 21-phase atlas is unchanged. The new generator checks the separate PNG bytes, SHA-256 manifest and Markdown index. These are documentation artifacts, not evidence of runtime implementation. [Platform charter](../docs/COMBAT-SIMULATION-PLATFORM.md).

## Reproducible architecture atlas

![Proposed agentic tooling and Fight Lab architecture](../docs/architecture/png/14-agentic-fight-lab.png)

The [architecture specification](../docs/architecture/future-state.json) drives 21 deterministic PNGs with no external dependencies. From the repository root:

```bash
node tools/architecture-atlas.mjs
node tools/architecture-atlas.mjs --check
```

Use the [atlas README](../docs/architecture/README.md) and [searchable gallery](../docs/architecture/index.html) for review. Regenerate after changing the spec; the check verifies PNG byte equality and SHA-256 manifest. [Full tooling and future gameplay recommendations](../docs/FUTURE-STATE-RECOMMENDATIONS.md).

Run from full authorized repository root with original assets. Tools create evidence, not release authorization. [Testing](../docs/TESTING.md) / [coverage](../docs/GAMEPLAY-COVERAGE.md).

| Goal | Current command or source |
|---|---|
| Inventory | npm run audit:unleashed; [inventory](unleashed-inventory.mjs) |
| Historical | npm run check:modern; npm run test:legacy; npm run verify:archive |
| Authority snapshot | node tools/dump-rules-state.mjs [rules] [seed] (defaults: 15, 17) |
| Assets/build | npm run verify:art; npm run build; npm run check:edge |
| Combat | npm run test:controls; npm run test:timing; npm run test:contact |
| Card/rematches | npm run test:card; npm run test:rematches; inspect arguments in source |
| Fight Lab | npm run test:fight-lab; npm run test:fight-lab:reciprocal -- --gate; [full match](fight-lab-full-match.mjs), [diversity](fight-lab-full-match-diversity.mjs) |
| Atlas | node tools/roster-move-audit.mjs test-results/roster-move-audit "$(git rev-parse HEAD)"; ATLAS_BOUTS=70 node tools/move-atlas.mjs test-results/roster |
| Atlas browser check | node tools/check-move-atlas-browser.mjs [html] [report.json] |
| Controlled captures | [First Bell](first-bell-frames.mjs); [ringside review](.ringside-review.mjs); shared [capture runner](capture-first-bell.mjs) |
| Grapple | node tools/roster-grips.mjs; node tools/capture-grips.mjs --roster; node tools/check-roster.mjs |
| Ground | node tools/ground-matrix.mjs; node tools/ground-rigs.mjs; node tools/capture-grips.mjs --ground; node tools/capture-grips.mjs --ground-film |
| Quality | node tools/build-quality.mjs; node tools/check-quality.mjs; [ground instructions](../docs/evidence/ground-review.md) |
| Standing | [audit](standing-strike-audit.mjs), [chain](standing-strike-chain-audit.mjs), [defense](standing-strike-defense-audit.mjs), corresponding browser check tools |
| Browser | npm run test:gameplay-evidence; npm run test:browser |
| Show/rooms | npm run test:show; npm run test:rooms |
| Release | [qualify wrapper](qualify-release.mjs), [checker](check-unleashed-gates.mjs), [asset verifier](release-evidence.mjs); known gaps in testing guide |
| Media | [cinema assets](cinema-assets/README.md); [R2 tool](r2-media.mjs), optional and gated |

The authority snapshot diagnostic writes `test-results/authority-snapshots/dump-<rules>-<seed>.json` and prints its SHA-256 digest. Its output is rooted in this checkout even when invoked from another working directory. It does not update test baselines or the [preserved historical capture](../docs/evidence/authority-snapshots/dump-15-17.json).

Run `node tools/first-bell-frames.mjs` for captures using the `performance` preset and default camera, or `node tools/.ringside-review.mjs` for the `cinema` preset and Ringside camera. Both use the shared runner, default to current rules, accept `--rules=31`, `--rules=32` or the current rules number, and retain `--reel`. Their outputs remain under `test-results/first-bell/rules-<rules>/` and `test-results/ringside-review/rules-<rules>/`, respectively. These are controlled pose fixtures; they do not qualify physical input or real-time performance.

The atlas browser checker defaults to input `test-results/move-atlas/FRWF2-Move-Atlas.html` and ignored output `test-results/move-atlas/canvas-results.json`. Its first positional argument overrides the HTML input; its second overrides the report path. The report's parent directory is created when needed. This checks offline pose diagrams separately from gameplay rendering.

Ground film requires Chromium and ffmpeg/libx264. Generated HTML needs companion data files. Verify arguments in actual source; never run expensive tests against public production or infer pass from tool presence. Raw artifacts local, curated review library separately. [Evidence hub](../docs/evidence/README.md).

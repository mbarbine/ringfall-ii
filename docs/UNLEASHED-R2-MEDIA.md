# Unleashed — R2 media delivery

## December 26 scope update

R2 and streaming development are now approved; a real migration still requires measured readiness, exact-byte manifests, private named resources, verified account scope, range/HEAD/ETag and fallback/rollback tests. The integration candidate bounds whole-response Cache API fills to 8 MiB without changing the large-stream path. See [headroom](CLOUDFLARE-HEADROOM.md) and [platform architecture](AI-REFINEMENT-AND-SCHEDULING.md). No bucket or live serving change has been observed.

**Historical scope boundary:** existing opt-in media configuration only; the earlier freeze prohibited production R2 migration. [Cloudflare infrastructure and future asset flow](CLOUDFLARE-ARCHITECTURE.md) · [FRWF capture production](FRWF-CAPTURE-PRODUCTION.md). Provisioning, billing, byte verification and rollout require separate authorization and acceptance.

This is an opt-in deployment configuration, not a live bucket receipt. The regular Worker and static assets remain unchanged. The same immutable media paths resolve through an allowlisted, SHA-256-keyed private bucket, with full/partial responses, HEAD, conditional requests, edge caching for unconditional full GETs, and static fallback. Unknown paths, APIs, mutable assets and historical source bytes are unchanged. No public bucket or write API is required.

## Provision and activate from an authenticated checkout

```sh
npm ci
npm run build
node tools/r2-media.mjs
npx wrangler r2 bucket create frwf2-media
node tools/r2-media.mjs --bucket frwf2-media --upload
node tools/r2-media.mjs --bucket frwf2-media --prepare
npx wrangler deploy --dry-run --config wrangler.r2.generated.jsonc
```

Run the repository gates and verify media GET, HEAD, Range, fallback, replay and game loading against the candidate. Then deploy using `npx wrangler deploy --config wrangler.r2.generated.jsonc`. Use the explicit account and bucket name appropriate to the environment; frwf2-media is a proposed name. Prepare verifies all remote bytes before producing a configuration. Standard deployment without the overlay restores static-only delivery. Do not remove static copies until a separately qualified migration supports old clients and rollback. No object deletion is implemented. Keep the bucket private and use least-privilege deployment credentials.

Observe X-FRWF-Media (r2, r2-cache, static-fallback) and compare cold/warm latency and R2 request charges. The Cache API is per location; no claim of global cache hit rate. Range parsing and path policy were exercised in isolation; Node integration, real bucket provisioning, upload, dry run, browser and production verification remain pending.

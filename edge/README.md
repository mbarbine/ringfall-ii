# Edge runtime

[Cloudflare diagrams and architecture](../docs/CLOUDFLARE-ARCHITECTURE.md) · [operations](../docs/operations.md) · [configuration](../wrangler.jsonc).

Current Worker routes static assets/API to RingRoom, FederationLadder, WrestlerRegistry, CornerCoach and FightLab Durable Objects. Authoritative room ticks independent of graphics or models. State in DO storage, no standard D1 or R2 binding. Protect admission, seats, leases, rules/packet versions, reconnect and migration.

Use npm run dev:edge and npm run test:rooms locally. No public load tests without approval. Optional R2 and future queues/read models gated; no billing or secret changes. Verify actual Worker/build and served hashes separately from Git source.

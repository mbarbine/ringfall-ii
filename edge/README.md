# Edge runtime

## Future multiplayer and edge architecture

![Proposed Cloudflare and multiplayer flow](../docs/architecture/png/13-cloudflare-multiplayer.png)

[Multiplayer, WAN, synchronization and edge recommendations](../docs/FUTURE-STATE-RECOMMENDATIONS.md#7-multiplayer-cloudflare-and-spectator-continuity--phases-12-13) · [Complete architecture atlas](../docs/architecture/README.md). R2 and new infrastructure remain owner-gated; no deployment implied.

[Cloudflare diagrams and architecture](../docs/CLOUDFLARE-ARCHITECTURE.md) · [operations](../docs/operations.md) · [configuration](../wrangler.jsonc).

Current Worker routes static assets/API to RingRoom, FederationLadder, WrestlerRegistry, CornerCoach and FightLab Durable Objects. Authoritative room ticks independent of graphics or models. State in DO storage, no standard D1 or R2 binding. Protect admission, seats, leases, rules/packet versions, reconnect and migration.

Use npm run dev:edge and npm run test:rooms locally. No public load tests without approval. Optional R2 and future queues/read models gated; no billing or secret changes. Verify actual Worker/build and served hashes separately from Git source.

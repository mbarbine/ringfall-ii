# Edge media cache V2 component qualification — 2026-12-26 (US Eastern)

Base: integrated candidate c7e5891a5b65ad148b2881d7a04063844e1982ce; main at review: 7e6e6a2e5cba367733844aa4fcedfc135d5da4de. Baseline source blobs: edge/media-delivery.js e9b2c4e43b363a9586bc2e933fbfcf0dddbee870, edge/media-cache-budget.js f616d9d924c61f82c16ed76b88dc5f5667855b9a, edge/media-policy.js 0fc856e45633d216c10a007015c94a40f97bebb9. Exact candidate blobs: delivery c8c03a2544d7c84a8cd4fc03af931d6e4cd568b0, budget 546cbd847206f9452b8b8e35cbb877fb1fb7ad28, new tests 0b68c339a35eb027a66ce9bc3a3fd25a5606eeb6; unchanged tests/media-cache-budget.test.js 3ecf2e6c1c198d51257193faf4d7c8b165db2444.

Executed on Node 24.11.1 against exact recovered source files, not a complete checkout:

- Baseline, new V2 suite: 1 pass / 9 fail (exit 1); expected capability gaps, not evidence of nine production defects. Baseline log SHA-256 3c7ba9f08ac31a226dee96b1b3b1a6bb39bf3433830b6e062745519e69d29adf.
- Candidate: node --test --test-concurrency=1 tests/media-cache-budget.test.js tests/media-cache-v2.test.js: 12/12 pass (exit 0, 442.6 ms); log SHA-256 1891c69898833271576e520c4245e781973592045b17b94cd0dc2ca125329d68. Raw test output retained privately in the execution workspace, not checked into public serving assets.
- Controlled warm fixture: 12 requests (full, byte ranges, HEAD and conditional responses), 12 cache matches, zero R2 get/head, zero fallback, zero writes; exact returned payload bytes checked.
- Controlled cold burst of twelve 4096-byte requests: prior behavior 12 fills and peak admitted 49152 bytes; V2 2 fills and peak admitted 8192 bytes (83.3% lower). Both perform 12 origin reads. Capacity released after completion; zero disables new fills. These are fixture counters, not measured production latency, CPU, memory or billing.
- Invalid/mismatched metadata, cache failures, canonical request headers, unchanged off mode, range correctness and fallback covered. Optional writes stay on originating request; only numeric counters shared across requests.

Provider references checked: https://developers.cloudflare.com/workers/runtime-apis/cache/ (full-response range slicing on cache match); https://developers.cloudflare.com/r2/api/workers/workers-api-reference/ (returned R2 range offset/length). These document expected interfaces, not observed live behavior.

Remaining gates: full checkout and full test:infra, existing media-delivery suite, actual workerd/R2/cache integration (including range metadata/length, full-cache HEAD and conditional behavior), verify origin-byte digests and private bucket scope, isolate pressure and client cancellation, cold/warm latency/cache-hit rate, origin read/write and memory cost, real streaming/browsers/devices and rollback. No R2 provisioning, live flag activation, production deployment, account mutation, or release qualification performed. Ordinary Worker remains static-first. Preserve F00–F10 and do not infer stability from this receipt.

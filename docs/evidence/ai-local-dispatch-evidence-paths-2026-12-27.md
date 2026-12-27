# A01 — local dispatch evidence-path preflight, December 27, 2026 UTC

Trusted main da6c232bdb1224a1ccae81adb431094cf45c4143, tree ac560095ad3eb1cc6bca4230760787674a237118; workstream/ai-training bc20085270720141dce1fb068d3beff16ee2f92b. Full nontruncated base tree inspected; all 15 original executed source/test/dependency blobs and package, lockfile, ownership and master-plan pins matched. Prior A01 checkout-integrity fix is already integrated and is preserved. The exact source and test pins below are byte-verified against actual local execution, with no production behavior or deployment-input changes.

## Reproduced gap

Legacy dispatch resolved the external output root but allowed permissive directories and redirected existing plan/shard parents. Directory preparation happened after claiming a lease, so a blocked path could consume an attempt before any exporter run. Eight fixture regressions cover public root, symlink root, symlink plan, public plan, symlink shard, public shard, non-directory shard and redirected later shard. Reject these before claiming, verify each planned shard parent, and recheck the chosen directory before writing. Preserve the existing private 0700 directory and 0600 file modes, receipt format, provider dispatch path and deterministic shard identity. Canonical private external root through a parent alias remains supported; the leaf itself must not be a symlink. This is a trusted-directory preflight, not protection against arbitrary concurrent same-user filesystem mutation or storage exhaustion after claim. No existing data is deleted or permissions changed automatically.

## Matched qualification

Node 24.11.1 (Playwright-supplied runtime), SQLite 3.50.4, Git 2.47.3, Linux x64, restrictive umask 077. Five exact committed test files/dependencies recovered from private evidence, minimal ESM package rather than complete locked application. Real Git and SQLite and exporter subprocess with controlled simulation fixtures. No native bouts, player records, actual consent, paid jobs, provider build or serving identity asserted. No new dependency, package script, shared entrypoint, frozen or other lane path.

- Matched expanded dispatch suite: baseline 8/16, 8 failures; candidate 16/16. Combined suite 67/67; zero final failures, cancellations, skips or TODOs.
- Commands: node --test --test-concurrency=1 tests/refinement-proxy-dispatch.test.js; node --test --test-concurrency=1 tests/*.test.js.
- Original source 7f081d5983b013f30c0ddc8e559b07623ae2d0b8; original test f1a025831b316595227f830c94ebc2f2e26efb7e; exact candidate source 44abc2ee7c5b2a569c905a77d7e518cbace0ff92; exact expanded test c3792074ea7fa0f0a7d32c0f3c8ec9f4cbfcf260, used on both sides.
- Raw log SHA256: baseline b3ed37e3ad9e364c242eaea8498b85eb973b3e85b8776631d89d6c561da772b6; candidate d23ac364ade7a3b683635e4340f3f647c974f982e4437941810a9f8c6720d0f2; combined 2a2cbbcb0f7763077347ae84a3a5097d39b674de543148601fbc7d21e54ebccd.
- Private capsule FRWF2-A01-Evidence-Path-Preflight-2026-12-27.zip, 93325 bytes, verified ZIP and SHA256 714c1193986cc114cccfdee1fa4408b92df85f4e64abe56a30226fdb6bf8e328. Includes exact source, tests, dependency pins and logs.

## Handoff and gates

D01 remains active under the single coordinator build owner; no remote ref updates. Previous main provider check 161037126475 success 08:23:53 UTC, build badcf5ff-07bb-4ecd-b2a5-1e05c8e7dd62, Worker version 4808645b-a359-4cf3-bea9-6cc3d4578766. Do not infer serving or release qualification. Coordinator: reconcile current main, verify ownership from trusted base, rerun affected suites, and serialize integration. Existing private-directory callers must use private nonsymlink evidence roots; reject unsafe state rather than modifying it. Rollback by reverting this isolated increment, retaining the previously merged checkout-integrity fix. Unresolved: historical Cloudflare raw failure logs, current capacity/ownership, complete authorized checkout/build, live served identity, 173 native shards / 2760 bouts, independent consent/retention, holdout and physical/human acceptance.

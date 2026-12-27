# FRWF2 Unleashed — Master execution plan

Adopted December 27, 2026 under Michael's full-scope development and frequent main-integration approval. This is the current dispatch contract; previous freeze-only development wording is historical. Preserve every historical acceptance requirement and source/evidence receipt. The conditional June 21, 2027 flagship target is a planning horizon, not a guarantee.

## 1. Operating model

Four existing workstreams, one release coordinator, one exclusive writer per path per task. Every iteration: fetch exact main and all relevant branch heads; choose one uncompleted work package; read current source and dependencies; reproduce a concrete gap; implement one coherent batch; run matched baseline/candidate tests; retain exact Git blob IDs, logs, test environment, limitations and rollback; re-read main before integration. Merge small reviewed changes frequently, not competing rewrites. Do not generate status-only commits or repeatedly retry unchanged blocked operations. Full-scope development is active, not a claim of full implementation or release acceptance.

The machine-readable [ownership policy](workstreams/ownership.json) is authoritative. Exact-file rules win over prefixes; the longest matching prefix wins; unmatched files belong to coordinator. One file resolves to exactly one owner. Workers may read other lanes. For an unassigned test or shared integration change, hand off a precise patch/request to coordinator; do not edit another lane. Prefer new tests and receipts under your lane's prefixes. Frozen `public/archive/` and `heritage` are not editable through ordinary work packages. Preserve all other historical rules and evidence via the existing legacy/archive checks. Coordinator owns cross-lane interfaces, entrypoints, package scripts, shared build/release configuration, master plan and final merge; it must not independently duplicate worker-owned patches. If an assignment needs a new ownership rule, coordinator changes the manifest in a separate commit first. Previously staged changes predate this contract: preserve them, reconcile and classify each diff, then apply the new contract to subsequent batches.

| Lane / existing task | Exclusive responsibility | Branch |
|---|---|---|
| Coordinator / Finish FRWF2 Unleashed | Master plan, shared entrypoints, replay/storage/highlight UI, PWA, user journeys, release and integration | `stabilization/release-0.5.1-integrated` |
| Gameplay / FRWF2 Gameplay Qualification | Authority, input, simulation, combat chains, contact/rig motion, traversal/object logic and room command authority | `workstream/gameplay-qualification` |
| Presentation / FRWF2 Edge Performance | Original-quality rendering, cloth/hair/face/crowd, cinema/audio, visual asset and venue/world presentation, local edge/media performance | `workstream/edge-performance` |
| Intelligence / FRWF2 AI Training | CPU policy research, signed/private replay-derived evaluation, runner, scheduling, holdout and evidence pipelines | `workstream/ai-training` |

## 2. Dispatch queue and dependencies

All rows are approved development work, not asserted complete. Read the most recent exact evidence before choosing work; avoid reimplementing already merged fixes. Choose the highest-value eligible packet in your lane. Parallel rows can execute independently; a dependency means its interface must be established before the dependent integration or acceptance, not that research or tests must wait.

| ID | Lane | Priority / work package | Dependency / exit evidence |
|---|---|---|---|
| G01 | Gameplay | P0: authority/input ownership, freeze/host-mobile join, lock and mixed-strike chains | Actual ten eligible presses/ten visible attempts, ordered starts/hit/block/miss, no phantom damage; native 600s combat and 1800s rematch soak |
| G02 | Gameplay | P0: grapples, ground, escape, rope, corner, aerial, gear and environmental interactions | G01 interfaces; deterministic legal action/recovery/ownership, both seats, all five venues; preserve authored expression |
| G03 | Gameplay | P1: articulated motion and collision continuity, stable support, active ragdoll/contact, object transitions | G02; original-quality normal-speed review of all 128 flagged and 36 dense contact cases plus real routes |
| G04 | Gameplay | P1: repertoire, world navigation and physical interaction expansion | G01–G03 release evidence for existing behavior; expand independently in controlled branches, version intentional authority changes |
| P01 | Presentation | P0: native frame attribution and safe render hot-path improvements | Matched quality, geometry/output and CPU/GPU evidence; do not lower resolution, effects, fidelity or animation variety |
| P02 | Presentation | P1: face, hair, clothing, cloth/body and environmental visual realism | G03 contact interface; 128/36 review, normal-speed shots and measurable continuity at original quality |
| P03 | Presentation | P1: cinematic situations, camera, audio, haptics, crowd and materials | G01 events; nine live situations with outcome synchronization, reduced motion and control precedence |
| P04 | Presentation | P2: expanded venue/world assets, graphics research, R2/cache and edge source efficiency | P01 baseline; local and opt-in evidence; no provider settings, new paid resources or destructive cleanup |
| C01 | Coordinator | P0: recent replay/highlight experience, capture/playback wiring, storage and expiry | G01 authority interface; same-card exact result, highlight reconstruction, no career side effects, private 12h expiry |
| C02 | Coordinator | P0: PWA lifecycle, accessible landing/mode navigation, saves, rooms and all shared entrypoints | G01/C01; actual five-venue/mode/device journeys, coherent offline generation, non-destructive update |
| C03 | Coordinator | P1: connected world, booking, creator and progression integration; full-scope 1.0 experience | G04/P04 interfaces; persistence, accessibility, existing archive separation |
| A01 | Intelligence | P0: execute real native synthetic evaluations and recoverable signed outbox | Actual authorized runner; 173 resumable shards, 2760 bouts, distinct development/holdout partitions, no invented native evidence |
| A02 | Intelligence | P1: consent-aware replay learning and private retention | C01 exact producer contract; all eligible human seats consent independently, immutable 12h expiry and physical cleanup |
| A03 | Intelligence | P1: candidate difficulty/style improvement, held-out and reverse-seat evaluation | A01/A02 as applicable; verified reproducible improvement, no automatic model/policy promotion |
| C04 | Coordinator | P0 release: F00–F10 qualification, all 539 existing IDs, 36 checks, 16 stages and 62 expanded evidence groups | G/P/C/A evidence as applicable; supported full build, native/browser/device/user/production and rollback receipts remain separate |
| D01 | Coordinator | Deferred: operational recovery | Owner reprioritization or explicit release request; see [future-work backlog](CLOUDFLARE-HEADROOM.md) |

### Immediate parallel wave

Gameplay: continue input-to-contact, transitions and contextual movement after the merged keyboard/controller fixes. Presentation: select a small reversible original-quality animation/render or cinematic presentation improvement; defer provider namespace/CI cleanup. Intelligence: improve reproducibility or execute genuine bounded native evaluation when an authorized runner is available; never call fixture data native. Coordinator: integrate exact tested batches and improve the actual replay/highlight experience, PWA navigation or player-facing interface. If blocked on an unavailable runner, choose another independent task without pretending the blocked gate passed.

## 3. Executable scope gate and merge protocol

```sh
node --test tests/workstream-ownership.test.js
node tools/check-workstream.mjs --owner gameplay --base "$BASE_SHA" --head "$CANDIDATE_SHA"
```

The checker reads the policy from the exact trusted base commit, requires candidate ancestry, enumerates changed paths including both sides of renames, and holds cross-owner and frozen edits. Exit 0 = in scope, 1 = ownership hold, 2 = invalid/unverifiable input. It is a scope check, not a distributed lock or a quality gate. Use actual current main as base; if a branch is stale, reconcile with that exact head first, preserving source history and verifying the resulting tree. On a connector-only runner, fetch exact nontruncated trees or complete commit diffs and apply the same policy; distinguish that review from an actual CLI run. No force pushes. Direct-to-main source integration is allowed for independently tested in-scope batches under standing owner approval; only coordinator integrates cross-lane shared changes. Before ref update re-read current head and require expected SHA; if it changed, recompute the diff and rerun affected tests. Avoid blind ref retries and duplicate branches. Report source integration separately from provider build, live serving and release acceptance. No deployment promotion based merely on an ownership check. Preserve last green build and rollback candidate.

Every handoff includes task ID, owner, base/head/tree IDs, changed file paths, actual before/after tests and failures, exact evidence paths, open gates, dependencies, and rollback. Missing tests are `not-run`, not pass. Shared file requests are proposed separately; coordinator alone owns package/test wiring. No agent should create overlapping scheduled tasks. All four existing tasks recur hourly until verified completion or owner pause, with no initial 24-run cutoff. Eastern staggering remains coordinator :01, presentation :11, intelligence :23, gameplay :37. Their saved prompts reference this live plan rather than stale checkpoint hashes. Before work, fast-forward an ancestor-only worker branch with an expected-head lease; retain and reconcile unique work. The trusted-base scope check is a required agent-side preflight, including connector-only complete-tree review when the CLI is unavailable. Fail closed on unknown scope. It is not yet a GitHub-enforced required check: on December 27 the repository rulesets API returned HTTP 403 requiring a qualifying GitHub plan or public visibility, and branch protection returned HTTP 403 for this integration. Preserve private visibility, current billing and the deferred CI recovery. When authorized administrative access and plan capability become available, configure a trusted-base ownership check as a required server-side merge gate, review direct-main compatibility and verify that rejected scope cannot be merged through the ordinary path. Do not claim enforcement until that readback and negative test succeed.

## 4. Release acceptance and non-negotiables

Preserve [F00–F10](UNLEASHED-1.0-EXECUTION-ROADMAP.md), [current evidence contract](UNLEASHED-PROGRAM-GATES.md), [user testing](USER-TESTING-EXPECTATIONS.md), and [historical state](CURRENT-STATE.md). Aim for 60Hz authority, p95 eligible ordinary press-to-start <=100ms, actual ten distinct visible attempts, long soaks, all existing move families, keyboard/touch/gamepad, accessible controls, original full graphics and replayable deterministic outcomes. Native hardware and human review are independent from fixture tests. No premature acceptance, no automatic AI policy promotion, no fabricated consent, no paid resource change, and no destructive preview cleanup. Keep new retained replay/highlight/raw training-source data private and nonrenewing at 12 hours; preserve original shipped archives and unrelated saves. Deferred operational recovery is not a waiver of production gates. Full F00–F10 acceptance and explicit user results precede release signoff; full-scope development continues concurrently.

## 5. Implementation receipt

The ownership contract and executable guard were exercised with seven actual Node 24.11.1 tests twice (including real temporary Git repositories, rename boundaries, base-policy tampering, shared file conflict and frozen archive checks), zero failures/skips. This establishes only the guard's scoped behavior, not the game's full build or agent execution. Existing automation assignment updates and actual workstream results are reported separately.

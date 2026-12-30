# Standing route evidence

The [539-ID contract](../evidence/stabilization-batch-contract.json) calls for a legal route, native start, defense, reaction and recovery for every identity. This probe complements the [standing CPU audit](../../tools/standing-strike-audit.mjs) by searching for explicit player commands that select **quick and heavy** moves under rules 39. Its scope is the 253 IDs in those two categories. It reports every other ID as outside this measurement.

## Run on a clean revision

Use the candidate checkout root and the project Node version with dependencies installed. Choose a new private output directory outside all checkouts. Keep the same revision, Node version and directory through resume. For example, the following jobs run sequentially.

```sh
node tools/renaissance/routes.mjs --out /private/tmp/frwf-route-job --seeds 256 --plan-only
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --pick jab
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --shard 1/4
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --shard 2/4
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --shard 3/4
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --shard 4/4
node tools/renaissance/routes.mjs --resume /private/tmp/frwf-route-job --summary
```

Omit the mode flag to collect all outstanding cases and the summary in one process. `--seeds 0` runs only fixed cards. The default adds 256 neutral cards and the maximum adds 4096. Search checkpoints cover 16 cards each. Shards use one-based indices over the ordered, deduplicated **observed** IDs. A completed pair is the restart unit for fitting. A partial job can resume with a different shard count. Run a single writer per directory.

The job records the full Git SHA, rules, schedule and inventory digests. Checkpoints are owner-only, immutable and checksum-bound to their job. Corruption, mismatched revisions, incomplete summaries or missing sources are errors. Use a new directory for a different seed budget or a damaged checkpoint. Keep these disposable measurements local. The CLI never updates historical evidence, approval receipts or play rules.

## What to inspect

* `search-*.json` retains attempted starts, substitutions, observed refusals and unresolved attempts. Cards include directed controls, guarded returns, all fourteen ordinary recipe strings and the twenty-one local Open Rules extension strings in each seat. Seeded cards vary roster, seat and available discipline through ordinary Singles options. Each starts from a native opening. Walking, neutral ticks and presses earn the setup. The two seats receive explicit commands throughout. Each card stops by tick 1024.
* `plan.json` lists selected trials, attempted recipes, actual finishers and missing quick/heavy IDs. A confirmed recipe needs its actual combo event, owned presses and one clean hit per step. Selection prefers one exact, damaging, recovered hit per move and then the shortest setup. The `offeredOnly` list separates choices seen in the simulation’s decision trace that never started in these cards. It earns no credit. The search is bounded and cannot establish unreachability.
* Reserve cards repeatedly use the same heavy directional Punch against a defending opponent. A successful refusal observation requires a stamina rejection, intact health and reserve on the refused tick, then a new paid start of the same move after natural recovery. For an attacking Guard chord the held Guard drain is logged separately from the move cost. The probe also tracks any further stamina spend through recovery.
* `route-<id>.json` stores the selected script, opening and both outcomes. The local press passes through the ordinary capture queue, sampler and host translation. One branch leaves the defender idle, the other holds Guard from the tick **after** the selected start. Startup commands and state digests must match. The following Punch must start with a fresh press and action instance after both wrestlers are ready. Expand each tape entry from its first tick for its recorded count. Use ordinary `step` or the explicitly labeled local exhibition stepper on a newly registered match. The second pass compares full state on every tick with no fitting.
* Fitted samples run continuously from up to four ticks before startup through the next input. They contain world-space bones for both actors. Pairwise landmark distances measure articulation independently of whole-body travel. The impact row links the exact event, HP change and target reaction to the observed joint gap and nearest deformed body vertices with majority weight on the identified patches. Hand and foot patches include digits. Vertex separation bounds triangle separation from above. It cannot certify penetration, exact collision, garment clearance, occlusion or a visible frame. The 0.45 m joint-distance flag matches the [opening sweep](../../tools/renaissance/strike-sweep.mjs) and serves only to prioritize inspection.
* `summary.json` requires every selected pair. `attempts` counts discovery presses, `discovered` counts distinct observed starts, `measured` counts IDs joined to a fitted run with an owned start on at least one branch, `issues` counts branches with diagnostic flags and `unseen` spans the full 539-ID denominator. Review elevated gaps and all flagged cases. A completed run can contain failures.

This supplies headless engineering observations for [gameplay coverage](../GAMEPLAY-COVERAGE.md). The fixture uses tick-derived timing. Browser input, physical devices, paint latency, complete refusal and matchup coverage, camera and audio review, human judgment and the [engineering receipts](../TESTING.md#engineering-acceptance-before-user-testing) remain separate. No qualification status changes here.

Focused check — `node --test tests/renaissance-routes.test.js`.

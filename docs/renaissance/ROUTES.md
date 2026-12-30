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
* Reserve cards repeatedly use the same heavy directional Punch against a defending opponent. A successful refusal observation requires a stamina rejection, intact health and reserve on the refused tick, then a new paid start of the same move after natural recovery. The probe separates held Guard and moving Run drain from the move cost. It also tracks any further stamina spend through recovery.
* `route-<id>.json` stores the selected script, opening and both outcomes. The local press passes through the ordinary capture queue, sampler and host translation. One branch leaves the defender idle, the other holds Guard from the tick **after** the selected start. Startup commands and state digests must match. The following Punch must start with a fresh press and action instance after both wrestlers are ready. Expand each tape entry from its first tick for its recorded count. Replay `exhibition` and `repeat` scripts with the local exhibition stepper on a newly registered match. Use ordinary `step` for all other scripts. The second pass compares full state on every tick with no fitting.
* Fitted samples run continuously from up to four ticks before startup through the next input. They contain world-space bones for both actors. Pairwise landmark distances measure articulation independently of whole-body travel. The impact row links the exact event, HP change and target reaction to the observed joint gap and nearest deformed body vertices with majority weight on the identified patches. Hand and foot patches include digits. Vertex separation bounds triangle separation from above. It cannot certify penetration, exact collision, garment clearance, occlusion or a visible frame. The 0.45 m joint-distance flag matches the [opening sweep](../../tools/renaissance/strike-sweep.mjs). The separate 0.10 m skin-distance flag helps surface cases where joints look close but the fitted patches stop short. Both flags prioritize inspection.
* `summary.json` requires every selected pair. `attempts` counts discovery presses, `discovered` counts distinct observed starts, `measured` counts IDs joined to a fitted run with an owned start on at least one branch, `issues` counts branches with diagnostic flags and `unseen` spans the full 539-ID denominator. Review elevated gaps and all flagged cases. A completed run can contain failures.

This supplies headless engineering observations for [gameplay coverage](../GAMEPLAY-COVERAGE.md). The fixture uses tick-derived timing. Browser input, physical devices, paint latency, complete refusal and matchup coverage, camera and audio review, human judgment and the [engineering receipts](../TESTING.md#engineering-acceptance-before-user-testing) remain separate. No qualification status changes here.

## Additional paths

The 256-seed plan at `0e26c60b415fc1ed7a04210e7a21e3cacbf0fd5f` found 223 distinct quick/heavy starts. Its original inputs remain first in the schedule. These additional cards follow them, preserving prior trial indices for the same seed budget. Keep earlier artifacts as historical observations on their original SHA. Start a new job to compare revisions.

| Script | Native setup |
| --- | --- |
| `rotation` | Walk into range before holding Run with Kick and a small forward stick input. Allow the previous string to expire while retaining actual recent-strike history. |
| `direction` | Use Run with cardinal and diagonal Kick inputs from a standing approach. |
| `sprint` | Make space on foot, accelerate, then press Punch or Grapple. Another rush after an actual clothesline tests the uppercut. |
| `repeat` | Earn two separate four-kick strings in local Open Rules. The second finish depends on the first. |
| `discipline` | Thomas against Wrecking Ball, seed 42, discipline 2, three Punches and five Kicks with breaks between later strikes. |

The stock Lead Cross action has ID `combo`. The [human selector](../../src/combat-intent.js) excludes this ID from its neutral pool. An event of type `combo` reports completion of a recipe. Only a genuine owned action start can supply the missing Lead Cross identity. The summary counts these independently.

The contact observer follows the striking hand for Double Fist Head Bop, the knee at the top of the shin for Shining Wizard and the shoulder against the chest for Spear. The [guard regression](../../tests/renaissance-routes-contact.test.js) checks adjacent thigh and shin vertices around the Wizard kneecap through the actual block, including approach and release.

Focused checks — `node --test tests/renaissance-routes.test.js tests/renaissance-routes-contact.test.js`.

## Offline Lead Cross experiment

The separate [Lead Cross probe](../../tools/renaissance/routes-lead-cross.mjs) opts into one local recipe book, `lead-cross-v1`. It tries Punch, Punch, Kick, Punch, Punch from a fresh singles opening in both seats. The fourth strike must land as Railroad Cross in the existing Cross the Bridge recipe (`PPKP`). The next Punch must then earn the existing Lead Cross action (`combo`) against that opponent while the confirmed chain is live. The ordinary checks for direction, distance, stamina and an eligible target apply. The fifth strike must start before the defensive fork. Only the clean hit should complete the `PPKPP` recipe.

Run both commands on the same clean revision with a new private output directory.

```sh
node tools/renaissance/routes-lead-cross.mjs --book lead-cross-v1 --out /private/tmp/frwf-lead-cross
node tools/renaissance/routes-lead-cross.mjs --book lead-cross-v1 --replay /private/tmp/frwf-lead-cross
```

Each seat file contains the opening, book version, delivered commands, two fitted outcomes and comparison runs. The replay command checks the revision, Node version, file digests, opening, packet shape and button sequence. It reconstructs the authority from the original bell and compares full-state digests for every tick. It also replays the same packets in ordinary Singles and default Open Rules. Both controls must remain free of the experimental start. Replay checks the commands only. The original measurement supplies the fitted body samples.

Registration lasts only for that local match object. The command packets, match options, standard rules, archived recordings and default Exhibition book carry no new selector. There is no game or room control for this experiment. A replay must request the book version explicitly. Keep the results separate from the standing coverage count and qualification receipts. Production use would require a separately versioned route, compatibility review and owner approval.

Focused check — `node --test tests/renaissance-routes-lead-cross.test.js`.

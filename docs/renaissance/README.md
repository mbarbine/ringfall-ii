# Project Renaissance

Renaissance extends the existing Ringfall II simulation. Every match still has one source of truth, the current rules and their ordinary input stream. The experimental renderer, Motion Lab, offline trainer and evidence desk can be used independently.

| Goal | Entry point | Evidence and limits |
| --- | --- | --- |
| Follow a press through a bout | Open `/?combatTrace=1&gameplayEvidence=1` on loopback and play the regular card | [Combat, controls and rooms](COMBAT.md) |
| Play on a second renderer or cut an instant replay | Open `/gpu-arena.html` and choose a renderer and quality profile | [Graphics and Film Studio](GRAPHICS.md) |
| Measure the same scene on both backends | Choose Full FRWF Arena in `/render-lab.html` | [Performance methods](PERFORMANCE-BASELINE.md) |
| Turn a new synthetic shot into a playable paired take | Open `/motion-lab` or run `npm run motion:compile` locally | [Capture, schema, fitting and retirement](MOTION-PIPELINE.md) |
| Study a landing or inspect a swept contact | Choose Landing physics in the lab or run `npm run renaissance:physics` | [Physics and contact](PHYSICS-CONTRACT.md) |
| Train and compare a challenger | Run a private `refine:study`, `refine:learn` and `refine:infer` sequence | [Learning and evaluation](LEARNING.md) |
| Search results, holds and action IDs | Run `npm run renaissance:report` in a clean checkout and open its private HTML locally | [Qualification matrix](QUALIFICATION-MATRIX.md) |

See the [December 31 engineering record](LOCAL-STUDIES-2026-12-31.md), [measured results and open issues](MEASUREMENTS-2026-12-30.md), [execution ledger](EXECUTION-LEDGER.md), [technology decisions](RESEARCH-REGISTER.md), [existing engineering gates](../TESTING.md), [deployment policy](../CURRENT-STATE.md) and [owner testing contract](../USER-TESTING-EXPECTATIONS.md). Local routes refer to the candidate build. Source integration, release qualification, served code, user acceptance and owner approval have separate records.

## Architecture and reversibility

| Boundary | What crosses it | What stays put |
| --- | --- | --- |
| Controls → [simulation](../../src/simulation.js) | Bounded standard commands and release events | Combat legality, contact results, 60 Hz steps, deterministic RNG, damage, clocks and victory remain in the authority |
| [Durable Object](../../edge/worker.js) → [room client](../../src/rooms.js) | Existing versioned snapshots, deltas, receipts and player-specific views | Ordering, resumption and results stay with the server. No model, renderer, camera or private take enters the wire |
| Match → [Arena](../../src/arena.js) | The current pair, equipment, venue, contacts and exposed presentation clocks | The host owns drawing, interpolation, exposure, spatial mixing and capture. A device failure can fall back without restarting the match |
| [Film selection](../../src/gpu-arena-review.js) → studio | Verified checkpoints and their intervening commands | A private playback cursor owns seeks. The live match stays paused. Historical encoders and readers remain independent |
| Video → [Dockyard](../../tools/dockyard/compile.mjs) | Local, hash-bound pixels and presentation times | An offline fitter generates a short-lived guide for a specific action. A separate review can enable local practice. No camera transform becomes authority |
| Research → [refinement](../../tools/refinement-learning.mjs) | Synthetic CPU matches or separately permitted timing observations | A small local policy only affects a bounded offline probe. Declining, closing or timing out keeps the incumbent CPU |
| Measurements → [desk](../../tools/renaissance/report.mjs) | Same-revision aggregate metrics and digests from bounded local files | No executable input, player identifiers, invitations, video, training data, cloud credentials or authority mutations |

The default play route retains its renderer. Render Lab uses the shared Arena and real fitted fighters for its full-scene lane. Its small reference scene remains a separate measuring instrument. Dockyard uses the same rigs, command replay, IK and surfaces as the active rules. The study is outside ordinary saves and shared rooms. Older rule trees, packaged roster assets and archived recordings remain independent. Disable experiments by closing the secondary pages and local processes. For a source rollback revert the applicable commits in reverse dependency order, rebuild, rerun the same gates and compare content identities. Retain the old deployment and verify first load, cached launch and the room protocol separately under the owner's release procedure.

## Infrastructure and cost

The [existing Cloudflare boundary](../CLOUDFLARE-HEADROOM.md) remains in place. Browser assets stay public and versioned. Durable Objects own admission and matches. Development runs use local Wrangler and isolated Chromium. [Provider dispatch](../../tools/refinement-provider-dispatch.mjs), [scheduled delivery](../../tools/refinement-provider-scheduler.mjs) and [cost controls](../../tools/refinement-provider-budget.mjs) remain independent of the new [private study queue](../../tools/refinement-study-queue.mjs). Do not point a private registry at a public binding.

The local queue suffices for these small runs. An R2 artifact lane would need immutable restricted objects and withdrawal across copies before use. A managed queue or Workflow would need a durable receipt, retry and dead-letter budget, safe replay of each stage and a measured throughput need. D1 would require a metadata ownership and deletion contract. Vector search adds little to a bounded library of sixteen eligible clips. No Workers AI call, new binding, migration, paid compute, public media endpoint or background schedule is part of this implementation. Each change of boundary requires the original privacy, cost, rollback and owner review.

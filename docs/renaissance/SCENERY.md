# Scenery routes from the bell

This [offline recorder](../../tools/renaissance/scenery.mjs) attempts the 40 conditional scenery IDs from the ordinary Singles opening in both seats. It retains the same rules 39 settings, wrestler identities, venues, seed and source attacks as the [arranged comparisons](CONTEXT-ROUTES.md). The comparisons remain independent. Never mix their checkpoints with these jobs.

The 40 goals combine ten articles with four ways of reaching them. The articles are the chair, bin, ladder, door, case, pallet, barricade, table, ring steps and left speaker stack. Each ID describes a **consequence** of a command. Even when every check passes, the recorder gives no additional direct-action credit.

| Suffix | Local sequence after the approach | Source | Defensive fork |
| --- | --- | --- | --- |
| `slam` | Right and Kick | Side Kick | Hold Guard after startup |
| `leap` | Right and Fly | Split Decision | Hold Guard after startup |
| `drop` | Grab, then Guard and Throw | Takedown | Grab in the active lift counter window |
| `crash` | Grab, Gear, then queue Punch | Powerbomb | Grab during the carry escape window before release |

## Reproduce

Use a clean candidate checkout with dependencies installed and a new owner-only output directory outside every checkout. Start at the project root. These commands collect the full schedule, verify it independently, then optionally add and verify fitted evidence.

```sh
node tools/renaissance/scenery.mjs --out /private/tmp/frwf-scenery
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery --verify
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery --fit
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery --fit --verify
```

For a smaller job, start with a single goal and resume with the same directory, Node version and Git revision. Each pick includes both seats. A shard is a one-based partition of the ordered IDs, with at most 40 shards. Run one writer at a time. For example, this sequence verifies one fitted goal and gathers all authority cases in two parts.

```sh
node tools/renaissance/scenery.mjs --out /private/tmp/frwf-scenery-parts --pick env_ladder_drop --fit
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery-parts --pick env_ladder_drop --fit --verify
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery-parts --shard 1/2
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery-parts --shard 2/2
node tools/renaissance/scenery.mjs --resume /private/tmp/frwf-scenery-parts --summary
```

Omit a selection to fill in missing work and collect a report. `--summary` assembles saved rows only. Add `--fit` to require every fitted branch and collect `summary-fit.json`. A whole-job `--verify` needs the corresponding summary to exist first. A missing, changed or stale checkpoint stops the command. Start a fresh directory for a new revision. Checkpoints are immutable, digest-bound to their job and capped at 1 MiB per file. An interrupted seat or fitted branch can be rerun without overwriting finished ones.

## What the records establish

* Each match begins at tick zero in the default positions. The [approach](../../tools/renaissance/scenery-approach.mjs) sends ordinary stick commands for both seats. They form a lane before walking to the fixture. The pallet approach passes around the chair. An off-center approach to portable articles allows for the turn of the receiver's shoulders during a takedown. To reach the ring steps, both wrestlers walk to the apron and use Action to exit one at a time. The engine resolves all collisions and movement of loose gear.
* Each [recording](../../tools/renaissance/scenery-drive.mjs) retains the resolved opening, phased path with actual positions and traveled distances, both actors' press receipts, compressed per-tick command stream and resulting events. The simulation uses a fixed 60 Hz clock and stops by tick 1,024. A phase can time out. The resulting seat remains identifiable on hold. Every branch is replayed independently from the bell against the digest of the entire state sequence. Verification also regenerates the local controls and observations before replaying any saved packet.
* The [shared audit](../../tools/renaissance/routes-context-audit.mjs) checks the owned source start, contact, causally linked surface event, applicable health effects, defense, recovery and a fresh Punch after control returns. An early table fracture can precede its booked landing. A rolling loose piece can react later than the initiating strike. The collision serial and its own timestamp stay separate from the source contact. A successful carry escape must cancel the queued release. It cannot earn credit for a started Powerbomb.
* `summary.json` lists 80 seat rows. `bothSeats` requires two complete primary and defensive pairs, including the actual transition on the specified piece. The `pending` list names every unresolved ID and seat. A successful process exit can still leave holds. `pointGapMm` measures horizontal separation from the event point to the authority footprint. For throws, `backGapMm` also measures the projected back because the boot point may clear a legitimate landing. These two numbers are geometry diagnostics.

## Optional fitted evidence

The [fitted replay](../../tools/renaissance/scenery-fit.mjs) regenerates the controller sequence and replays the verified packets again. It samples contiguous poses from four ticks before the approach settles through the next accepted action. A change to the serialized match during observation is an error. Per-branch fit files retain the asset digests, world-space joint samples, equipment transforms, exact event serials, observed support on applicable throws and fitted boot distances for strikes. Both Split Decision boots are measured. The table uses its real folding leaves. A broken pallet loses its intact mesh, so its pre-break distance remains available while the transition reports `surface-replaced`.

The [mesh observer](../../tools/renaissance/scenery-mesh.mjs) uses the local venue GLBs and generated section geometry. At the source event and around the surface transition it finds the nearest vertex of the receiver's primary posed skin to a triangle of the displayed article. A defensive branch measures proximity around the response instead. Splinters are excluded. Each sample stores the vertex, dominant joint, triangle, world points and distance. A missing surface gives a null gap. Distances in meters bound surface separation from above and do not measure signed penetration, cloth, occlusion or rendered pixels.

The fitted report keeps `measuredTransitions`, `skippedFits` and `fitFlags` separate from authority results. Inspection flags include gaps over 0.10 m for the sampled meshes and 0.45 m for source joints. No flag implies a gameplay change or a review decision. Physical devices, real-time input, camera and audio evidence, broader matchups, blind review and the [engineering receipts](../TESTING.md#engineering-acceptance-before-user-testing) remain separate.

Run the focused tests with `node --test --test-concurrency=1 tests/renaissance-scenery.test.js tests/renaissance-scenery-fit.test.js`.

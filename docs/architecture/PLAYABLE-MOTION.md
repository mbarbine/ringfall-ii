# Play the replay

**Moonshot** · Give a player the controls at a memorable moment, let them change a decision and show why the bodies, the contact and the match changed. Make those seconds convincing from the hard camera, from the mat and at arm's length. A coach should be able to stop on the grip and ask what the game actually knew.

The creative target is live-action wrestling with exceptional player agency and surprise. The owner's “better than GTA 6” benchmark is an ambition. There is no matched comparison, perceptual study or photorealism result. The first engineering question is narrower. **Can I save myself from this Slam, and can the replay prove it was my input?**

[Run the local lab](../../tools/dockyard/README.md) · [Evidence and open failures](PLAYABLE-MOTION-EVIDENCE.md) · [Platform charter](../COMBAT-SIMULATION-PLATFORM.md) · [Quality bar](../CINEMATIC-QUALITY-BAR.md)

## What changed our priorities

- A complete clock can hide sparse observations. The private author reports 61 pose-guided pictures across 2,161 and nine completed guides. Even if verified, that would say little about simultaneous wrist visibility, depth or load. Budget capture around missing evidence at the grip, lift and recovery.
- A solved wrist target can put a hand inside a body. The fitted skin audit catches surface crossings that a joint residual misses. A projected center inside a boot hull can coexist with an implausible fall. Keep those tests independent.
- A plausible counter needs a legible opening. Moving one legal press by a tick at the boundary can switch a throw to a reversal. A cue drawn from a hard-coded duration would be wrong for one of the initiators.
- Cinematic playback can hide a bad handoff. Keep normal speed, a fixed shared lens, an unaffected input clock and an unmodified control. Spend slow motion and close-ups on review after control has returned.
- Diversity is useful when choices and openings differ for understandable reasons. Measure repeated openings, long runs and who had an opportunity to respond. A higher move count can hide long runs of the same attack.

## Architecture

The two inputs to the system are independently reproducible. A video enters the evidence path. Only a legal command pair enters match authority. The optional source binding belongs to review. The two takes in the playable exercise are generated from scratch without attached media.

```mermaid
flowchart TD
  V["Authorized local take + deadline"] --> P["Decode PTS, visibility, cuts, identity"]
  P --> I["Image-only review"]
  P --> G["Source-linked guides + gaps and masks"]
  G --> N["Existing v2 and fitted-native jobs"]
  N --> B["Explicit clip, actor, side and event binding"]
  C["Opening, seed and two commands per tick"] --> S["Existing rules 39 step at 60 Hz"]
  S --> T["Tape + receipts + events + recovery"]
  T --> A["Original chronological pose on both rigs"]
  T --> R["Replay from start with one response changed"]
  R --> D["Verify prefix, credit, outcome and both recoveries"]
  A --> D
  A --> F["Offline guide and authored corrections"]
  B --> F
  F --> Q["Independent FK, skin, support and hand checks"]
  I --> M["Local 3D review with optional video"]
  Q --> M
  D --> W["Playable review, fixed view or cinematic replay"]
  D --> E["Scripted evaluation only"]
  E --> H["Failures and held candidates inform the next pass"]
  Q --> H
```

The lower comparison has two separate executions. A local session holds the attempt, opposing take and score in memory until exit. A command-line experiment generates its own scripts and independently recomputes them. There is no route from personal attempts, camera state or video into the experiment, training or live combat.

### Reuse and ownership

| Boundary | Existing authority | Addition and limit |
| --- | --- | --- |
| Footage and motion | [AI Training architecture](../evidence/ai-video-pipeline/ARCHITECTURE.md), [native fitting](../evidence/ai-video-pipeline/NATIVE-FITTING.md), BVH adapter and existing job verifier | [Dockyard pipeline](../../tools/dockyard/pipeline.py) verifies the complete original bundle or calls it. The intake guard supplements shot warnings. A keyed binding links only an explicitly reviewed window. No new video decoder, anonymous relabeling or second skeleton format. |
| Capture and rig history | [Original FRWF1 pin](https://github.com/mbarbine/platphorm-frwf/tree/7b11c651b4d881f51f0581bfc4b0b412e327d2b7), shipped hand posing, [grip continuity](../../tools/grip-continuity.mjs) and the current actor loader | Preserve the indexed hand and boot, heel/toe and hand-brace checks. Derive regions from current skin weights. Old vertex numbers, bind axes and character assets stay with their original rigs. |
| Legal fights | [Simulation](../../src/simulation.js), [grip policy](../../src/grip-policy.js), [next-tick advice](../../src/grip-defense.js), input receipts and the existing replay adapter | [One exchange driver](../../tools/dockyard/episode.js) for both scripted and interactive moves. Fresh state, identical options and fixed steps. No new move, balance rule, random draw, outcome injection, replay codec or network type. |
| Teaching | [Throw clinic](../../src/throw-clinic.js) teaches offensive throws, [counter clinic](../../src/counter-clinic.js) teaches strike responses, [open mat](../../src/open-mat-drill.js) supplies a partner | [Practice](../../tools/dockyard/practice.js) isolates the defender's decision and contrasts fitted outcomes. A single button sends Guard + Grab in this lab only. Gym progress, bindings and stored settings stay untouched. |
| Movement | [Native fit](../../tools/refinement-video/native-fit.mjs), [continuity](../../tools/grip-continuity.mjs), grip sequence, pose handoff, foot slide and surface geometry | [Fit](../../tools/dockyard/fit.js) captures chronological poses and [bridge](../../tools/dockyard/bridge.mjs) uses the shared verifier. Corrections are separate review variants. Practice shows the original fitted player motion, including its defects. |
| Presentation | [Highlight desk](../../src/highlight-desk.js), [stage](../../tools/dockyard/stage.js) and the same local viewer | Stable live ringside view. Reuse snapshots for matched seeking. Use the same fixed-camera envelope for both outcomes. Each highlight has its own cut and rate plan. Disable the alternate skeleton on moving highlights. |
| Evidence | [Gameplay evidence](../../src/gameplay-evidence.js), [input replay](../../tools/refinement-video/runtime-adapter.mjs), [episode features](../../tools/dockyard/dataset.mjs), core fight-lab cohorts | [Decision study](../../tools/dockyard/decision-report.mjs) adds paired interventions, receipts, first fitted response and return to control. It never reads browser or personal tapes. Related cases share one development group. |

### Three clocks, three kinds of evidence

1. **Video** uses decoded presentation times, frame identities, pixel space and an original deadline. An annotation is an observation in image space. Confidence attaches to its method. Preserve occlusion, which side was in view, uncertain identity, cuts and the original samples. A resampled or gap-filled joint carries references to supporting observations. Leave unbounded, crossed, ambiguous or disconnected spans unknown.
2. **Match** uses integers at 60 Hz. The action resolved by the game, who received credit and when control returned are facts about that simulation. A rendered joint, authored support, a fitted body margin and a distance to a solver target are model outputs. No forces, human masses, unseen local rotations or ground truth contacts can be read out of a broadcast.
3. **Display** presents cached ticks at independent rates. Source overlay is off by default. Without a camera solution, use the labeled image and declared mapping uncertainty. Pause on a long decision frame. Record the actual game tick, separately from time spent displaying it. A headless comparison cannot measure a controller-to-photon interval.

## Roadmap and explicit decisions

These are work packages for the lab. The [existing release batches](../FRWF2-MASTER-EXECUTION-PLAN.md) retain their names and authority. All future numerical targets below are proposed pilot gates, to freeze with the listed owners before scoring a new take.

| Phase and owner | Entry and work | Evidence needed to advance |
| --- | --- | --- |
| **1 · Save the Slam** — motion and gameplay tools | Start from the integrated Dockyard and AI Training tools. Rehearse one front grip against both initiators at both distances. Change one guard-grab command. Compare the result at a common tick and export scripted development examples. | Eight original episodes byte-stable under the pinned runtime. Independently replay all 116 full trials. No mismatched state or cue. No fitted difference before the intervention above 0.1 µm. Both players regain control. Keyboard and touch rehearsal, reduced camera motion, interrupted score exclusion, no storage. See the [run](PLAYABLE-MOTION-EVIDENCE.md) for limits. |
| **2 · Earn the close-up** — capture, animation and physics | Clear rights and match the real job hashes first. Capture a synchronized paired reference with a calibrated side view and a second view withheld from fitting. Mark fingers, boots, occlusion and contact intervals with two independent reviewers. Revisit the turn at recovery and the crossing palms before expanding the catalog. | Report disagreement and unknowns alongside errors. No new crossings, planted drift, continuity alerts or below-plane vertices. Eliminate the known carry crossings without exchanging them for a broken wrist target. Count **all** grip and support samples in both seats and starts. Qualify the held turn, G02 and each missing joint independently. No release if contact remains indeterminate. |
| **3 · Make the next decision matter** — combat, AI and playtest | After the grip passes, compose existing legal entries, struggles, escapes and recoveries into short branching exchanges. Use strategy and context for variety. Keep the player able to read, cancel or defend when the rules allow. | Paired seeds, reciprocal seats, unseen matchup groups and venue/difficulty strata. Compare worst repeat run, openings, transfer of control, lulls, finish distribution and input opportunities. Require unchanged historical tapes and no new stalls. Blinded human evaluation of clarity, surprise, fairness and desire to replay is a separate gate. |
| **4 · Make it convincing under scrutiny** — art, rendering, cinematography and accessibility | Once weight and timing survive a wide shot, commission authorized likeness, scan-calibrated roughness and pore normals, eye wetline, expression shapes, grooming, cloth and sweat. Frame the grip and transfer, hold the landing, then restore the wide shot. | Matched normal-speed and slowed views, reversible fixed angles, moving close-ups under hard and soft light, temporal shimmer and frame-time distributions on real desktop and touch devices. Score body visibility, contact readability and perceived realism blind. Qualify motion reduction, camera occlusion, sound, blood settings and hardware budgets separately. |
| **5 · Admit only what survives** — evidence custodian, QA and release owner | Require a source manifest, withdrawal handling, grouping, independent holdouts, an input-compatible adapter and reversible fallback. A training decision is independent of a runtime decision. | Historical and network conformance, device evidence, user testing and owner approval under F00–F10. No promotion or model fitting follows from a green lab result. |

### Next experiment for animation

Keep the command tape and matched camera fixed. Segment the take at observed contacts and cuts. Use a robust reprojection loss on eligible visible samples, constrained local rotations and fixed fitted segment lengths. Add friction-aware foot locks only during supported stance. Use a bounded, two-body solve against the actual hand surfaces and boot geometry. Penalize penetration, palm separation, slip, acceleration spikes and deviation from the unmodified goal separately. Scoring must happen **after** the final floor and support operations. Record the full tradeoff curve, including failed takes, for both initiators. Withhold a camera and contact labels from the solver. If the improvement disappears there, retain the original pose.

The material priorities follow the evidence. Pore relief is useful only if it stays registered to the face through a turn and under changing light. A slow push-in that exposes a palm embedded in a sleeve is a useful diagnostic, even when it fails as a hero shot. The default live camera must still leave the defensive cue readable.

## Boundaries and rollback

The viewer has a separate `/motion-lab` entry and an isolated loopback server. The main match entry does not launch the lab. The exercise accepts no media, will not persist a personal take and has no network or training sink. Keep licensed originals, annotations, private coordinates, source jobs and derived evidence out of Git, public directories and uploads. Honor the original nonrenewing deadline and withdrawal. The 12-hour raw training and replay limits continue where applicable. Expiry enforcement stops use and does not establish deletion or consent.

Detach the source and stop the local server. Revert the route build change and rebuild to remove the public page. In Git, inspect later consumers, then revert the lab changes in reverse dependency order on a new branch. Keep upstream native fitting, release history, source pins and other people's work. Never rewrite shared history or regenerate old evidence to erase drift. Re-run the affected commands and inspect the build for accidental lab assets. No live match migration, new saved-game schema or rollout switch is needed.

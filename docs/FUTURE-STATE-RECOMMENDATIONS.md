# FRWF2 Unleashed — future gameplay and technology recommendations

## December 26 implementation authorization

The complete development roadmap is approved. Develop the previously deferred infrastructure, player-informed AI, cinematic realism, media streaming, gameplay and platform candidates as resources permit, with measurable qualifications before live promotion. [AI refinement and scheduling](AI-REFINEMENT-AND-SCHEDULING.md) maps the actual offline implementation and proposed Cloudflare adapters; [headroom](CLOUDFLARE-HEADROOM.md) records the tested candidate and provider visibility gaps. Historical proposals below remain proposals until supported by current execution evidence.

**Expanded strategic companion:** [Combat simulation platform](COMBAT-SIMULATION-PLATFORM.md) · [Cinematic quality bar](CINEMATIC-QUALITY-BAR.md) · [Full repertoire strategy](COMBAT-REPERTOIRE-STRATEGY.md) · [Living world and traversal](LIVING-WORLD-AND-TRAVERSAL.md) · [AR architecture](SPATIAL-AR-ARCHITECTURE.md) · [Eight supplemental PNGs](architecture/platform/README.md). Existing recommendations remain applicable; expanded targets are separately gated.

**Proposed architecture review, December 21, 2026.** Source baseline c9d239c6d0d4379bd59c168b85dea62bae91ee83. This is a recommendation set, not an implementation or promotion decision. The [feature-freeze plan](UNLEASHED-1.0-EXECUTION-ROADMAP.md) and [current gaps](CURRENT-STATE.md) govern work now; owner approval is required before post-freeze scope. Existing 539 documented registry entries, 23 built-ins and five venues are the immediate closure obligation; refresh on exact SHA.

[21-phase architecture atlas](architecture/README.md) · [Offline searchable gallery](architecture/index.html) · [JSON specification](architecture/future-state.json) · [PNG integrity manifest](architecture/png-manifest.json).

## 1. Strategic recommendations

Prioritize responsive input, physical contact, believable recovery and an intelligible camera before additional content. Keep the deterministic simulation rather than replacing the game engine; make animation, physics, renderer, audio, multiplayer and tools consume one versioned action/contact contract. Stabilize existing controls and gameplay first, then prove a two-hero / one-venue FRWF vertical slice with original capture and scale only what passes. Prefer component replacement through explicit interfaces and measured comparisons over wholesale rewrites.

| Decision | Recommendation | Why / gate |
|---|---|---|
| Control | Physical edge ledger with explicit directional precedence and legal contextual fallback | Preserves agency; ten eligible taps = ten distinct attempts |
| Simulation | Fixed 60 Hz deterministic authority, immutable outgoing rules snapshots | Replay, room parity and predictable outcomes |
| Animation | Authored mocap + phase-aware matching + retargeting + IK + bounded physics | Organic human motion without surrendering contact/authority |
| 3D | Three.js retained; profile native WebGPU and existing WebGL fallback | Avoid engine replacement before measured production parity |
| Multiplayer | Server-authoritative DO; sequenced inputs, interpolation, bounded visual reconciliation | Consistency and reconnect fairness |
| Assets | Original FRWF capture, content-addressed derived binaries, glTF/GLB, LOD and texture compression | Identity, provenance and efficient delivery |
| Intelligence | Visible-state deterministic local inference; offline model analysis | Tactical variety without cheating or remote hot-loop dependencies |
| QA/tooling | Schema-driven coverage, replayable failure capsules, local/CI browser traces and physical review | Repository becomes an inspectable engineering demonstration |

## 2. Combat, input, combinations and damage — phases 1, 7, 15, 16, 17

![Combat input architecture](architecture/png/01-combat-input.png)

Refactor incrementally around the existing capture/command/receipt pipeline, action instances and resolved events. Keep requested input separate from translated native command, target/floor ownership, start tick, contact ordinal, terminal status and recovery. Use a versioned action catalog with explicit applicability, phase markers, legal branch/cancel windows, paired receiver state, contact anchors and presentation references. A local reservation is not an authoritative receipt. No new input mapping just to satisfy a catalog row. Respect explicit legal modifiers and actual hit/block/miss/evade; do not automatically land blows.

- First reproduce the ~5-second freeze with independent authority/render/input/frame clocks and external trace; resolve cause, not just exception containment. Then address dropped edges, lock-on vs physical grip ownership, circular holds, legal lift/slam/escape and paid-grip zero reserve.
- Qualify Run–Kick–Run, P–K–P–K, P–K–H–K and P–P–P–K–P–K, running/jump/rebound, neutral/explicit directional strikes and every existing mixed route. Maintain held movement through recovery; preserve earlier eligible attacks.
- Physical response should reflect region, direction, momentum and balance; a low kick may produce a stumble, knee drop, stagger or full fall depending on resolved conditions. Do not invent damage, teleportation or always-on knockdowns.
- Paired transitions: one owner and receiver, matched phase, explicit escape/counter priority, stable root/hand support, actual single impact, valid release. Ground and mount must preserve defender agency. Qualify all existing rope/apron/climb/dive routes and four sides/corners before expansion.

Proposed evidence identity (not a current wire schema):

```text
matchId + rulesEpoch + actorSlot + pressId
  -> actionInstance + selectedMove + targetSlot
  -> contactOrdinal + outcome + tick + loss/cost
  -> receiver reaction + submittedPoseTick + recovery
```

[Injury/stamina PNG](architecture/png/07-injury-stamina.png) · [Mixed attacks PNG](architecture/png/15-strike-chains.png) · [Ground pairs PNG](architecture/png/16-ground-pairs.png) · [Ropes/aerial PNG](architecture/png/17-ropes-aerial.png) · [Coverage](GAMEPLAY-COVERAGE.md).

## 3. Animation, hybrid physics and original FRWF motion — phases 2, 3, 18

![Animation and mocap architecture](architecture/png/02-animation-mocap.png)

Build the motion library as an offline asset product with approved source takes, calibrated floor/scale, matching actor/receiver clips, contact/anticipation/release markers, support feet, root path, skeleton/rig version and provenance. Use Blender or an evaluated DCC; compare optical, suit and calibrated multiview solving on a safe pilot. Preserve original FRWF photography, real camera metadata and separate clean foley; photography alone is not mocap. Publish derivatives only with appropriate rights; keep raw identifiable masters private. See [capture plan](FRWF-CAPTURE-PRODUCTION.md).

```mermaid
flowchart TD
  Raw["Original paired takes / photos / audio"] --> Solve["Offline solve + rig authoring"]
  Solve --> Index["Approved clip metadata / pose feature index"]
  Authority["Existing authority: move, phase, target, contact"] --> Selector["Legal phase-aware motion choice"]
  Index --> Selector
  Selector --> Warp["Bounded root / phase retargeting"]
  Warp --> IK["Paired hands / boots / head + support"]
  Event["Actual contact / mass / surface"] --> Physics["Bounded active response"]
  IK --> Physics
  Physics --> Final["Final skeletal pose"]
  Final --> RigQA["Clearance, support, contact and normal-speed review"]
  Selector -->|missing clip| Fallback["Qualified procedural pose"]
  Fallback --> IK
```

Separate deterministic authority root and collision from visual secondary physics. Profile a small active-body solver with joint limits, mass and support; consider WASM physics only if benchmark and determinism boundary justify it. Motion matching must search only legal approved candidates and be deterministic or record visual selection identity. Never replace the entire procedural repertoire at once. Use root/phase warp limits and clip transition checks; reject invalid clip mappings. Evaluate mismatched sizes, back/side falls, hair/clothing, prone and outside surfaces. A zero IK-target residual does not establish skin contact.

[Hybrid physics PNG](architecture/png/03-hybrid-physics.png) · [Asset pipeline PNG](architecture/png/18-asset-production.png). Milestones 0.7 Kinetic / 0.8 Cinema after freeze; original charter 1,000 approved clips/variations target is not count of duplicate exports.

## 4. Rendering, 3D art, performance and tooling — phase 4

![3D rendering and performance architecture](architecture/png/04-rendering-3d.png)

Retain Three.js and existing production paths. Use a reproducible two-character scene and full arena comparisons for native WebGPU vs WebGL; stock material lab is not full shader parity. Adopt original character meshes and likeness, correct topology/weights, separate skin/eyes/hair/cloth and terrain/props, physically based materials, controlled HDR lighting, tier-aware shadows/reflection/occlusion and authored four-level LOD. Use glTF/GLB with tested mesh compression and KTX2/Basis textures where the existing pipeline can support them. Load selected wrestler/venue first; content-address hashes, deduplicate resources and release on rematch. Validate decode/GPU memory as well as network bytes.

Proposed profiling envelope, not measured benchmark:

| Budget | Initial desktop target |
|---|---:|
| Frame at 60 FPS | 16.67 ms |
| GPU geometry + lighting | 4.5 ms |
| Shadows + reflections | 4.0 ms |
| Postprocessing | 3.0 ms |
| Particles/atmosphere | 2.0 ms |
| UI/compositing | 1.0 ms |
| Headroom | 2.17 ms |

CPU and GPU overlap; separately measure CPU simulation, input service, pose/IK, draw submission, GPU elapsed if supported, p50/p95/p99 frame intervals, long tasks, memory/GC, asset decode, cold/warm loads and device thermals. Fix frame stalls before adding visual complexity. Mobile sustained 30+ FPS target and frame budget 33.33 ms; adapt quality/resolution without changing authority tick or contact timing. Test WebGL fallback on native devices, not just SwiftShader. Profile using browser performance traces, renderer counters, current render lab/GPU arena and actual original assets. Proposed hero budgets from charter: 60k–120k triangles, 40–60 face blendshapes, 2K–4K textures, 80–150 joints and four LODs, conditional on measurement.

```mermaid
flowchart LR
  P["Frame / thermal profiler"] --> Q["Bounded quality controller"]
  Q --> L["LOD / resolution / shadow budget"]
  L --> GPU["Native GPU or WebGL fallback"]
  A["60 Hz authority"] --> Pose["Pose / contact time"]
  Pose --> GPU
  GPU --> P
  Q -. never changes .-> A
```

## 5. Cinematography, audio, venues and objects — phases 5, 8, 9

![Cinematic broadcast architecture](architecture/png/05-cinema.png)

Build one event cue interface for resolved contact, landed impact, ropes, objects, crowd and reaction; startup/lift announcements do not create landed impact cues. Preserve live player-safe camera ownership and visibility. Film mode uses event-driven shot choices, edit decisions, replay segments and original camera references, not fake hit or slow-motion scheduling in normal combat. Qualify rapid combo, uppercut, sweep, running attack, grapple struggle, slam, reversal, near-KO and miss. Collect original FRWF crowd/rope/cloth/footstep/controlled impact sound and venue photography. Separate impact, crowd, music and commentary buses; respect mute, reduced motion, blood and quality toggles.

Existing props should share a finite ownership/contact lifecycle (free, held, released, collided, settled/broken); exact existing move ID, target, damage and event-linked debris. Qualify chair/bin/table and existing routes, actual collision and obstruction. Crowd instancing/LOD, real venue materials and occlusion keep faces and contact readable. Five existing venues before new venues. [Environment PNG](architecture/png/08-environment.png) · [Venue/audio PNG](architecture/png/09-venues-audio.png).

## 6. AI, simulation and agentic tooling — phases 6, 14

![Agentic Fight Lab architecture](architecture/png/14-agentic-fight-lab.png)

Keep AI tactical decisions bounded, visible-state, seeded and legal. Separate intent belief from move selection and outcome. Compare candidate vs classic across unseen mirrored seeds, both seat directions, roster pairings, venue, guard/retreat, repeat rates and lulls. Existing offline candidates remain held; no remote LLM in the simulation loop. Use AI for offline evidence classification, defect prioritization, documentation and lawful capture annotation with rights. No privileged pending input, no unobserved wins, no experimental promotion.

Recommend a single machine-readable scenario/coverage register with versioned seeds and expected outcome, reproducible failure capsule (exact SHA, commands, settings, asset hashes, observed events, trace/clip), and independent verification agent. Agent work packages claim files, reproduce baseline, propose bounded patch, run actual tests, reconcile main and submit evidence. Use existing Fight Lab/card/rematch/rig/Playwright tools rather than create redundant infrastructure. Expand gate checker 11–20 and wrapper receipt forwarding (G10) after tests. Fail closed on missing/incorrect evidence. Do not let a dashboard manufacture passing receipts. [Combat AI PNG](architecture/png/06-combat-ai.png) · [Agent guide](AGENTIC-DEVELOPMENT.md) · [Tools](../tools/README.md).

## 7. Multiplayer, Cloudflare and spectator continuity — phases 12, 13

![Cloudflare and multiplayer architecture](architecture/png/13-cloudflare-multiplayer.png)

Retain existing Worker/DO ownership and versioned rules. Propose sequenced client input, monotonic receipt IDs, bounded snapshot buffer, interpolation and client-only presentation reconciliation. Never let a client rewrite HP, winner, authoritative position or contact. Avoid promising rollback netcode before deterministic tape/packet and latency study. Reconnect restores session ownership and clears stale held-input leases; admission limits, version mismatches, duplicate/out-of-order input, packet loss, reconnect and forfeit tested on both seats and tag where supported.

```mermaid
sequenceDiagram
  participant A as Client A
  participant W as Worker admission
  participant R as RingRoom DO
  participant B as Client B
  A->>W: Authenticated seat / compatible epoch
  B->>W: Join and version check
  W->>R: Route owned sessions
  A->>R: Sequenced command + lease
  B->>R: Sequenced command + lease
  R->>R: 60 Hz deterministic tick
  R-->>A: Tick / receipt / resolved events
  R-->>B: Tick / receipt / resolved events
  Note over A,B: Interpolate only; no client damage authority
  A->>R: Reconnect / last acknowledged sequence
  R-->>A: Current owned snapshot; reject stale input
```

Measure real WAN RTT/jitter/loss, frame age, sequence gaps, lease expiry, correction magnitude, server tick duration, active DO cost and spectator freshness. Suggested *test conditions* 20/60/120/200 ms RTT, jitter 0/20/50 ms, loss 0/1/3%, short/long disconnect, not promises of support. Establish acceptance per measured fairness and responsiveness. Hosted show should use scheduled bounded authoritative bouts, replay/clip identities and health/cost, not an indefinitely rendering browser. Require 24-hour soak. Existing static delivery stays primary during freeze; after approval test private R2 overlay with byte/Range/ETag/fallback and rollback. No automatic D1/Queues/Workflows provision. [FRWF Live PNG](architecture/png/12-frwf-live.png) · [Cloudflare architecture](CLOUDFLARE-ARCHITECTURE.md).

## 8. Modes, world and integration — phases 0, 10, 11, 19

![Repository and integration architecture](architecture/png/00-repository-integration.png)

Build capability/route matrix for each existing match launcher, Open Rules, training, customization, career/cup, tag/royale, current world and film/exhibition. Define explicit mode contract (rules, eligible commands, seed, participants, persistence, result ownership and return route), not parallel hidden authority. Duplicate result must not advance progression twice; save migration and archived rules immutable. Existing Showground: gate discoverability, collision, checkpoint and return to booking. Later connected districts (1.1+ owner gated) use small dense world graph and explicit activity/room handoff rather than inventing unbounded world state.

[World hub PNG](architecture/png/10-world-hub.png) · [Modes PNG](architecture/png/11-modes-progression.png) · [Connected world PNG](architecture/png/19-world-expansion.png).

## 9. Release, performance and repository as a technology demonstration — phase 20

![Release quality architecture](architecture/png/20-release-quality.png)

Use real exact-SHA receipts, all existing suite and historical snapshot checks, Playwright normal input journeys, actual rendered rig and physical hardware proof, 10-minute match / 30-minute rematch / 24-hour exhibition, human review and owner-approved serving identity/rollback. 100,000+ automated bouts is original major-cycle target; no fake pass or synthetic screenshot. Build CI evidence dashboard only from real receipts, distinguish component/selector/authority/rig/browser/device/human/production.

The atlas itself is an example of artifact-driven development: structured source JSON, deterministic dependency-free PNG renderer, SHA-256 manifest and offline searchable HTML with no API. Reproduce via `node tools/architecture-atlas.mjs` and verify via `node tools/architecture-atlas.mjs --check`. The PNG images illustrate logical responsibilities; detailed diagrams in these docs specify branching/network ownership. The gallery is a docs artifact, not a production route or performance benchmark. Future recommendation: extend this pattern into route coverage/receipt visualizer generated from actual evidence, validate links and manifests in CI separately from gameplay gates, and retain exact revision history.

## 10. Execution priority

1. **Now:** F00–F10 stabilization, exact tests, input/lock/contact and existing feature closure. No new runtime features. Prepare FRWF capture and rights offline.
2. **After freeze approval:** 0.6 Impact core vertical slice; 0.7 Kinetic motion pilot; 0.8 Cinema real photo/skin/material/audio/camera and native GPU proof.
3. **Then:** 0.9 Intelligence calibrated opponents and existing object/mode integration; 1.0 production qualification, actual FRWF creative and human review. Additional world districts after separate 1.1+ gate.

No newly benchmarked hardware, implemented runtime feature, provisioned service, captured performer footage or release acceptance is claimed by this recommendations pass. See [roadmap](UNLEASHED-1.0-EXECUTION-ROADMAP.md), [testing](TESTING.md), [current state](CURRENT-STATE.md) and [full atlas](architecture/README.md).

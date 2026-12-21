# FRWF2 future-state architecture atlas

## Supplemental platform annexes

[Eight new architecture diagrams](platform/README.md) cover portable combat SDK, cinematic realism, complete repertoire, living world, aerial/climbing, AR, fictional impact and cross-host integration. A-series labels are annexes, not replacements for phases 0–20. [Expanded charter](../COMBAT-SIMULATION-PLATFORM.md).

**21 proposed architecture flows · phases 0–20.** All diagrams describe recommendations, not implemented or qualified features. The [feature freeze](../UNLEASHED-1.0-EXECUTION-ROADMAP.md) remains binding; see [current gaps](../CURRENT-STATE.md) and [detailed recommendations](../FUTURE-STATE-RECOMMENDATIONS.md). Open the [offline searchable gallery](index.html) from a full checkout, or browse the PNGs below. Machine-readable [specification](future-state.json) and [SHA-256 manifest](png-manifest.json) are checked in. Each image is 1600×960, generated without external dependencies.

```sh
node tools/architecture-atlas.mjs
node tools/architecture-atlas.mjs --check
```

Only change the source JSON/renderer, regenerate and review the assets. The generator verifies exact PNG bytes and manifest; diagrams are logical flow illustrations, not import or deployment graphs. Existing runtime is unchanged.

## Phase 00 — Repository and integration

![Proposed Repository and integration architecture](png/00-repository-integration.png)

**Recommendation:** Pin exact revision and asset manifest; partition ownership; generate the docs and evidence from one model.

**Guardrail:** No force push, no missing binary substitution, no unqualified runtime merge.

**Acceptance:** Clean SHA; archive and art checks; no undocumented feature or evidence drift.

**Dependency:** F00 / G02 / G03

## Phase 01 — Combat input and authority

![Proposed Combat input and authority architecture](png/01-combat-input.png)

**Recommendation:** Separate physical capture, legal intent, action instances and contact; preserve native inputs and distinct attempts.

**Guardrail:** Explicit legal direction wins; no silent dropped edges or guaranteed hits.

**Acceptance:** Ten eligible presses yield ten visible attempts; p95 eligible start <=100 ms.

**Dependency:** F01-F03 / G04

## Phase 02 — Animation and motion capture

![Proposed Animation and motion capture architecture](png/02-animation-mocap.png)

**Recommendation:** Build phase-aligned motion matching and paired clip library from FRWF capture, with existing procedural fallback.

**Guardrail:** No animation shortening or changes to authority just to fit a clip.

**Acceptance:** Measured support, transitions, matched pairs and normal-speed creative approval.

**Dependency:** F07 / 0.7 Kinetic

## Phase 03 — Hybrid character physics

![Proposed Hybrid character physics architecture](png/03-hybrid-physics.png)

**Recommendation:** Keep deterministic kinematic root; evaluate bounded active-body solver with joint limits, floor and pair constraints.

**Guardrail:** Presentation physics cannot decide damage or change match outcomes.

**Acceptance:** Stable mass-dependent falls, no severe clipping, slide or solver instability.

**Dependency:** F05 / F07 / 0.7

## Phase 04 — 3D graphics and performance

![Proposed 3D graphics and performance architecture](png/04-rendering-3d.png)

**Recommendation:** Profile original character assets, four LODs, PBR skin/eyes/hair and venue materials; test WebGPU against WebGL.

**Guardrail:** GPU tier changes detail only, never authority; preserve working fallback.

**Acceptance:** Named desktop 60 FPS and mobile 30+ FPS targets; actual native GPU parity.

**Dependency:** F07-F08 / 0.8 Cinema

## Phase 05 — Cinematic broadcast and replay

![Proposed Cinematic broadcast and replay architecture](png/05-cinema.png)

**Recommendation:** Separate player-safe camera from spectator/film director; use real FRWF photography and edit references.

**Guardrail:** Camera, slow motion and replay cannot steal live input or pause authority.

**Acceptance:** Nine existing scenarios, unobstructed action and synced A/V; approved real-footage comparison.

**Dependency:** F08 / 0.8 Cinema

## Phase 06 — Combat intelligence and agents

![Proposed Combat intelligence and agents architecture](png/06-combat-ai.png)

**Recommendation:** Use bounded Bayesian observation, calibrated legal utility and seeded opponent personality; offline model analysis only.

**Guardrail:** No remote LLM or privileged player input in the combat loop; no experimental promotion during freeze.

**Acceptance:** Unseen mirrored cohorts, human counterplay, no seat-order regression or repetition loops.

**Dependency:** F02 / 0.9 Intelligence

## Phase 07 — Injury, stamina and impact

![Proposed Injury, stamina and impact architecture](png/07-injury-stamina.png)

**Recommendation:** Reconcile event loss and action cost, regional wear and pose response; distinguish legal chip and damage-free escape.

**Guardrail:** Paid grip does not incur new fatigue; no damage on explicit misses, no duplicate contact charges.

**Acceptance:** Per-target HP/cost ledger and realistic region/direction recovery; blood off remains effective.

**Dependency:** F04-F05 / G06

## Phase 08 — Interactive environments

![Proposed Interactive environments architecture](png/08-environment.png)

**Recommendation:** Unify existing object ownership and material contacts; validate actual chair/bin/table routes before expanding.

**Guardrail:** No proxy landing counts as a real object interaction; deterministic ownership and debris.

**Acceptance:** Hit/miss, grip/collision, release and replay/room parity across supported props.

**Dependency:** F05 / F09 / 0.9

## Phase 09 — Venues, crowds and spatial audio

![Proposed Venues, crowds and spatial audio architecture](png/09-venues-audio.png)

**Recommendation:** Use FRWF photos/materials, layered spatial audio, crowd cue propagation, optimized instancing and occlusion.

**Guardrail:** No independent fake impact cue; crowd and effects cannot hide contact or affect authority.

**Acceptance:** All five existing venues, device listening, mute/reduced motion and performance.

**Dependency:** F08-F09 / 0.8

## Phase 10 — Open-world hub and traversal

![Proposed Open-world hub and traversal architecture](png/10-world-hub.png)

**Recommendation:** Make current walkable hub and gates reliable, use explicit match entry and checkpoint recovery.

**Guardrail:** Do not expand world districts until core signoff; separate exploration from ranked authority.

**Acceptance:** All current routes, collisions, booking and return/save paths; no new gated content.

**Dependency:** F09 / 1.1+ gated

## Phase 11 — Modes, progression and identity

![Proposed Modes, progression and identity architecture](png/11-modes-progression.png)

**Recommendation:** Use a capability matrix and versioned mode contracts for current launchers, creation, career and progression.

**Guardrail:** No new modes during freeze; progress once per validated result, not per replay.

**Acceptance:** All existing modes, custom roster, save migrations, rematches and duplicate-result checks.

**Dependency:** F09 / 1.0

## Phase 12 — FRWF Live and spectator experience

![Proposed FRWF Live and spectator experience architecture](png/12-frwf-live.png)

**Recommendation:** Run hosted scheduled cards with bounded authority lifecycle, event-led direction and reconnect-safe spectator state.

**Guardrail:** No unattended browser required as authority; no model-generated unobserved results.

**Acceptance:** 24-hour hosted soak, fresh health, reconnect, nonrepeating cards and cost telemetry.

**Dependency:** F09-F10 / 1.0

## Phase 13 — Cloudflare and multiplayer

![Proposed Cloudflare and multiplayer architecture](png/13-cloudflare-multiplayer.png)

**Recommendation:** Retain Worker and five DO roles; improve sequenced inputs, interpolation, reconnect and versioned assets. Gate R2 later.

**Guardrail:** No R2/D1/queue provisioning or billing changes now; no client authority or live AI dependency.

**Acceptance:** WAN, lease/reconnect, exact served assets, rollback, active DO cost.

**Dependency:** F10 / G09-G11

## Phase 14 — Tooling and agentic Fight Lab

![Proposed Tooling and agentic Fight Lab architecture](png/14-agentic-fight-lab.png)

**Recommendation:** Automate scenario inventory, issue localization, deterministic tapes, evidence review and candidate comparison.

**Guardrail:** Agent logs must be real; no synthetic signoff, no unqualified merges or hidden AI policy promotion.

**Acceptance:** Exact SHA, independent review, failure retention and 100,000+ bout major cycle target.

**Dependency:** F00 / F10 / G10

## Phase 15 — Mixed attacks and movement

![Proposed Mixed attacks and movement architecture](png/15-strike-chains.png)

**Recommendation:** Preserve all existing action identities and directional priority; improve adjacent pose handoff and movement resumption.

**Guardrail:** Later different strike cannot silently discard earlier valid strike; no invented combo hit.

**Acceptance:** Run-Kick-Run, P-K-P-K, P-K-H-K, P-P-P-K-P-K real attempts and outcomes.

**Dependency:** F03 / 0.6 Impact

## Phase 16 — Ground combat and paired control

![Proposed Ground combat and paired control architecture](png/16-ground-pairs.png)

**Recommendation:** Complete current ground and grapple routes, pressure/landmark contacts, receiver defense and damage-free release.

**Guardrail:** No unbounded mount loop; no post-grip fatigue or synthetic receipt/damage.

**Acceptance:** Actual input and visual evidence for all existing ground routes, both seats and legal defense.

**Dependency:** F04-F05 / G05

## Phase 17 — Ropes, apron and aerial routes

![Proposed Ropes, apron and aerial routes architecture](png/17-ropes-aerial.png)

**Recommendation:** Unify existing crossing, post climb, rebound, perch and dive with phase-aware hands/feet and genuine escape windows.

**Guardrail:** No forced dive or fake hit; preserve guard, floor, direction and traversal ownership.

**Acceptance:** All four sides/corners, both ring venues, actual launch/evade, safe descent and recovery.

**Dependency:** F06 / G08

## Phase 18 — 3D asset and capture pipeline

![Proposed 3D asset and capture pipeline architecture](png/18-asset-production.png)

**Recommendation:** Produce original FRWF likeness, paired motion, camera reference and audio masters; optimized derivatives and provenance.

**Guardrail:** Rights before ingest, private masters, no fictitious capture or unapproved replacement.

**Acceptance:** Two-hero pilot, actual interactive contact, four LODs, checksum, visual and hardware review.

**Dependency:** 0.7-0.8 / G12

## Phase 19 — Connected world expansion

![Proposed Connected world expansion architecture](png/19-world-expansion.png)

**Recommendation:** After core approval, connect existing hub to tightly scoped gym/backstage/locker areas and schedule-driven activities.

**Guardrail:** 1.1+ gated; do not bypass core freeze or change competitive outcomes via world state.

**Acceptance:** Route/collision, checkpoint, save migration, streaming and human navigation evidence.

**Dependency:** 1.1+ / owner gate

## Phase 20 — Quality, performance and release

![Proposed Quality, performance and release architecture](png/20-release-quality.png)

**Recommendation:** Extend gates 11-20, forward detached receipts, validate clean revision, integrate physical device and capture review.

**Guardrail:** Do not weaken original 38 groups; no date-based or percentage-only acceptance.

**Acceptance:** Exact SHA tests, 10/30-minute soaks, human/device, served assets and verified rollback.

**Dependency:** F10 / G10-G11

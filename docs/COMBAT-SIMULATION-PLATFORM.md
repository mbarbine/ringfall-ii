# FRWF2 — cinematic combat simulation platform · expanded north star

Owner direction: December 21, 2026. Baseline: 98c417d2d18cd773a87ad36c87fa612cd7e16144. This is the strategic expansion of [Unleashed](UNLEASHED-1.0-EXECUTION-ROADMAP.md), not an immediate runtime scope change. Preserve original phases 0–20, 0.5.1 feature freeze, all archives and owner release gates. The June 21, 2027 target remains conditional for a qualified 1.0; the larger platform program may extend beyond it.

## Vision and product boundaries

FRWF2 becomes the flagship interactive demonstration of original human performance, expressive fighting, plausible physical contact, believable environments and cinematic realism. Aim to exceed GTA VI in selected melee-combat qualities: input-to-action agency, breadth and continuity of fighting, opponent reactions, aerial/traversal interactions, and a living arena. Rockstar's [official GTA VI reference](https://www.rockstargames.com/VI) is a creative comparison, not a specification, asset source, benchmark result or claim of overall superiority. Compare independently captured gameplay on named platforms with matched tasks; do not copy its assets, character identities or intellectual property.

Three connected products:
1. **Ringfall flagship:** fun, accessible, deep fictional wrestling and open-world melee; visually convincing at normal play speed.
2. **FRWF Combat Runtime (proposed working name):** portable deterministic action/contact simulation, motion contracts, replay and telemetry consumable by other game projects.
3. **FRWF Spatial (proposed):** optional AR presentation, tabletop match/replay and fictional virtual arena experiences, without real-world fighting guidance or tracked people becoming targets.

Realism is a creative target, not a promise that an interactive browser build is indistinguishable from reality on all hardware. Preserve exaggerated theatrical wrestling and configurable comfort/violence. Real photographed references and mocap should make movement and contact credible, not make the game an instruction system for injuring people.

## Architecture boundaries

```mermaid
flowchart TD
  G["FRWF2 flagship game"] --> Host["Versioned host adapter"]
  Other["Other game prototypes"] --> Host
  Host --> Core["Portable deterministic combat core"]
  Core --> Events["Typed action / contact / result stream"]
  Core --> Replay["Command tape and replay"]
  Events --> Motion["Motion matching, paired IK and active response"]
  Events --> AV["Camera, audio, crowd, VFX"]
  Events --> Net["Authoritative multiplayer adapter"]
  Motion --> Render["Three.js / host-specific renderer"]
  AV --> Render
  Replay --> XR["Optional AR spectator / tabletop"]
  Events -. read only .-> QA["Fight Lab, telemetry, visual and human QA"]
  Render -. read only .-> QA
  FRWF["Original FRWF capture"] --> Assets["Rights-cleared motion / rig / material library"]
  Assets --> Motion
  Assets --> Render
```

Current reality: FRWF2 has current rules39 JS authority, local and room modes, procedural animation/IK, Three.js presentation, existing Worker/DO infrastructure, scoped evidence library. No independent SDK, AR, native-engine adapter, exhaustive cross-discipline move catalog, original approved mocap library or demonstrated live-action indistinguishability is claimed. [Current state](CURRENT-STATE.md) remains factual.

## Portable engine design (post-freeze proposal)

| Layer | Contract and extraction direction |
|---|---|
| Core simulation | Explicit create/step/snapshot/restore; fixed tick, seeded RNG, versioned rules, finite state. No DOM, renderer, audio, network or remote model dependency. Preserve existing authority and use boundary tests before extraction. |
| Action registry | Stable move ID, family/context, role, explicit legality, phase and interruption windows, typed outcomes, cost/contact ordinals and animation references; distinguish alias, variation and distinct move. |
| Host adapter | Convert host inputs, units, coordinate handedness, actors, surfaces/objects and session context into versioned commands; capability negotiate unsupported routes. Host owns noncombat progression, map and presentation. |
| Contact/environment | Inject deterministic bounded queries for collision/support/ownership or use recorded results; never allow nondeterministic presentation physics to silently decide damage. |
| Motion and asset interface | Map action phase and contact anchors to host skeletal rig and approved library, phase warp/IK and fallback. Provide renderer-independent pose/event descriptors, not Three.js object references. |
| Replay / transport | Rules/version/seed/command tape, snapshots and resolved events. Validate schema, stale input, limits, migration, replay equivalence; server owns outcomes. |
| Presentation | Host-specific rendering, camera, audio, UI, injury visuals, accessibility and content settings. No outcome authority. |
| QA and tooling | Contract fixtures, deterministic cross-host traces, action/contact coverage, profiler and failure capsules. Ship sample integration and versioned conformance test pack. |

Proposed SDK starts as an internal TypeScript/JavaScript facade and package boundary, not a rewrite. Extract only after F00–F10 freeze qualification and owner approval; prove parity in current FRWF2 first. Use semantic versioning separately for public API, action catalog, simulation rules and replay format. Avoid coupling SDK to FRWF likeness, soundtrack, names, licensing or game-specific progression. Explicit host license / asset use agreements and security model before distribution. Candidate other-engine integrations (Unity, Unreal, Godot or other web game) require separate measured adapter spike; do not promise binary/WASM/physics portability without conformance. Consider WASM only after profiling and deterministic cross-runtime tests; engine replacement is not required.

Example interface **concept only, not implemented or approved API**:

```ts
interface CombatHost {
  create(config: VersionedMatchConfig): MatchHandle;
  step(match: MatchHandle, commands: readonly CombatCommand[]): TickResult;
  snapshot(match: MatchHandle): VersionedSnapshot;
  restore(snapshot: VersionedSnapshot): MatchHandle;
}
interface TickResult {
  tick: number;
  receipts: readonly InputReceipt[];
  contacts: readonly ResolvedContact[];
  poses: readonly PoseDescriptor[];
}
```

No host-supplied pose, AR tracking, LLM or predicted contact can manufacture a hit. A simulation command can be invalid; legitimate refusal and recovery are part of the API. Test 2 independent host prototypes replay the same tape with identical authority results before claiming portability. Performance targets per host and license/security review required.

## Program sequence

| Window / gate | Deliverable |
|---|---|
| Now: F00–F10 | Complete and qualify all existing 0.5.1 mechanics and presentation, reproduce freeze, real inputs/contacts, exact suite, device/human and serving verification. Offline research, capture and SDK/AR design allowed. |
| 0.6 Impact | Approved two-hero / one-venue interactive vertical slice, responsive core and complete existing move closure; portable boundary design. |
| 0.7 Kinetic | Original paired mocap, locomotion, aerial/traversal pilot, physically believable support and reactions; motion interface validation. |
| 0.8 Cinema | Original likeness/photo materials, real camera/audio, native renderer and fallback qualification, normal-speed live-action comparison. |
| 0.9 Intelligence | Fair visible-state AI, existing world/objects and multiplayer, bounded living-world simulation; first internal host adapter experiment if approved. |
| 1.0 | Flagship release gates and human/FRWF approval. Core contracts may be demonstrated if accepted; no automatic SDK or AR production promise. |
| 1.1+ platform program | Broader fighting and aerial/climbing categories, connected world expansion, portable runtime beta + second host proof, AR tabletop/replay then optional virtual arena. Separate milestones and approvals. |

Dates are conditional; original 660 distinct moves and 1,000 approved motion clips/variations remain targets, not caps or evidence. Expanded catalog, platform and AR capacity must be planned with capture, art, QA and hardware availability. Do not add features now to meet aspirational dates. See [quality bar](CINEMATIC-QUALITY-BAR.md), [combat repertoire](COMBAT-REPERTOIRE-STRATEGY.md), [living world](LIVING-WORLD-AND-TRAVERSAL.md), [spatial](SPATIAL-AR-ARCHITECTURE.md) and [integration roadmap](UNLEASHED-1.0-EXECUTION-ROADMAP.md).

# Extensible combat, custom characters and arena authoring

**Design annex — feature freeze remains binding.** The current game has a pinned 539-entry quality register, existing selectable character base and motion profiles, and five venue definitions. New move IDs, adjustable physiques and arena authoring are future runtime scope. This annex defines a path to introduce them without breaking the existing game or its archive. The [worldwide research atlas](research/combat-atlas/README.md) supplies a large research workload, not approved new combat moves.

## Design principle

A move is a versioned semantic action, not a hardcoded animation name or a button-specific exception. Body shape, arena topology and fighter identity are independent data inputs; legality, fit, authority and presentation remain separate. Every existing action and replay retains meaning.

```mermaid
flowchart TD
  Pack["Versioned move pack + asset manifest"] --> Validate["Schema / IDs / capabilities / rights"]
  Style["Fighter style profile / repertoire"] --> Candidates["Legal candidate selection"]
  Validate --> Candidates
  Body["Actor + receiver body / rig profiles"] --> Fit["Pair and surface compatibility"]
  Arena["Arena capability / anchor graph"] --> Fit
  Candidates --> Fit
  Fit -->|incompatible| Reject["Explicit refusal / legal fallback"]
  Fit -->|compatible candidate| Authority["Deterministic authority: command / phase / contact"]
  Authority --> Motion["Phase-aware retarget / support / IK / physics"]
  Motion --> Present["Renderer / audio / camera"]
  Authority --> Trace["Receipt, contact, replay and cost"]
  Present --> Review["Actual rig and human review"]
  Trace --> Review
```

Research-only executable design examples:
- [Extension JSON Schema](research/combat-atlas/extension-contract.schema.json)
- [Synthetic extension fixture](research/combat-atlas/extension-fixture.json)
- [Compatibility probe](../tools/combat-extension-research.mjs)
- [Research validator and tests](../tools/tests/combat-research-atlas.test.mjs)
- [Style packs and example fighter profiles](research/combat-atlas/style-packs.json)

The probe does **not** decide actual contact, damage, collision, animation or reach. It demonstrates an explicit conservative preflight and refusal path. Its numerical limits are illustrative research validation ranges, not approved customization bounds.

The optional `bodyFit.roles` array has one entry per participant in action order. Each entry can constrain shoulder width, upper arm, forearm, thigh and shin ratios independently with inclusive minimum and maximum values. Swap the same two bodies to check both directions. Optional `sceneFit.requiredAnchors` names the anchors the arena must supply in addition to its capabilities. A failed range identifies the role and dimension. A missing anchor identifies the required ID. A compatible result still requires a runtime fit test.

Use the [paired motion index](research/combat-atlas/motion-index.csv) to flag reused samples and proxy actions before scheduling paired capture. The [research tests](../tools/tests/combat-motion-review.test.mjs) cover asymmetric fits, missing anchors, registry identity and selected equipment routes. Existing presets and player controls stay unchanged.

## 1. Data-driven move integration

Each future move package needs a stable namespaced identifier, catalog version and rules epoch (independently versioned), original research ID, category, availability, native/contextual commands, role count, surface and capability requirements, phase markers, interruption and defense routes, per-contact ordinal, cost, recovery, rig/motion and asset references, rights and test evidence. Include explicit fallback or refusal. Avoid title-based semantics in runtime: the atlas uses lightweight name heuristics for illustration only; runtime must use authored capability and legal-context data. Alias and visual variant must point to canonical semantics rather than duplicate authority identity.

| Layer | Requirement |
|---|---|
| Registration | Validate IDs, schema, category, phase order, finite values, asset hashes, allowed modes, refs and capabilities; no executable user-provided code |
| Dispatch | Preserve physical press identity and explicit legal intent; dynamically enumerate supported candidates; no hardcoded fixed move count or arbitrary global timing |
| Fit | Preflight actor/receiver pair and environment; verify actual support/reach and collision before legal commitment; if impossible, choose permitted alternate or refuse |
| Authority | Resolve legal action, contact ordinals, outcome, HP/cost, recovery on fixed 60 Hz ticks; no presentation or AI overrides |
| Motion | Resolve semantic clip family, actor/receiver phase map and fit; bounded corrections, no teleport, no universal scale applied to both bodies |
| Evidence | Real input, start, contact, defense/miss/interruption, rendered motion, recovery and replay/device review; distinct move approval |
| Release | Freeze outgoing authority before an intentional new rules epoch, migrate explicitly, compare old tape/state field outputs; independent runtime gate and owner approval |

Develop a manifest-driven action registry as a gradual facade over existing league/mat/room paths, not wholesale engine replacement. Introduce one existing action through the interface, prove exact behavior, migrate families in controlled batches. Test appending a move, unknown ID, duplicate ID, disabled package, unknown asset, absent clip, unsupported surface, malformed phase, replay under old epoch, room compatibility and alternative legal action. Never silently reinterpret an existing ID.

## 2. Character customization and sizing

The current creator uses a predefined base and motion selection with build/stat adjustments. Future customizable characters need explicit body/rig profile plus separate style, clothing, appearance and gameplay attributes. Do not equate identity, region or appearance with fighting ability. Let the player choose training/repertoire and visual identity independently.

| Component | Proposed contract |
|---|---|
| Body dimensions | Height, mass, shoulder and pelvis width, torso and separate upper/lower limb lengths; finite bounds and consistency checks, normalized reference rig; propose ranges only after actual fit pilot |
| Skeleton | Rig profile/version, rest transforms, per-bone lengths and joint limits, named semantic anchors (palm, boot, pelvis, chest), collision proxies |
| Mass/support | Derived bounded mass distribution, center of mass, support polygons, floor contact and locomotion calibration; authority policy versioned |
| Paired fit | Ordered actor/receiver profiles, actual reach and clearance queries, compatible stance and support, role-specific retargeting and bounded warp |
| Geometry | Per-part retarget and wardrobe/hair fitting, no simple scale-all rig or inherited old contact offsets; normalized anchor + real world scale |
| Selection | Capabilities and fit gate candidate set; style/range/tempo preferences rank only already-legal moves |
| Persistence | Canonical serialized profile and content hash, server validate, replay pins exact profile version, old profiles migrate explicitly |
| Accessibility | Readable control and refusal cues, no inaccessible move card, custom sizes never bypass fair room limits or damage contracts |

Research bodies (balanced, compact/short-limbed, tall/long-limbed, wide/heavy, lean/long-reach) are dimensionless study profiles. They are not real athletes, approved runtime values or demographic categories. Current 5 ordered pairs include both role directions for unequal stature/mass. Future runtime QA must cover **all ordered pairs for validated extreme profiles**, not only equal-size fighters, independently vary limb ratios at the same height and mass, cross rig families, test armor/clothing/hair clearance and floor/prop surfaces, and record rejection/fallback as valid if a move cannot safely fit. Use pair-aware retargeting; do not assume short/tall versions can be solved with a single authored clip. Pair-specific mocap takes and constrained IK must preserve phase, support and actual contact. Receiver recovery depends on real outcome and position, not a preset fall.

## 3. Arena customization and environmental affordances

Separate scene art from authoritative environment. A custom arena is a versioned descriptor with explicit spatial bounds, collision and navigation data, material/surface properties, semantic anchors and capabilities, allowed object interactions, safe spawn/return locations and budgets. The visual renderer may simplify but cannot change collision or result.

```mermaid
flowchart LR
  Editor["User arena editor"] --> Draft["Declarative scene descriptor"]
  Draft --> Validate["Bounds / finite transforms / assets / collision / anchors"]
  Validate -->|invalid| Fix["Readable authoring errors"]
  Validate -->|valid| Bake["Canonical collision + affordance graph / hash"]
  Bake --> Preview["Local preview and route tests"]
  Preview --> Review["Rights / moderation / resource review"]
  Review --> Publish["Versioned approved arena manifest"]
  Publish --> Room["Authority and replay pin exact manifest"]
```

| Capability | Examples of design requirements |
|---|---|
| Ring | Valid ring polygon, rope and post anchors, legal entry/exit, floor and apron clearances |
| Vertical | Explicit approved climb/transfer anchors, landing bounds, route clearance, fallback/refusal on blocked or missing support |
| Ground/open | Navigable area, surface material, valid spawns and recovery floor, no impossible overlap |
| Prop | Approved object types, ownership/contact semantics, persistent placement, limits and cleanup |
| Multi-actor | Valid participant capacity, spawn separation, visibility, collision and pair ownership |
| Camera/audio | Bounds and obstruction tests, actual material/audio region, crowd placement and quality budgets |

Custom arena safety/operability: finite transforms and dimensions, no arbitrary scripts/URLs or executable shaders, allowlisted asset manifests, limits on objects/mesh complexity/textures/anchor counts, reject non-finite or overlapping/unreachable critical geometry, verify rights and moderation for shared designs, isolate preview from ranked and current room authority, canonicalize and hash server-accepted descriptors. Never trust client-provided collision, damage or participant outcome. Arena room and replay pins must match; preserve backward compatibility and rollback. Include cramped layouts, large open space, different ringless surfaces, vertical structures, blocked route and missing anchor tests. Current venue presets remain unaffected.

## 4. Differentiated fighters and movesets

The [53 research style packs](research/combat-atlas/style-packs.json) group the research candidate IDs by style association, category and exact-overlap references. None is a ready-to-use runtime repertoire. The 12 fictional character archetypes are design examples: e.g. ring acrobat, patient technician, pressure boxer, powerhouse, ground specialist, environment adapter. Their weights and visual intentions vary independently from body size. Do not assign real ethnicities, nationalities or existing roster members a fixed style; actual FRWF members supply their desired styles and signature choices.

Proposed selection: eligible move pool = approved character repertoire ∩ versioned mode/legal context ∩ body/scene fit. Explicit requested legal move takes precedence; for contextual assistance/CPU, bounded deterministic scoring over legal candidates considers style affinities, preferred range, tempo, risk, guard, movement, recent history, resource state, and actual observed opponent behavior. New move pools do not guarantee contact or grant AI privileged input. Seed selection and preserve original physical edge and outcome. Visual personality: distinct stance, locomotion cadence, reactions, entrance, idle, taunts, signature variants and camera cues with approved original capture. Character builds should play differently without needing a separate engine per fighter.

Compare distribution of chosen actions, preferred distance, tempo, reversals, movement, repetition and actual human preference across seeded and mirrored cohorts, with held-out seeds. Use equal opportunity and explicit balancing; size must not make a fighter unplayable or allow arbitrary reach/damage cheats. Preserve user overrides and all existing controls.

## 5. Qualification for future integration

Before feature freeze exit: no runtime additions. Research tool additions, architecture and capture planning only. After owner gate:

1. Wrap existing action contract and establish parity on exact current rules/archives.
2. Implement validated body profile and one existing paired move across measured size extremes. Reject unsupported shape combinations with clear feedback.
3. Implement declarative arena descriptor for existing venue first; compare authority and replay identity with old preset.
4. Add one new approved move via package only, with original authored or captured motion, actual input and full defense/recovery/rig/device evidence. Compare existing moves before and after.
5. Integrate character style profiles using legal selection only; qualify fairness and actual player response.
6. Extend per-move and per-arena acceptance and preserve exact-revision evidence; only then scale research packs, user customizer and shared arenas.

Use [testing](TESTING.md), [coverage](GAMEPLAY-COVERAGE.md), [cinematic quality bar](CINEMATIC-QUALITY-BAR.md), [capture production](FRWF-CAPTURE-PRODUCTION.md) and [platform architecture](COMBAT-SIMULATION-PLATFORM.md). Research SVGs are not motion clips, IK/collision tests or current functionality. Original freeze and 1.0 gates remain binding.

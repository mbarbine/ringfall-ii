# Adaptive combat content architecture

Design-only extension; feature freeze remains binding. Existing registry and evidence remain authoritative. No new runtime moves or customization are enabled.

## Content contract
Version move IDs independently from style labels. Each record contains canonical family, aliases, source and review status, allowed contexts, roles, rig capabilities, environment affordances, phase markers, contact identities, defense/recovery, asset references and per-layer qualification. Unknown references remain unmapped; never infer implementation from a name. A new content pack must pass schema, duplicate ID, missing asset, legality, replay and browser tests before activation. Unsupported content is rejected with a readable reason. Preserve prior rules epochs.

## Character customization
Use normalized skeletal landmarks, independently bounded height, limb ratios, shoulder width, mass and reach. Validate finite dimensions, joint limits, mesh clearance and compatible rig topology. Derive gameplay collision and reach from approved authority parameters, not cosmetic mesh scale. Separate cosmetic customization from competitive gameplay profiles. Pair solver must validate both actors' support and contact feasibility; bounded retargeting and IK, no teleport or guaranteed contact. If a paired animation cannot fit, choose an approved compatible variation or reject the route. Test mirrored seats, extreme permitted proportions, custom-vs-stock and custom-vs-custom. Version and validate shared character data server-side.

## Arena customization
Use a versioned scene manifest: units, bounds, floor/support surfaces, collision, spawn points, traversal graph, object identities, camera clearance and capability flags. Validate geometry, connectivity, reachable exits, budgets and safe fallback before publishing. Do not assume ring ropes or posts exist in every arena. Disable only inapplicable routes with explicit reason; preserve ordinary combat. Authority uses validated scene geometry, not client-supplied collision outcomes. Test custom layouts, missing affordances, narrow spaces, elevations, room parity and replay.

## Style and character identity
Separate cultural style reference, move availability, signature choices, animation personality and bounded AI preferences. Character profiles weight legal moves and transitions without changing input semantics or granting hidden information. Require meaningful diversity, not renamed duplicates. Respect source attribution and performer rights. Existing 539 documented IDs require actual census refresh and qualification before expansion.

## Qualification
Exhaustive schema and cheap compatibility boundaries; risk-based covering arrays for expensive character x arena x move x device combinations. Include extreme size pairs, both seats, defended/missed/interrupted outcomes, contact and recovery, real browser inputs and physical-device review. Track unsupported, not-run, failed and passed separately. No diagram counts as a move animation or gameplay pass.

```mermaid
flowchart LR
  Pack[Versioned move pack] --> Gate[Schema and compatibility gate]
  Rig[Validated character profile] --> Gate
  Arena[Validated arena manifest] --> Gate
  Gate --> Authority[Deterministic authority]
  Authority --> Motion[Retarget and bounded IK]
  Authority --> Replay[Replay and receipts]
  Motion --> QA[Actual rig and browser review]
  Replay --> QA
```

See [repertoire](COMBAT-REPERTOIRE-STRATEGY.md), [coverage](GAMEPLAY-COVERAGE.md), [platform](COMBAT-SIMULATION-PLATFORM.md).

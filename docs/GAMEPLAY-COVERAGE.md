# Gameplay coverage and definition of done

## Research coverage is not execution coverage

The [global research atlas](research/combat-atlas/README.md) enumerates 26,720 distinct schematic case identities across 668 candidates, eight arenas, five ordered body pairings, balanced outcome/situation schedules and references to 26 runtime fixture labels. This is an arena/body cross-product with sampled other dimensions, not an exhaustive runtime matrix. Use the [semantic gap ledger](research/combat-atlas/semantic-review.csv) and [extension contract](COMBAT-EXTENSIBILITY.md) to plan actual input, paired fit, environment and replay cases after approval. Do not count a drawing as execution, contact, authored animation or an approved move.

## Expanded category and traversal design

![Proposed complete fighting repertoire coverage](architecture/platform/png/A2-repertoire-completeness.png)

[Repertoire strategy](COMBAT-REPERTOIRE-STRATEGY.md) · [Living world and aerial/climbing](LIVING-WORLD-AND-TRAVERSAL.md) · [Cinematic quality bar](CINEMATIC-QUALITY-BAR.md). Existing routes qualify first. New categories and host integrations require owner approval; category census is not a passing move register.

## Proposed gameplay development flows

![Proposed mixed attack and recovery architecture](architecture/png/15-strike-chains.png)

[Ground pairs](architecture/png/16-ground-pairs.png) · [Ropes and aerial](architecture/png/17-ropes-aerial.png) · [Injury and stamina](architecture/png/07-injury-stamina.png) · [Future gameplay recommendations](FUTURE-STATE-RECOMMENDATIONS.md). Diagrams are not qualification receipts.

Feature freeze obligation: every existing registry entry, reachable route, menu, game mode and setting, not new feature count. [Quality viewer](evidence/quality.html) / [move-quality.csv](evidence/move-quality.csv) document 539 registry IDs and seven mounted events separately. Regenerate census on exact SHA. Some rows are aliases, conditional or unreachable; explicitly classify and seek owner decision rather than silently remove or invent controls.

| Axis | Required coverage |
|---|---|
| Input | Physical key/touch/pad edge, nine directions, modifiers, hold/repeat, focus/remap, original and sent command |
| Context | 26 fixtures × 16 actions × 9 directions × 8 opponent states = 29,952 base selector cases; guard variants separately |
| Action | Every existing move/variation and explicit/contextual route; startup/contact/recovery, block/miss/evade/interruption and legal fallback |
| Chains | Run–Kick–Run; P–K–P–K; P–K–H–K; P–P–P–K–P–K; legal variations, no dropped earlier valid press |
| Paired | Owner/defender, front/rear grip, lift/carry/slam/throw, escape/submission, paid-grip zero reserve, both seats, size extremes |
| Ground | Legal drops, mount, hair drag, pull-out, bridge/roll/escape; Open Rules scoped routes; guard, prone orientation, recovery |
| Ropes/air | Four sides/corners, both directions in both ring venues, climbs/dismount, aerial/run/rebound, entry/exit |
| World/props | Existing chair/bin pickup/drop/swing/hurl, table and other props, destruction/collision, Showground gates/checkpoints |
| Venue/roster | All 23 built-ins in eligible roles, custom-character extremes, five venues; tag/royale where supported |
| Presentation | Actual final bones, contact/support/clearance, normal-speed review, camera obstruction, blood/reduced-motion/audio settings |
| Modes/transport | Existing singles, drills, Open Rules, tag/royale, career/cup/customization, rooms, exhibition, film and save/replay |
| Device | Physical keyboard, controller, touch; remapping/orientation/focus, native GPU/fallback, WAN/thermal/soak |

Exhaustive cheap selectors plus risk-based covering arrays for expensive full runtime cross-products. Require high-risk intersections, every legal paired/seat/venue route, deterministic failing seeds and explicit exceptions with owner approval. No implied coverage of an unexecuted combination.

```mermaid
flowchart LR
  A["Registry inventory"] --> B["Legal selector"]
  B --> C["Actual input / authority"]
  C --> D["Fitted rig / contact"]
  D --> E["Real browser journey"]
  E --> F["Physical device"]
  F --> G["Human and release signoff"]
```

Evidence levels independent. CPU occurrence, staged poses, diagrams and proxies must not be counted as normal human-playable rendered moves. One physical edge gets an accountable local/authority disposition, one start per eligible accepted edge, and legal contact ordinals. Paired receiver motion does not create extra impact. Per-target HP must reconcile recorded hit + legitimate block chip + explicitly justified other losses/heals within declared rounding tolerance. Charge once per legal action; no fatigue after paid grapple. Distinct serials can still duplicate contact: join actionInstance/attacker/defender/contact ordinal. Aggregate observer alone insufficient.

## Route record specification (proposed, not yet machine-enforced)

Fields: SHA, rules, route/registry ID, availability/mode, actor/receiver/seat/venue/seed, original pressId and direction/modifiers, sent native command, actionInstance, terminal status/reason, expected/actual contact ordinal/outcome/tick, HP/cost, clip/rig/asset hash, startup/contact/recovery ticks, relative bone motion/support/clearance, device/browser/backend/preset, latency/liveness, replay digest, artifact, reviewer, pass/fail/not-run/not-applicable and reason. Track denominators per layer.

Example (NOT RUN): GRIP-SLAM-01 at reciprocal settled grip with zero remaining stamina → existing N Slam, legal release, exactly one hit on target if undefended, actual release and recovery. Repeat at guard/escape boundaries and both seats. An example is not a receipt.

## Human and release acceptance

[Arena life coverage](evidence/arena-life-2026-12-21.md) covers existing official calls, individual/team spectator reactions, sign ownership and board outcomes. Native seeded bouts, component/rig checks, normal-input browser journeys and selected-camera stills remain separate denominators; the pass does not add reviewed combat-move IDs or qualify physical devices.

Ten deliberate eligible punch/kick edges = ten individually rendered attempts, not ten guaranteed hits. All authored animations preserved; unsupported input maps only to existing legal action or explicit refusal/recovery. Require 60 Hz, ordinary eligible press-to-start p95 ≤100 ms, no unexplained freezes/charges/drops/severe snaps, all existing modes and five venues. [Testing](TESTING.md), [visual review](VISUAL-REVIEW.md), [roadmap](UNLEASHED-1.0-EXECUTION-ROADMAP.md), [gap ledger](CURRENT-STATE.md). Original 660 distinct moves / 1,000 approved clips targets remain after freeze; no count inflation.

## Contextual action discovery — P0 acceptance

A populated current-rules shortcut row must be visible with More closed. Assert actual browser visibility, reachability, minimum 44px touch targets, no overlap with primary controls and exact native dispatch; DOM text alone is insufficient. Ground defense uses reciprocal pair state and existing next-tick escape/clearance windows. Guard stays a held primary action. Do not promote a late roll, stale reversal or unaffordable escape as legal. The first repair covers the existing shortcut row and timed grounded defenses; it is not yet a universal eligibility model. Running, near/far, object, rope/post, carrying, air, pin, combinations of contexts and ordinary knockdown recovery require further real-input/browser qualification. New ground attack families remain limited to their existing approved modes.

Run `node --test tests/ground-defense-calls.test.js` and `npm run test:browser -- tests/browser/mat.spec.js tests/browser/pad.spec.js tests/browser/gameplay-evidence.spec.js` in a full authorized checkout. No new authority, bindings, move families or archived rule changes.

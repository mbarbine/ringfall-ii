# Complete fighting repertoire strategy and coverage contract

## Worldwide research inventory

[668 research candidates](research/combat-atlas/index.csv) · [26,720 schematic panels](research/combat-atlas/README.md) · [Offline viewer](research/combat-atlas/index.html) · [Semantic reconciliation](research/combat-atlas/semantic-review.csv) · [Style packs](research/combat-atlas/style-packs.json). The first review against the existing 539-entry register identifies 9 exact-name references, 223 related-family inspection candidates and 436 unresolved semantic gaps. None is a confirmed missing mechanic solely because of a name. [Extensible combat contracts](COMBAT-EXTENSIBILITY.md) govern future promotion.

[Adaptive move packs, character sizing and custom arena architecture](ADAPTIVE-COMBAT-CONTENT.md). Design only; existing feature freeze remains binding.

The goal is exhaustive **gameplay category coverage**, not every real-world combat technique or a list of moves that only exist in names. Existing 539 documented registry IDs (528 league + 11 mat) are the freeze closure obligation; the exact catalog must be regenerated on current SHA. Existing 660-distinct-move charter target is a future minimum planning target, not a cap or a claim that every row is playable. New families remain gated. Names below are virtual game categories and representative move labels, not real-world technique instructions.

## Proposed category census

| Category | Representative in-game move families / routes to account for | Required counterplay and proof |
|---|---|---|
| Standing hand strikes | Jab, cross, hook, uppercut, palm, elbow, backfist, body combinations | Range/guard/miss, distinct startup/contact/recovery |
| Standing leg strikes | Front/side/back/roundhouse, low/body/high, sweep, axe, spinning, knee | Support boot, direction, blocked/evaded/short, believable balance reactions |
| Close-range/headbutt | Clinch hand/short strikes, headbutt and close pressure | Grip ownership, defense/release, short contact |
| Running attacks | Clothesline, running shoulder/body checks, running punches/kicks, diving entries | Momentum, direction, recovery and lateral avoidance |
| Jumping/aerial attacks | Jump kicks/knees, flying strikes, elbow drops, splash/crossbody variants | Launch phase, airborne interruption/avoidance, floor and recovery |
| Front grapples | Collar ties, wrist/arm control, clinch, push/pull, front releases | Acquisition/retention, defender priority, zero-reserve paid grip |
| Rear/side grapples | Switch-behind, rear tie, side control, legal release | Ownership handoff, target validity, anti-orbit |
| Lifts/carries | Shoulder, cradle, overhead and existing carry routes | Matched size/weight, support, escape and early buffered release |
| Throws/slams/takedowns | Suplex, slam, powerbomb, driver, sweep/takedown, directional releases | Safe fictional choreography, contact ordinal, landing, counter/escape |
| Grounded offense | Existing drops, stomp/knee/elbow variants, mount, drag and pressure | Guard/roll/escape, floor/contact, no infinite mount loop |
| Grounded defense | Bridge, roll, crawl/rise, cover escape, reverse, disengage | Legal windows and actual regained control |
| Counters/reversals | Parry/guard response, interception, dodge-return, grapple reversal, catch | Explicit timing and no privileged opponent input |
| Submissions/pins | Existing holds, covers, escapes, rope breaks and assisted saves | Rules/mode legality, clear feedback, no forced outcome |
| Rope/apron attacks | Rebound attacks, rope-assisted actions, apron entries/exits and drops | All four sides and ring venues, support and escape |
| Climbing/post/platform | Existing post ascent/descent, perch, launch; future ladders/ledges/platforms | Approach, anchors, invalid surface, exit, fall and recovery |
| Environmental melee | Current chair/bin/table/rail/fixture use, pickup/drop/hurl; future fictional object families | Ownership, contact, break/debris, avoidance and room parity |
| Multi-actor/tag | Assisted tags, saves, interruptions, legal multi-person interactions | One owner per pair, independent legal contact, deterministic order |
| Signatures/finishers | Roster-specific existing signature routes, future style variations | Actual character identity, hype/cost, defender agency and recovery |
| Nonattack actions | Run/stop, pivot, jump, climb, crouch/crawl, taunt, guard, dodge, interaction | Control accessibility and full transition coverage |

Define every distinct move by stable identifier, family, allowed contexts and mode/role, input routes, directional modifiers, actor/receiver phase markers, target ownership, legal entry/exit, interruption/defense, resource cost and per-contact ordinal, outcome, physical presentation and asset/provenance. A named alternate skin or camera is not a distinct move. A variation must produce observable tactical or motion difference. Version authority if legality/timing/damage changes; preserve outgoing snapshots. Track actual move availability per character and context; do not pretend all 23 fighters perform every signature. Include unsupported routes with explicit reasons and owner disposition.

## Proposed move register example (not a real current schema or passing receipt)

```json
{
  "schema": 1,
  "id": "example-aerial-route",
  "family": "aerial",
  "status": "planned",
  "rulesEpoch": null,
  "contexts": [],
  "inputRoutes": [],
  "phaseMarkers": null,
  "pairedRoles": [],
  "contactOrdinals": [],
  "defenseRoutes": [],
  "assetRefs": [],
  "coverage": {
    "selector": "not-run",
    "authority": "not-run",
    "rig": "not-run",
    "browser": "not-run",
    "device": "not-run",
    "human": "not-run"
  }
}
```

No fabricated IDs in live catalog, fake hashes or passing receipts. Generate actual register from league/mat/room mode sources and compare against [quality CSV](evidence/move-quality.csv); reconcile aliases, environmental proxies, inaccessible controls and distinct roles. Existing routes qualify before new move families. Design future expansion from missing category/interaction coverage rather than arbitrary total, balancing capture capacity and player comprehension. Target 660+ distinct approved moves across all categories only after scope gate and measured quality. Use [coverage requirements](GAMEPLAY-COVERAGE.md) and [test runbook](TESTING.md).

# FRWF2 RINGFALL — UNLEASHED · 1.0 execution overlay

## December 26 — full-scope development

The owner has opened the complete six-workstream development scope, including validated future move families, realism, streaming, infrastructure and experimental AI. Earlier development-only freeze language below is historical. Continue the F00–F10 stabilization track and expanded roadmap concurrently where resources permit; prioritize actual launch/freeze, control and gameplay evidence, and qualify each candidate before production. The new [AI refinement and scheduling](AI-REFINEMENT-AND-SCHEDULING.md) and [Cloudflare headroom](CLOUDFLARE-HEADROOM.md) workstreams use bounded evaluation schedules, explicit privacy/rights constraints, resource budgets and rollback. No quality reduction or automatic experimental promotion.

**December 22, 2026** · [Paired falls, garment sweeps and stage routes](evidence/paired-physics.md) extend [mesh climbing and impact physics](evidence/mesh-physics.md). Remaining checks include third-party interference, continuous contact between separate garments, live rooms and physical controllers.

**Expanded north star companion:** [portable combat platform](COMBAT-SIMULATION-PLATFORM.md), [cinematic quality rubric](CINEMATIC-QUALITY-BAR.md), [complete fighting categories](COMBAT-REPERTOIRE-STRATEGY.md), [living world and vertical combat](LIVING-WORLD-AND-TRAVERSAL.md), [AR](SPATIAL-AR-ARCHITECTURE.md), [supplemental diagrams](architecture/platform/README.md). The 1.0 flagship schedule remains conditional; SDK, broader aerial/world expansion and AR have distinct future gates. No freeze expansion by implication.

**Future-state technical design companion:** [Recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [21-phase PNG architecture atlas](architecture/README.md) · [offline gallery](architecture/index.html). The diagrams and recommendations are owner-gated, not changes to the feature freeze or acceptance dates.

December 21, 2026 to June 21, 2027; conditional six-month target. Supplements [adopted charter](ringfall-unleashed-plan.md), [original Phase 0–20 roadmap](UNLEASHED-ROADMAP-0-20.md), [current maturity and gaps](CURRENT-STATE.md). Does not replace historical obligations.

## Binding freeze and north star

**Explicit scope addition, December 24:** after PR #129 merged, Michael requested a simpler landing page that keeps every game option and prioritizes immediate play/friend joining, supplied King/Queen photographs, and a tunable once-per-match adrenaline boost. [The implementation contract](FAST-PLAY-AND-ADRENALINE.md) places entry/navigation and portrait work in F09, fatigue/damage/replay correctness in F04/F05/F09, and visible feedback in F08. This specific approval does not authorize unrelated move, renderer, world or AI expansion and does not waive the existing release gates.

**Explicit scope addition, December 23:** Michael requested complete PWA support, including current and pre-release browser capabilities, after PR #123 merged. [The PWA work](PROGRESSIVE-WEB-APP.md) is authorized within F09 integration and F10 delivery: installation, coherent original-asset offline play, safe multiwindow updates, app lifecycle and feature-detected emerging APIs. [U18](USER-TESTING-EXPECTATIONS.md#u18--installation-offline-play-and-updates-f09-f10) defines its acceptance obligations. This addition does not waive the stabilization, original-quality, physical-device or release gates below.

Complete every existing exposed control, move, mode, animation, interaction, option, device and asset. No new families, venues/modes/districts, major renderer replacement, R2 migration or experimental AI promotion until 0.5.1 qualifies and Michael explicitly approves. Do not shorten animations, guarantee hits, weaken gates or hide bugs by disabling existing features. Preserve blood/reduced motion, recorded commands, deterministic authority and frozen archives. Existing MakeHuman runtime dormant. Capture preproduction can proceed offline.

Goal: a genuinely responsive backyard wrestling game with original FRWF performances, human likeness, materials, sound, believable physical contact and cinematic photography. Indistinguishability from live-action reference is an approved-shot creative target, not a current or universal device claim.

| Batch | Execution | Exit evidence |
|---|---|---|
| F00 Runner | Full authorized checkout, original assets, Node 24 parity | Executed exact SHA checks, reproduce failures |
| F01 Freeze | Actual ~5-second freeze across authority/render/input/UI/audio | Root cause resolved, no containment-only claim, extended matches |
| F02 Input | Physical edge, contextual legality, receipt, accessibility | 29,952 selector cases + guard variants; real journeys, ten eligible presses = ten visible attempts |
| F03 Chains | Run–Kick–Run; P–K–P–K; P–K–H–K; P–P–P–K–P–K; legal variations | No discarded valid earlier strikes, motion and recovery |
| F04 Paired | Locks, grips, lift/throw/slam/escape | Both seats, paid-grip fatigue exemption, defender priority, mismatched sizes, one impact |
| F05 Impact/ground | HP/cost and contact, falls and mounts | Actual hit/block/miss/evade and recovery, no phantom damage |
| F06 Ropes/air | Entry/exit/rebound/climb/dismount/dive | All sides/corners and both ring venues, legal defense and clearance |
| F07 Motion | Existing rig/physicality | Normal-speed multi-angle actual contact and no severe snap/slide/penetration |
| F08 AV | Nine cinematic situations, audio/haptics/blood/reduced motion | Event sync and no control interference |
| F09 Integration | All current launchers, modes, gear, saves, world and online | Real journeys, persistence, five venues |
| F10 Release | Full tests, hardware, human, production and rollback | Exact receipt and owner approval |

F00/F01 critical path. Work independently on reproducible existing defects; no speculative runtime or status-only PRs. Intentional authority changes need outgoing epoch archive and approval.

**Owner-directed handoff order, December 22:** complete all eleven engineering batches before the full user test. Use **accepted, pending user testing** only after the implementation and required engineering evidence are complete on the candidate. F10's engineering handoff package is distinct from its later physical-device, human and production approval. The [specific expectations](USER-TESTING-EXPECTATIONS.md) and [finite accounting check](TESTING.md#engineering-acceptance-before-user-testing) enforce that distinction; no older release gate is removed.

```mermaid
gantt
  title Conditional milestone dates
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  section Stabilization
  0.5.1 freeze :crit, f, 2026-12-21, 2027-01-18
  section Release
  0.6 Impact :a, after f, 28d
  0.7 Kinetic :b, after a, 35d
  0.8 Cinema :c, after b, 35d
  0.9 Intelligence :d, after c, 28d
  1.0 Unleashed :2027-05-24, 2027-06-21
  section FRWF production
  Capture preproduction :2026-12-21, 28d
  Pilot capture :2027-01-18, 28d
  Motion library and retarget :2027-02-15, 70d
  Roster scale and review :2027-04-26, 2027-06-21
```

| Dates | Milestone | Gate |
|---|---|---|
| Dec 21–Jan 17 | 0.5.1 integrate and stabilize existing scope; capture prep | F00–F10 and explicit freeze exit |
| Jan 18–Feb 14 | 0.6 Impact: enjoyable combat, two-hero one-venue slice; pilot capture | Real inputs/contacts/replays and human approval |
| Feb 15–Mar 21 | 0.7 Kinetic: mocap locomotion/pairs, IK and physical response | Interactive slice; mismatched size and actual control |
| Mar 22–Apr 25 | 0.8 Cinema: original photographed likeness, skin/gear, venue light, cameras, sound | Comparative original footage and native GPU/fallback |
| Apr 26–May 23 | 0.9 Intelligence: existing AI/objects/modes, motion library scale | Reciprocal unseen evidence and human review; experimental policy gate |
| May 24–Jun 21 | 1.0: roster, all venues/modes/device/rooms/show, content closure | Creative, QA, owner and authenticated production approval |

Targets: 60 Hz authority, ordinary eligible physical press-to-start p95 ≤100 ms; charter local feedback <50 ms p95 separately measured; desktop balanced 60 FPS/mobile sustained 30+ FPS on named hardware; 10-minute combat, 30-minute rematch, 24-hour hosted show, 100,000+ simulated bouts per major qualification. Zero unexplained drops, freezes, duplicate charges, severe snaps and unresolved P0. Proposed human ratings ≥9/10 controls/combat with sample/device/rubric. Original 660 distinct moves and 1,000 approved clips/variations remain post-freeze charter targets; 539 existing IDs must be accounted, not inflated. New world districts 1.1+ gated.

Six workstreams: combat/input/AI; animation/physics/capture; graphics/art; cinema/audio; world/modes; infrastructure/QA/Fight Lab. Proposed roles until staffed. Michael owns scope/release, FRWF supplies original capture and creative review, QA independently verifies. Daily reconciliation, twice-weekly playtest, weekly integrated candidate, monthly signoff. Dates shift if gates fail. Capture throughput and hardware are material dependencies; prioritize approved vertical slice, then scale. [Capture](FRWF-CAPTURE-PRODUCTION.md), [testing](TESTING.md), [coverage](GAMEPLAY-COVERAGE.md), [agentic delivery](AGENTIC-DEVELOPMENT.md).

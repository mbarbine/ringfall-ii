# FRWF2 Unleashed — Phase 0–20 execution roadmap

**Current sequencing overlay (December 21, 2026):** [1.0 execution roadmap](UNLEASHED-1.0-EXECUTION-ROADMAP.md), [dated Phase 0–20 ledger](CURRENT-STATE.md), [gameplay coverage](GAMEPLAY-COVERAGE.md), [FRWF capture production](FRWF-CAPTURE-PRODUCTION.md). Existing capabilities only during 0.5.1 freeze; broader phase obligations remain but expansion requires owner approval.
Owner direction: 2026-12-18. Baseline `8d03bcf5aa9a02e77558bcfb5c557f4421678da7`; rules 39, package 0.5.1. No open PRs at inspection. This extends the adopted [charter](ringfall-unleashed-plan.md), preserving its existing phase numbers (0–14), milestone sequence, replay protection, 660 distinct move and 1,000 approved clip targets. This is not a qualified release. See [implementation specification](UNLEASHED-IMPLEMENTATION-0-20.md) and [current maturity ledger](UNLEASHED-PHASE-MATURITY.md).

## North star
Immediate, precise control; expressive high-impact backyard wrestling; fluid body weight and paired contact; deep contextual variety; dense walkable world; compelling autonomous exhibition. The player presses a familiar button, gets a deliberate attack or a readable refusal, and sees the actual consequence. Never confuse a named profile with a new authored animation, or a successful build with gameplay quality.

## Priority and acceptance
P0 = blocking gameplay quality; P1 = major quality expansion; P2 = dependent breadth. Work can overlap where ownership is separate. Each phase remains open until measured qualification on an exact revision; source presence alone earns no sign-off.

| Phase | Priority / scope | Required deliverable and acceptance |
|---|---|---|
| 0 Baseline and reconciliation | P0; continuously | Exact main, open PRs, replay snapshots, baseline frame captures, input receipts, asset/license manifest, serving Worker SHA; no overwrites. |
| 1 Combat responsiveness | P0 | All physical Punch/Kick/Grab/Action edges receive queued/started/rejected/canceled/expired receipts. Touch, keyboard, pad, both seats, all venues; ordinary inputs produce actual hit/block/miss results, not only move starts. |
| 2 Animation engine | P0 | Continuous locomotion, turn/stop/reversal, ground recovery, full body transitions, paired throw and strike contact. Measured boot/hand/head error, joint continuity and clearance; no frozen pose or twitch regressions. |
| 3 Hybrid physics | P0 | Fixed-clock active-body response, planted feet, supported grips, ropes/mat/props, constrained impact energy, collision tiers. Record fall/release/landing contacts across builds. |
| 4 Graphics | P0/P1 | Original/licensed hero rigs with material detail, four LODs, WebGPU parity and WebGL fallback, configurable blood/bruise/sweat. Shader compilation and comparable device captures. |
| 5 Cinema and broadcast | P1 | Contextual unobstructed camera, deliberate impact cadence, replay cut/edit list, audio-inclusive export; compare source events and rendered frames. |
| 6 Combat intelligence | P0/P1 | Bounded visible-state Bayesian intention, distinct tactics, combo risk, movement inference, variety and reciprocity. Offline seeded cohorts and human control first; no experimental policy activation without gate. |
| 7 Injury and stamina | P0 | Persistent regional wear, exhaustion, recovery posture, readable wince, impact and blood controls; condition-based rules only in frozen/versioned epoch. |
| 8 Environment | P1 | Destructible tables/chairs/rails, pickups, carries, throws and counterplay; real contact and persistent debris, replay/room parity. |
| 9 Venues, crowds, audio | P1 | Five current venues qualified, unique crowd sections and event reactions, directional impact/rope/landing audio, all quality tiers. |
| 10 Open-world foundation | P1, gated | Dense fictional Front Royal Showground, real walkable routes, booking, training and scouting, bounded checkpoints and obstacles. Gate expansion on core combat. |
| 11 Modes and progression | P1 | Career, cups, tag, hardcore, survival, creation, rivalry, sensible rewards; migration and replay tests. |
| 12 FRWF Live | P1 | Continuous scheduled exhibition, stable card histories, no repeated deterministic outcomes, spectator reconnect, measured compute budget and highlights. |
| 13 Edge infrastructure | P0/P1 | Authenticated R2 byte/range/rollback verification, content-addressed streaming, Worker/DO ownership, CDN/cache/observability; no billing change. |
| 14 Autonomous Fight Lab | P0, continuous | Reproducible seeds, command traces, contacts/rig measurements, reciprocal cohorts, device evidence, exact-revision receipts. Never fabricate agent runs. |
| 15 Advanced strike and throw combinations | P0 | Kick-first strings, low/body/high transitions, punch–kick–throw links, uppercut/headbutt differentiation, counter and proximity arbitration, explicit manual override. No phantom combo credits. |
| 16 Ground offense and defense | P0 | Existing mount/drops/drag routes qualified, then new stomps, knee drops, seated kicks, elbow variants, ground-and-pound/escapes with distinct authored contacts and safe recovery windows. No free hits or unbounded mount loops. |
| 17 Ropes, apron, aerial and ring traversal | P0 | Directional exits/returns, hand posts, weight transfer and leg clearance, turnbuckle climb/descent, rebound attacks, apron attacks/dives; all four sides/corners, both directions, all ring venues. |
| 18 Animation and asset closure | P0/P1 | Move-to-clip/contact/material/prop/audio matrix; repair missing anticipation, contact, release, recoil and recovery; original asset provenance and LOD coverage. Actual rig captures before approval. |
| 19 Connected world expansion | P1/P2 | Training gyms, locker rooms, alley/backstage, event entrances, rival encounters and persistent career relationships; route/collision/checkpoint validation, streaming budget. No empty district or gated core bypass. |
| 20 Unleashed qualification and release | P0 | Close all original acceptance groups plus 15–20, exact source suite, archive/replay, full browser/device/visual/native GPU, R2 and Worker deployment receipts, rollback drill. No percentage-complete substitution. |

## Execution waves
A: 0, 1, 2, 7, 15, 16, 17 — fix control, physical feedback, contextual timing and movement before content inflation.
B: 3, 4, 5, 6, 8, 9, 18 — coherent paired animation, rich presentation, environments and calibrated intelligence.
C: 10, 11, 12, 13, 14, 19 — persistent connected experiences and edge delivery; 13/14 begin immediately in parallel with A where credentials and runners permit.
D: 20 — exact candidate qualification, release, production verification and rollback.
Milestones remain 0.6 Impact, 0.7 Kinetic, 0.8 Cinema, 0.9 Intelligence, 1.0 Unleashed. Do not infer version or production rollout from a commit.

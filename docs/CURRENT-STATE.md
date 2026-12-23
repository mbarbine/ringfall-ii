# FRWF2 current-state and gap ledger

## December 23 evidence enhancement candidate

[Draft PR #122](https://github.com/mbarbine/plathorm-FRWF-2/pull/122) integrates the retained guard-clearance, Open Gym ownership, five Open Rules combination routes and final-render camera evidence corrections. [The exact validation record](evidence/evidence-enhancements-2026-12-23.md) identifies runtime `0a215aa8`, passing native/contact/controls checks and the failed original-quality browser/capture attempts. The latest saved [user test specification](USER-TESTING-EXPECTATIONS.md) is synchronized here. This candidate remains held for qualification; no F00–F10 batch, user result or release approval is closed by this entry. The historical ledger below retains its original date and evidence scope.

**December 22, 2026** · Both strike geometry sweeps passed across 506 ordered pairings. Fresh rules 39 cards use [paired falls and new climbable scenery](evidence/paired-physics.md) and [continuous garment contact between wrestlers](evidence/garment-pairs.md). [Earlier transfers](evidence/free-climb.md) and [environmental chains](evidence/environmental-chains.md) remain available on their own cards. Physical devices, live room timing and full visual sign-off remain open.

Documentation review: December 21, 2026. Detailed evidence baseline [1c5d328](https://github.com/mbarbine/plathorm-FRWF-2/commit/1c5d328a089a5ed3f636345bbf2fd68b3caa0c41). This docs commit integrates on 9599da681aef12dd69517adc2661341170e263d8; concurrent later runtime changes are not newly qualified by this review. Package 0.5.1, rules 39. Feature freeze: complete existing scope before adding features. No fresh full-suite, physical hardware, live production or owner playtest receipt established here.

## Existing implementation and documented evidence

| Category | Current evidence | Remaining gap |
|---|---|---|
| Input | Physical edge receipts, contextual mapping, local reservations; 29,952 base selector combinations | Actual device/input coverage, latency, locks and freeze |
| Repertoire | 23 built-ins, five venues, 528 league + 11 mat = 539 documented IDs | Registry is not a qualified move count; refresh on exact SHA |
| Pose / roster atlas | 314 CPU-observed IDs and 3,444 poses in separate roster workload; initial 2,156 joint views | Staged/proxy/CPU evidence is not actual human gameplay |
| Grapples | 22 sampled pairings, 32 exits and 15 impact sequences | Direct support anchor absent on 63 sampled routes; exits need palm/garment review |
| Ground | 2,552 controlled attempts, 484 full-rig probes and reported HP/event checks | Stationary setup; approach, physical input, live pacing and complete visual acceptance |
| Aerial | Four documented keyboard browser passes with Chad/Dale in Dome | Full roster, guard/evade, contested climbs, devices |
| Animation/physics | Procedural pose/IK, linked limbs and body, motion handoff and floor/support audits | Snapping, grip contact, full weight transfer, garment/hair, authored capture |
| Graphics | Three.js 0.187.0 production WebGL, isolated GPU lab | Real photo-derived rigs, native GPU parity, LOD and shader qualification |
| Cinema/audio | Event-linked cameras, film, replay/export, synthesized audio | Normal-speed obstruction, cue sync, physical listening and original recordings |
| AI | Bounded observed-state local assistance, CPU and offline policy candidates | Reciprocal failures; no experimental promotion |
| Modes/world | Existing Showground, bookings, customization, modes/progression and exhibition | End-to-end route, persistence, room/device and sustained show evidence |
| Edge | Worker, static assets, five DOs, AI and six-hour cron | Serving identity, rollout/rollback, WAN and cost; R2 opt-in |

Sources: [ground review](evidence/ground-review.md), [quality register](evidence/move-quality.csv), [roster atlas](evidence/roster-atlas.md), [move audit](evidence/roster-move-audit.md), [contact review](evidence/contact-review.md), [context qualification](UNLEASHED-CONTEXTUAL-QUALIFICATION.md), [gameplay evidence](UNLEASHED-GAMEPLAY-EVIDENCE.md). Counts overlap and represent different workloads/revisions. Last recorded owner scores Dec 19: controls 2/10, combat 4/10; not current re-rating. Dec 18 estimated implementation 16/38 equivalent groups (42%), zero complete signoffs in that historical review; no defensible new aggregate score.

## Phase 0–20 ledger

A = substantial implementation/scoped evidence; P = partial; E = experimental; G = broader scope gated; B = release blocked. All require acceptance, none is a verified release.

| Phase | Maturity | Remaining work |
|---|---|---|
| 0 Baseline | A | Runner, 54 findings/11 screenshots, provenance and production identity |
| 1 Responsiveness | P | Freeze, locks, physical edges, movement and actual outcomes |
| 2 Animation | A procedural | Paired continuity, IK, original mocap/retargeting |
| 3 Physics | P | Weight, balance, body/prop, surface contact |
| 4 Graphics | P/E | Current tiers, skin/hair/cloth, native GPU and photoreal assets |
| 5 Cinema | A | Natural camera, obstruction/control, replay/export |
| 6 Intelligence | P/E | Existing CPU quality, reciprocal unseen fairness |
| 7 Injury/stamina | P | HP/cost integrity, paid-grip exemption, wear/recovery |
| 8 Environment | P | Object ownership, real contact and destruction |
| 9 Venues/audio | P | Five venues, crowd, sound/mute, haptics, devices |
| 10 World | G | Existing hub/gates/save/return only |
| 11 Modes/progression | P | Existing modes, career, custom roster and migrations |
| 12 Live | P | Scheduler, reconnect, replay and 24-hour hosted soak |
| 13 Edge | A | Current release/rollback; R2 later |
| 14 Fight Lab | A tooling | Complete actual runs, mirrored/unseen and device evidence |
| 15 Combos | P | Run–Kick–Run, mixed chains, legal continuation |
| 16 Ground | A subset | Controlled matrix, real inputs and contact |
| 17 Ropes/aerial | A subset | All sides/corners, defense, room parity |
| 18 Asset closure | P | Every move mapped to actual motion/rights/LOD; capture |
| 19 Connected world | G | Current world first, expansion gated |
| 20 Release | B | Exact candidate, full tests/hardware, creative and rollout |

## Release blockers and gaps

| ID | Priority | Closure |
|---|---|---|
| G01 Freeze | P0 | Reproduce original ~5-second freeze and cause; independent clocks; correct it and verify 10-minute combat/30-minute rematch |
| G02 Runner | P0 | Full authenticated checkout/original assets; executed exact SHA tests; prior DNS/CI failures not game failures |
| G03 Replay | P0 | Main added platform-specific expectations in `f8787c7`. [Local rerun and archive evidence](evidence/kinetic-mount.md) cover rules 15/25/28. Retain clean candidate and cross-platform replay checks |
| G04 Inputs | P0 | Every edge accountable; ten eligible edges = ten distinct moving attempts; mixed chains |
| G05 Lock/grapple | P0 | Acquisition/retention/release, invalidation, zero-reserve paid grip, no orbit, defender priority |
| G06 Damage | P0 | Per-action/contact ordinal HP/cost reconciliation, legal chip and noncombat loss, no phantom/double charge |
| G07 Motion | P0 | Actual normal-speed/multi-angle rig contact, no severe snap, slide, clipping |
| G08 Existing scope | P0 | All registry IDs, launchers, modes, props, settings and venues accounted |
| G09 Devices | P0 | Physical keyboard/pad/touch, Safari/native GPU, WAN, thermal, human review |
| G10 Gate tooling | P0 | Extend checker beyond original 38 groups/0–10; pass detached receipt through wrapper; clean SHA, full stage inventory |
| G11 Rollout | P0 | Authenticated build/Worker/served asset hashes and compatible rollback |
| G12 Capture | P1 gated | Original rights, take/rig/clip manifest, interactive vertical slice |
| G13 Experiments | P1 gated | Native WebGPU, R2 and experimental AI require approval and qualification |

Prior evidence: [responsive controls](evidence/responsive-controls.md), [modern runtime](UNLEASHED-MODERN-RUNTIME.md), [historical maturity](UNLEASHED-PROGRESS-2026-12-18.md). Integration/QA and domain leads own G01–G11, FRWF/asset team and Michael G12, infrastructure/render and AI evaluation G13; proposed roles, not assigned staff. **HOLD release** until actual acceptance. Source review is not qualification.

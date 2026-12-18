# Ringfall II — 54-finding reconciliation

**Phase 0 · pinned source `d32d84ce` (PR #26 merge) · December 18, 2026**

This record reconciles the 54-finding register in
[the repair plan](combat-repair-plan.md) §3 against the source as it stands
at the pinned merge. It extends the plan's §8.1 dispositions finding by
finding; it does not replace them, and where this record and §8.1 differ in
emphasis, §8.1's stage evidence governs the earlier checkpoints. Statuses use
the plan's own vocabulary:

- **Implemented (bounded)** — a code correction exists in the current source
  with regression coverage at some recorded stage. It is not a claim of
  final rules 39 qualification, human approval or device evidence.
- **Partial** — a mechanism exists and is covered for the tested cases; the
  register's full requirement remains open in the stated respect.
- **Retained** — existing behavior is deliberately preserved; the deeper
  requirement remains open work.
- **Open** — no qualifying evidence exists yet. Stated plainly, never
  padded.

The fresh automated evidence for this reconciliation is the Phase 0 baseline
run at the pinned source (Node suite, timing probe, legacy golden gate and
seeded card; tallies in the baseline record). Three legacy-authority snapshot
mismatches were reported against the merged tree — `tests/intent26.test.js`
(rules 15, seed 17), `tests/pursuit.test.js` (rules 28) and
`tests/second-wind.test.js` (rules 25 tapes). They do not reproduce at the
pinned source (a focused re-run of the three files passes 25/25) and belong
to a later tree state; they are under active fix by the owning bisection,
with restoration of the pinned behavior preferred over re-pinning. They are
recorded where they touch a finding and are not reclassified here.

## D — Immediate defects and regression risks

| ID | Status | Evidence at the pinned source |
| --- | --- | --- |
| D01 | Implemented (bounded) | `src/symmetric-exchange.js`: contacts share one eligibility frame; a landed blow cannot erase its peer. Covered by `tests/exchange.test.js` and the mirror cases in the suite. Broader human/network fairness remains open per §8.1. |
| D02 | Implemented (bounded) | Rules 39 held-input lease is 1,000 ms from a fresh server receipt on a monotonic clock; explicit neutral cancels queued offense; a heartbeat alone does not. Historical epochs keep their 600 ms lease. `edge/worker.js`, `src/rooms.js`; `tests/room-input.test.js`, `tests/guard-ownership.test.js`. |
| D03 | Implemented (bounded) | One input-ownership gate across keyboard, pointer, touch and controller paths in `src/input.js`; inactive edges require a fresh press on return. `tests/gamepad-input.test.js`, `tests/pointer-input.test.js`, `tests/guard-ownership.test.js`. |
| D04 | Implemented (bounded) | Recipes are generated from current-rule metadata (`recipesFor` in `src/impact.js`); the four unreachable kick-finisher routes are repaired without violating button meaning. `tests/call-shortcuts.test.js`, `tests/control-guidance.test.js`; the timing probe completes its recipe strings (see baseline). |
| D05 | Partial | Structured refusal reasons are written on receipts across the tested stamina, state, queue and context failures (`inputReceipt` reasons in `src/command-queue.js`; `tests/strike-feedback.test.js`, `tests/command-input.test.js`). A single registry for every action and UI/authority boundary remains open. |
| D06 | Implemented (bounded) | Clinch events carry a resolved side and effect dispatch consumes the event's contact identity (`pressSide` in the action context, `src/action-state.js`). §8.1 records the visible case captured; the distance fallback may still mask displacement in untested arcs. |
| D07 | Implemented (bounded) | Obsolete scheduler objects retire by immutable object identity, not by a rewritten rules field; missing alarms are repaired without defeating stored backoff. `edge/fight-lab.js`, `edge/channel.js`; `tests/ladder-epoch.test.js`, `tests/room-epoch.test.js`. The production obsolete-object inventory remains an operational unknown. |
| D08 | Implemented (bounded) | `labHealth` in `edge/health.js` bounds freshness against the current clock (`freshnessGrace`) and distinguishes fresh, stale, degraded and stopped states. `tests/fight-lab.test.js`, `tests/edge-show.test.js`. Long-running operational observation remains open. |
| D09 | Partial | Comparable pose fixtures, fitted support fixes and released-rule parity exist; eighteen static captures passed health checks at the 0.5.1 stage. Full-speed perceptual approval is still outstanding, and the original images do not identify exact seeds, actions or commits. |
| D10 | Implemented (bounded) | Five-press continuation across ready, recovery and grip contexts: per-press receipts, inside hand/knee grammar and layered authority/packet/seeded-pose tests (`tests/continuation-receipts.test.js`, `tests/command-input.test.js`, `tests/first-bell-receipts.test.js`, `tests/level-kick-receipts.test.js`, `tests/breakfall-receipts.test.js`). Normal-input browser cycle qualification and physical input-to-visible-start timings remain open; earlier insufficiently sampled probes remain failures on record. |
| D11 | Implemented (bounded) | Action-instance identity and start ticks are replicated (`src/action-state.js`); interpolation stays within a valid instance. `tests/action-frames.test.js`, `tests/live-frame-projection.test.js`, `tests/room-projection.test.js`. |
| D12 | Partial | The 22-tick fresh-grip contest and current acquisition timing (no release earlier than tick 23 from acquisition in current Roughhouse timing) are preserved in code and archived rules. The rules 25 tapes mismatch reported against a later tree (`tests/second-wind.test.js`) does not reproduce at the pinned source; it is under active fix by the owning bisection, recorded here without reclassification. Human reaction and WAN fairness, measured from the displayed cue, remain unverified. |

## C — Controls and combat limits

| ID | Status | Evidence at the pinned source |
| --- | --- | --- |
| C01 | Implemented (bounded) | Bounded per-press identity and the receipt ledger run through capture, queued offense, mat/carry continuations and reconnect (`src/command-queue.js`; design formalised in `src/combat-contract.js`). `tests/continuation-receipts.test.js`. Full field diagnostics and a unified interaction registry remain open. |
| C02 | Partial | Explicit grip grammar and context resolution exist (`src/context-command.js`, `tests/context-command.test.js`); the complete shared context registry — one source for legal actions and their hints at every boundary — remains open. |
| C03 | Partial | Directional target selection with hysteresis (`selectTarget` in `src/intent-model.js`; `tests/neutral-selection.test.js`, `tests/running-intent.test.js`). A target indicator and deliberate override remain open. |
| C04 | Retained | Existing air branches retained; fitted flight profiles checked (`tests/breakaway.test.js`, `tests/flight-rig.test.js`). Unified 3D air/world collision remains open. |
| C05 | Retained | Air routes remain specialized cases as documented. Explicit Jump→Grab/catch contracts remain open; no hidden exception was added. |
| C06 | Retained | Second Wind paced escapes retained. Physical dexterity, device and WAN equivalence — and any hold-assisted accessibility mode — remain open; the rules 25 tapes mismatch reported against a later tree is noted at D12. |
| C07 | Retained | Existing grips, counts and inside choices retained with clearer release ownership (`src/grip-intent.js`). The deeper contested-position graph remains open. |
| C08 | Partial | Second Wind ground pickup and third-seat saves retained; paired receipt/cancellation corrected; mounted head/body choice and the timed bridge are in the focused contact checks (`tests/mat-combat.test.js`, `tests/mat-recovery.test.js`). General ground-position transitions and four-body ownership/collision coverage remain open. |
| C09 | Retained | Counts and inside choices as C07. Rope breaks, attacker pin pressure and a general pin-position struggle remain open. |
| C10 | Retained | Corner options retained with distinct routes documented in the plan; complete perch/air unification remains open (`tests/corner.test.js`). |
| C11 | Partial | Action receipts and exact packet transitions improve visible agreement (`tests/contact.test.js`, `tests/room-projection.test.js`). Shared volumetric contact descriptors remain open: hits still use simplified authoritative geometry while the renderer fits limbs. |
| C12 | Partial | As C11: receipts improve agreement; safe local anticipation and measured reconciliation remain open. Current snapshots remain every four simulation ticks. |
| C13 | Open | Human fun, readability, beginner success, repetition and voluntary rematch rates remain unmeasured. No synthetic result in this record is offered as a substitute. |
| C14 | Partial | CPU release budgeting corrected; the fixed Fight Lab card met its two-family mean at the `cc934bf` stage and the current card passes at the pinned source (baseline record). Broader current-version balance sampling and any human pacing claim remain open. |

## V — Animation, physics, world and presentation limits

| ID | Status | Evidence at the pinned source |
| --- | --- | --- |
| V01 | Partial | `src/articulated-response.js` is a bounded articulated secondary layer — fixed-step joint particles, motors, limits, gravity and friction — not a motorized full-body ragdoll. Its own header says so. Calibrated mass/inertia remains open. |
| V02 | Partial | Articulated secondary joints, length/flex limits, torso exclusion and final support/contact solves exist (`tests/articulated-contact.test.js`, `tests/rig-contact.test.js`, `tests/physical.test.js`). A complete contact-priority residual solver remains open; a later correction can still undermine an earlier contact in untested poses. |
| V03 | Retained | Compact resting support and existing locomotion preserved (`src/locomotion.js` continuous gait clock; `tests/locomotion.test.js`). Full heel/toe, terrain, turn and brake loading and dynamic balance remain open. |
| V04 | Partial | Staged portable props, swept target/fixture contacts, floor settling and tested standing/carry clearance (`tests/body-clearance.test.js`, `tests/prop-clearance.test.js`, `tests/object-combat.test.js`). State-complete volumetric collision remains open; airborne paired prop cases remain excluded. |
| V05 | Partial | As V04 for props; ropes still deform visually and scenery damage applies selected rules. Bounded momentum, angular response and break thresholds beyond the staged cases remain open. |
| V06 | Retained | Original costume and identity preserved; bounded eye/hair adjustments retained. Reviewed topology, skin weights and corrective shapes remain asset-production work, not code. |
| V07 | Retained | Procedural hair/cloth/face behavior retained (`src/filaments.js`, `src/closeup.js`). Collision-aware secondary motion beyond the fitted cases remains open. |
| V08 | Retained | Incoming motion profiles retained; shared choreography still does not guarantee distinct silhouettes or complete defense/recovery coverage for every catalogue entry. The full audit remains open. |
| V09 | Retained | Incoming sightline/camera work retained (`tests/sightline.test.js`). Full occlusion solving and four-body framing remain open; the screenshot crop cause remains unresolved without the original replay. |
| V10 | Partial | Event-sensitive crowd behavior exists and is covered (`tests/crowd-attention.test.js`); resolved effect side and object sounds were added at the repair stage. Broader crowd art and silhouette variety remain open — the supplied guard image's repeated silhouettes are not closed by code alone. |
| V11 | Partial | Official/surface response preserved and effect anchors resolved (`tests/ringside-motion.test.js`, `tests/sound.test.js`). A complete spatial, licensed/original foley mix remains open; audio is synthesized. |
| V12 | Retained | Current renderer and reduced-detail fallback retained (`src/frame-budget.js`; `tests/frame-budget.test.js`). Physical GPU, thermal and memory tiers remain unmeasured — see the baseline record's outstanding baselines. |
| V13 | Retained | The WebGL renderer and its `onBeforeCompile`/`ShaderMaterial` paths are unchanged. A WebGPU migration with TSL parity and fallback qualification remains a separate, ungated workstream. |
| V14 | Partial | Exact sampled pose comparisons through rules 29, legacy authority/packet fixtures and named static captures exist (`tests/rules30-compatibility.test.js` through `rules38`, `tests/published33-36-compatibility.test.js`). The mismatches reported against a later tree touch historical epochs — `tests/intent26.test.js` (rules 15, seed 17) and `tests/pursuit.test.js` (rules 28) — and do not reproduce at the pinned source; they are under active fix. Exhaustive asset/version visual baselines across the catalogue remain open. |

## O — Liveness, persistence and operations limits

| ID | Status | Evidence at the pinned source |
| --- | --- | --- |
| O01 | Retained | Fight Lab policies and show formats remain bounded and authored (`src/card-lab.js`, `src/trials.js`; `tests/fight-lab.test.js`, `tests/trials.test.js`). Broader representative cases, holdouts and uncertainty tracking remain open. It is not a code-repair or animation-learning system. |
| O02 | Partial | Scheduler identity, backoff and freshness are repaired (D07/D08). Wall-time CPU deadlines for show generation, resumable expensive work and suspended-browser qualification remain open. |
| O03 | Partial | As O02: catch-up remains browser-controlled; "always playing" means a durable world schedule, not guaranteed hidden-tab rendering. |
| O04 | Partial | Explicit interrupted-room recovery is implemented: a restarted authority reports the interruption and closes ranked participation without inventing a winner (`edge/worker.js`; `tests/room-epoch.test.js`). Seamless checkpoint/journal recovery remains open. |
| O05 | Partial | Application-level streamed size, admission and capacity budgets are implemented (`edge/admission.js`, `edge/request.js`; `tests/edge-limits.test.js`). Verified account-level protection and capacity remain open; zone WAF settings are unknown. |
| O06 | Retained | Browser-capability identity and local progression retained. Recoverable identity, trust levels and latency-aware matchmaking remain open. |
| O07 | Retained | Device-local saves retained with versioning in places. Visible failure handling, export/recovery and optional account sync remain open. |
| O08 | Retained | Daily cards remain personal practice. Server-issued cards and authoritative verification for any shared leaderboard remain open. |
| O09 | Partial | Result timeline, same-seed retry and Encore goals retained; knockdowns are not labelled pinfalls (`tests/championship.test.js`, `tests/main-event.test.js`). Durable history and broader derived metrics remain open. |
| O10 | Partial | Health, compute and status visibility improved (`edge/health.js`). A complete authenticated moderation/recovery workflow and a retention policy remain open. |
| O11 | Partial | As O10. Production SLOs, verified capacity, actual operating costs and restoration evidence remain unproven. |
| O12 | Partial | Historical source manifests preserved and state additions kept compatible; the pinned merge itself is the current freeze for this record. An automatic full promotion gate remains open: Workers Builds can still publish main independently of a failing acceptance run. |
| O13 | Partial | Documented recovery and compatible readers exist (`docs/operations.md`). A rehearsed code/data restoration remains open; a deployment rollback does not roll back stored data. |
| O14 | Open | Full physical-device, controller, WAN, prolonged spectator, thermal and human-quality qualification is missing. This is the register's one fully open finding. The baseline record states the production method for each missing baseline; no automated result in this record substitutes for it. |

## Tally

| Status | Count | Findings |
| --- | --- | --- |
| Implemented (bounded) | 10 | D01, D02, D03, D04, D06, D07, D08, D10, D11, C01 |
| Partial | 25 | D05, D09, D12, C02, C03, C08, C11, C12, C14, V01, V02, V04, V05, V10, V11, V14, O02, O03, O04, O05, O09, O10, O11, O12, O13 |
| Retained | 17 | C04, C05, C06, C07, C09, C10, V03, V06, V07, V08, V09, V12, V13, O01, O06, O07, O08 |
| Open | 2 | C13, O14 |

"Implemented (bounded)" follows §8.1's usage: the bounded correction and its
recorded coverage exist; the finding's wider requirement — human, network or
device qualification in most cases — remains visible in its row.

## Screenshot contracts

The eleven screenshot contracts and the six later visual references
(IMG_3527–IMG_3532) are dispositioned in the plan's screenshot table and the
PR15 reconciliation's individual references; this record does not duplicate
them. Their status is unchanged by this reconciliation: the mechanisms they
exercise are covered by the D09–D11, V02 and V04–V10 dispositions above, and
their full closure still requires the normal-speed rendered review and, for
the reference pass, physical GPU compilation — neither of which this run
performed. No screenshot is republished here.

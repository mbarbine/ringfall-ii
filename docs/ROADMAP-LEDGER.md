# Ringfall II roadmap — full engineering ledger (archived)

> Archived 2027-01-01 during the open-source launch preparation. This is the complete roadmap ledger as it stood at that date, preserved verbatim. The public roadmap is [ROADMAP.md](../ROADMAP.md); the exact current state is in [CURRENT-STATE.md](CURRENT-STATE.md).

---

# Ringfall II production roadmap

## Project Renaissance · December 30 engineering cycle

Follow the [implementation ledger](docs/renaissance/EXECUTION-LEDGER.md) and [R00–R13 checks](docs/renaissance/QUALIFICATION-MATRIX.md) alongside the original F00–F10 gates. The capture route uses fresh synthetic footage. Renderer, physical tracking and learned policy changes require independent qualification before any default changes.

## Private multiplayer · January 1, 2027

Source on main supports private rooms of two through six players. Ranked play stays one on one. The Worker owns the 60 Hz simulation clock. Room clients negotiate capacity before taking an extended seat, and each client keeps a separate view of command feedback.

- Run `npm run test:rooms` for local Worker and WebSocket coverage. This includes a full room, seventh-player refusal, a sixth-seat reconnect and simultaneous host and guest recovery. Set `FRWF_ROOM_TRIOS_SOAK=1` to add a five-minute match, six unique rematch votes and a new attack from each seat.
- Run `node tools/room-stress.mjs` for deterministic checks across all five venues and five room sizes. The January 1 run checked 65,799 ticks, 854 hits and 61,815 viewer updates. These checks cover simulation, data delivery and interpolation without rendering.
- Run `npx playwright test tests/browser/room-capacity.spec.js` against a local Worker to exercise the room menu, join six independent browser contexts and check that each receives the booked roster, its own seat and live updates.
- Set `FRWF_ROOM_TRIOS_PRESENTATION=1` to additionally test six rendered arenas. Three keyboard and three emulated touch players must each send one attack, observe the matching server decision, display at least two attack frames and return to ready. The browser queue, capture-to-dispatch interval and observed start must each be within 100 ms. The test reports each seat separately.
- Run `node tools/room-broadcast-benchmark.mjs` to compare packet preparation and serialization against independent per-viewer projection. The benchmark verifies identical packets before reporting timings. It excludes connection latency and GPU work.

### Local results and remaining checks

The five-minute local run used the Worker, socket client and test from `ca3d9442f41891eecf5fa52d14ac387a28ddb2c1`. All 47 checks passed, including the rematch. The browser entry point and stylesheet differed from that revision and were outside this test. All 24 six-player attacks started. The 95th percentile from sending the command to receiving the server decision was 75 ms on loopback. This excludes device input and rendering.

On `0fc6e82c7142b72584cd882af071540d65412cfc`, 4,177 focused tests passed. Both graphics checks below ran in Chromium with shared software rendering.

| Check | What passed | What failed |
| --- | --- | --- |
| Six players, Performance graphics | Each player sent one command, received one matching start and returned to ready. Dispatch took under 1 ms after capture. | All six observed starts exceeded 100 ms. Two touch players recorded only one attack frame each. |
| Desktop host and emulated phone, Cinema graphics | The host's punch started after the guest joined. The final trace recorded five attack frames and recovery. | The 15-second recovery check timed out. The guest attack was never reached. |

**Qualification remains open.** Repeat on independent, hardware-accelerated devices including a physical phone. Check both host directions, input latency, motion and recovery. Production deployment remains with the owner.

## Current state — December 29, 2026

- **Production:** version `e29baa62` at 100% (deployment `cafdd238`, December 29, 2026, 17:59:47Z), deployed by Michael himself; Michael deploys FRWF2 himself, through his own route, outside the estate sequencing gate's deploy mechanics. Production source correspondence to `ea6db56d` is inferred from timing, not byte-proven.
- **`/motion` is fixed live:** it redirects to the Motion Lab (`/motion-lab`); route commits `b534ab9f` and `3ec0d1a0` are in the production source's ancestry, and an estate record verified the fix live on production versions `0aff5080` / `f667f6d2` (v0.5.3).
- **Main is ahead of production.** The Final Polish line and the December 29–30 evidence and verification commits on main (gameplay-evidence authority-tick work, A01 journal continuity and settlement, Render Lab cleanup retention, and highlight-capture finalization fixes, per their commit messages) are undeployed until Michael deploys them.
- **Open items, not done:** there is no `?combat=1` game mode (that flag gates only `tools/move-atlas.html`); Change 3 is absent; browser-level gameplay verification remains open. The in-game combat loop itself is integrated.
- **Health:** the estate error audit of December 29, 2026 found FRWF2 clean: 0 error-level events in 24 hours.

Historical milestones below are retained unchanged.

## December 26 execution directive

Full-scope development is approved. Run the existing six workstreams concurrently where authorized resources permit, plus player-informed AI refinement and schedule engineering. Sequence by critical path: establish actual runner and startup/freeze evidence, qualify native gameplay and rendering, validate edge/media/data delivery, then expand validated move, world, realism and streaming capabilities without reducing quality. New development need not wait for a separate freeze-exit authorization; each runtime release and policy promotion still needs its own evidence and approval boundaries. [Execution and provenance](docs/AI-REFINEMENT-AND-SCHEDULING.md) · [Cloudflare headroom](docs/CLOUDFLARE-HEADROOM.md) · [Current gaps](docs/CURRENT-STATE.md). Retain the historical milestones below.

## Move expansion and customization research track

[Worldwide combat atlas](docs/research/combat-atlas/README.md) · [Semantic review ledger](docs/research/combat-atlas/semantic-review.csv) · [Data-driven moves, body sizing and custom arenas](docs/COMBAT-EXTENSIBILITY.md). Research first; reconcile aliases and related families; qualify a reusable action/rig/arena contract before approving new move packages. Future character and arena customization remains owner-gated and must preserve replay/room compatibility. No feature-freeze expansion.

## Expanded platform ambition (December 21, 2026)

[Combat simulation platform charter](docs/COMBAT-SIMULATION-PLATFORM.md) · [Cinematic quality and comparison rubric](docs/CINEMATIC-QUALITY-BAR.md) · [Fighting repertoire](docs/COMBAT-REPERTOIRE-STRATEGY.md) · [Living world and vertical combat](docs/LIVING-WORLD-AND-TRAVERSAL.md) · [AR design](docs/SPATIAL-AR-ARCHITECTURE.md) · [Supplemental atlas](docs/architecture/platform/README.md).

Retain original phases 0–20, 0.5.1 freeze and conditional 1.0 schedule. First qualify the flagship. Portable runtime and host integrations, broader world/aerial/climbing expansion and spatial AR have independent future gates. Do not treat the June target as approval for these additional features.

## Proposed future architecture across all 21 phases

[Recommendations](docs/FUTURE-STATE-RECOMMENDATIONS.md) · [PNG architecture atlas](docs/architecture/README.md) · [Interactive offline gallery](docs/architecture/index.html). These are proposed design decisions, not milestone signoff or permission to expand features during freeze.

## Binding execution overlay · December 21, 2026

[Full 1.0 schedule and freeze batches](docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md) · [Phase 0–20 maturity and gaps](docs/CURRENT-STATE.md) · [Gameplay coverage](docs/GAMEPLAY-COVERAGE.md) · [Original FRWF capture production](docs/FRWF-CAPTURE-PRODUCTION.md).

0.5.1 feature freeze: complete and qualify every currently exposed capability before scope expansion. June 21, 2027 target is conditional on acceptance and FRWF capture capacity. Preserve all earlier obligations and archives. Historical roadmap text below is not fresh qualification.

**Unleashed expanded execution:** [Phase 0–20 roadmap](docs/UNLEASHED-ROADMAP-0-20.md) · [Implementation specification and ledger](docs/UNLEASHED-IMPLEMENTATION-0-20.md). The adopted charter and qualification gates remain binding.

**Contact Repair · 0.5.1 · rules 39**

[Complete screenshot repair and upgrade plan](docs/combat-repair-plan.md) · [Player guide](README.md) · [Branch review](docs/branch-review.md) · [Release evidence](docs/evidence/0.5.1-validation.md) · [Operations](docs/operations.md)

## Impact candidate · input feedback

The [five-press check](tests/keyboard-burst-trace.test.js) covers both seats against a guarding opponent with simulated keyboard, touch and gamepad input. [Frame stats](docs/controls.md#reviewing-a-combination) identify the selected moves and include buffered strike timing. The [timing follow-up](docs/evidence/responsive-controls.md) covers quick analog steering and pending commands between frames. Physical devices, room play and the wider context matrix remain open.

## 0.7 Kinetic candidate · dodge replies and landings

[Pickup and crowd review](docs/evidence/kinetic-pickups.md) covers Atlas’s rear lift, Wrecking Ball’s front release and camera visibility on phones and in crowded matches. [Timing and startup checks](docs/evidence/kinetic-timing.md) cover Nova’s rear lift of Chelsea, Britt’s front release against Wrecking Ball and the follow-up after a missed Grab. Next, inspect Steve’s rear lift of Chelsea and Holly Claw’s ringside release against Wrecking Ball. Check camera cuts and frame pacing on a physical GPU before release.

[Signature release review](docs/evidence/kinetic-follow-through.md) covers hand placement, reversal clearance, Dodge and Guard feedback, and venue rendering. Review the short input cue on touch screens and check the fast release and distant surface detail on physical devices before release.

[Reply controls](docs/controls.md#striking-after-a-dodge) and [measured results](docs/evidence/kinetic-response.md) cover one late attack after a dodge, reserve at guard break, delayed CPU defense, paired release timing, rope clearance and rendering under load. Review sustained pressure and frame pacing on physical devices before release. The candidate uses the existing rules and archive.

## 0.7 Kinetic candidate · recovery and standing combat

[Stamina and counter controls](docs/controls.md#catching-your-breath) and [simulation and motion checks](docs/evidence/kinetic-recovery.md) cover local recovery, changes of direction, retreating strikes, counter timing, CPU spacing, loaded pickups and jump landings. Keep the room and training policies unchanged. The next review should compare extended fatigue, corner pressure and throw transitions on physical devices before broader release qualification.

## Kinetic candidate · mounted combat

[Local controls](docs/controls.md#open-mat-practice-and-local-open-rules) and [measured results](docs/evidence/kinetic-mount.md) cover a mounted combination, guard, low-stamina escape and release in Open Rules and Open Mat Practice. The rider transfers weight toward the target and returns both hands to support. Impact follow-up covers queued pounce attempts, paid attacks, contextual defense and frame timing on slow displays. Keep the 0.5.1 freeze and existing rules until the broader device, motion, replay and release gates are met.

## 0.5.1 integration and follow-up

The [source review](docs/branch-review.md) combines main through `75a5a692` with Contact Repair `d9b9a70` and the separate room edits. Preserve the archived rules 30–38 paths, including the rules 38 source at Block Party `05cb6b72`. Track results for this revision in the [validation record](docs/evidence/0.5.1-validation.md).

- Compare [the new Film room sequences](README.md#film-room-and-surge) across detail levels. Check the supporting wrist on both sides of tick 129, the knee and heel transfer, and both faces on the simultaneous hit at tick 9.
- Check one neutral opening strike with assist on and off, including a touch during the entrance. Compare the recorded press, visible attack and outcome.
- Reproduce contact issues with [frame links](README.md#film-room-and-surge). Compare ringside drops, inverted holds and the hair drag from both sides. Both hair layers use the floor and two approximate body shapes. Hands, props, individual strand collisions and physical phone testing remain open.
- Check both room seats after a reconnect. Confirm queued moves from the old connection cannot fire and the other player can continue.

## What this repair addresses

A button press must survive capture, authority, networking and rendering as one identifiable attempt. The repair carries repeated attacks through short recovery and inside exchanges, keeps Punch and Kick as strikes in a clinch, and gives Action or Throw ownership of a release. It aligns paired metadata with action transitions, corrects supported lifts and cover posts, adds bounded articulated impact response, and stages chair/bin acquisition and projectiles. Room input ownership, reconnect identity, scheduler epochs and admission budgets have explicit regression cases.

The implementation preserves [Second Wind 0.27](docs/evidence/0.27.0-validation.md): paced escapes, the 32-tick fresh-grip contest, directional defense, ground pickup/saves, 96 reviewed routes, match timelines, Encore goals and preview bindings. It also preserves Aftershock 0.28: eight strike profiles, neutral range assistance, weighted inside choices, the three-contact level-change payoff and late Brawl pressure. The 0.26 standing queue and earlier rule paths remain.

[Crossfire 0.29](docs/evidence/0.29.0-validation.md), [Follow Through 0.30](docs/evidence/0.30.0-validation.md) and [PR15 Contact Repair 0.31](docs/evidence/0.31.0-validation.md) remain historical foundations. The [earlier integration decisions](docs/pr16-pr18-reconciliation.md) and [Breakneck-to-Block Party review](docs/051-source-reconciliation.md) cover their own source ranges. Breakneck and Block Party have different behavior under the same rules number.

## Candidate work and remaining obligations

| Area | Repair implemented | Remaining qualification or production work |
| --- | --- | --- |
| Input and agency | Physical press IDs, bounded receipts, distinct action instances, recovery/inside continuation, explicit Headbutt/Throw, category-preserving commands, ownership cancellation | Physical phone/tablet/controller timing, full device comfort and latency matrix; calibrated chaotic-input study |
| Intention and CPU | Bounded Bayesian opponent beliefs from visible state, directional target hysteresis, retreat/rush responses, affordable grip/release decisions | Calibrated probabilities, richer player-intention model, broader fairness and human preference studies |
| Contact and falls | Compact guard, supported paired fits, anatomical constraints, floor posts, bounded gravity/length/friction-driven secondary limbs | Full active ragdoll, mesh-surface penetration certification, complete motion-family review and corrective asset work |
| Objects | Interruptible pickup, chair/bin handling, staged release, swept target/scenery contact, deterministic settling and ownership | Full volumetric pair/world collision, arbitrary destruction, multi-object persistence and broader counterplay |
| Liveness and operation | Event-sensitive crowd, canonical scheduler retirement, fresh health, held-input leases, streamed limits, admission and explicit interrupted-room recovery | Actual cost/capacity, 24-hour wall-clock show, complete in-flight room restoration, account/moderation work |
| Art and performance | Existing rigs/art and later Block Party material, hair, crowd and venue work retained; original archive verified | Six supplied visual-reference targets: natural hand/body contact, expressive faces, distinct cloth/skin/hair, worn roughness, localized cyan/magenta light and independent venue life. Better topology/weights/faces/grooms, authored animation, physical GPU/thermal budgets and continuous visual review remain obligations. |
| Release | Incoming Block Party and Breakneck reports, earlier repair reports and original goldens preserved; new rules-39 source is being revalidated | Record Node, card, room, build, browser and rendering results against one revision. Keep deployment receipts separate. Earlier **431/431**, **252 bouts** and **18 static captures** belong only to `cc934bf`; physical-device, WAN and human-quality approval remain separate. |

The 54-finding limitation register, eleven individual screenshot contracts, six IMG_3527–IMG_3532 reference targets and ten-phase plan are in [the master document](docs/combat-repair-plan.md). Phase 10 open world stays gated behind convincing, reliable fighting. No voiceover work is included. A completed repair release does not mean the full program is complete.

## Candidate and recent releases

| Release | Rules | Evidence |
| --- | ---: | --- |
| 0.5.1 · Contact Repair | 39 | [Combined validation and checkpoint results](docs/evidence/0.5.1-validation.md) |
| 0.5.0 · Block Party, archived compatibility reference | 38 | [Exact historical report](docs/evidence/0.5.0-validation.md), [attribution](docs/evidence/0.5.0-source-attribution.md) and [five-commit source reconciliation](docs/051-source-reconciliation.md) |
| 0.40.0 · Ultra | 38 | [Retained historical guide](docs/ultra.md); later 0.5.0 work kept the same rules epoch |
| 0.39.0 · Breakneck | 38 | [Exact historical evidence at 316e4aa3](docs/evidence/0.39.0-breakneck-316e4aa3-validation.md); distinct from the earlier unpublished repair report |
| 0.38.0 · Full Contact | 37 | [Targeted kicks, inside strikes and roster gear](https://github.com/mbarbine/plathorm-FRWF-2/commit/8c8a608d0cba067fedf053777ce4ca9648055940) |
| 0.37.0 · Breakfall | 36 | [PR24: optional Sling/Drive and matching defensive response](https://github.com/mbarbine/plathorm-FRWF-2/pull/24) |
| 0.36.0 · Live Wire | 35 | [PR23: rope reversals, advancing strikes and style endings](https://github.com/mbarbine/plathorm-FRWF-2/pull/23) |
| 0.35.0 · Wild Card | 34 | [PR22: directional Fly, air catches and match objectives](https://github.com/mbarbine/plathorm-FRWF-2/pull/22) |
| 0.34.0 · Riot Act | 33 | [PR21: contextual clinch, carry and landing actions](https://github.com/mbarbine/plathorm-FRWF-2/pull/21) |
| 0.33.0 · Roughhouse | 32 | [PR20: named strikes/slams, standing drag and Open Gym](https://github.com/mbarbine/plathorm-FRWF-2/pull/20) |
| 0.32.1 · Ringside | 31 | [PR17/18 presentation and HUD correction](docs/pr16-pr18-reconciliation.md) |
| 0.32.0 · First Bell | 31 | [Exact incoming validation](docs/evidence/0.32.0-validation.md) |
| 0.31.0 · Incoming Contact Repair | 30 | [Exact PR15 source-stage evidence](docs/evidence/0.31.0-validation.md) |
| 0.30.0 · Follow Through | 29 | [Signature pursuit, retreat practice, timed replies and paired lift playback](docs/evidence/0.30.0-validation.md) |
| 0.29.0 · Crossfire | 28 | [Neutral footwork, Riposte, Brawl links, body hooks and bridge defense](docs/evidence/0.29.0-validation.md) |
| 0.28.0 · Aftershock | 27 | [Assisted contact, clinch choices and paired Brawl card](docs/evidence/0.28.0-validation.md) |
| 0.27.0 · Second Wind | 26 | [Escapes, 96 routes, roster study and resilience](docs/evidence/0.27.0-validation.md) |
| 0.26.0 · Ringside Rhythm | 25 | [Standing taps, grip contest, clearance and CPU results](docs/evidence/0.26.0-validation.md) |
| 0.25.0 · Breakaway | 24 | [Jump, sprint, recovery, struggles and kit](docs/evidence/0.25.0-validation.md) |
| 0.24.0 · Inside three | 23 | [Tie steering, daily card and scoreboard](docs/evidence/0.24.0-validation.md) |

The earlier prepublication review found active workflow definitions but no acceptance runs for the then-current main/draft, and could not read the repository-wide policy; no settings were changed. That dated observation is not a claim about the current policy or the newest remote commit. The 0.5.1 has no completed combined qualification or publication receipt in this document. Local acceptance, Cloudflare preview, main deployment and a live production playtest remain separate evidence. The source refresh preserves PRs through #13, merged as [9a759a24](https://github.com/mbarbine/plathorm-FRWF-2/commit/9a759a243e1d7856172c68eeb342637c0f03ab57), and the exact pnpm lock change. [PR #14](https://github.com/mbarbine/plathorm-FRWF-2/pull/14) subsequently merged **the plan only**, advancing main to `06777d1f`; that merge retained runtime 0.30.0 / rules 29. [PR15](https://github.com/mbarbine/plathorm-FRWF-2/pull/15) subsequently merged the distinct 0.31.0 / rules-30 source at `d1a428f7`. That earlier 0.39 repair checkpoint remains historical; the 0.5.1 / rules-39 candidate requires its own qualification and promotion receipts. PR #11 reconciles the old contact-timing branch in Git history without transplanting obsolete source. Follow Through’s base includes all 14 previously reviewed side branches. No branch is deleted by this repair.

## Earlier release context

The four release notices below retain their original source scope. Their build and timing statements do not qualify the current candidate.

**13 December 2026 · Breakfall 0.37.0 · rules 36**

[Play](https://frwf2.ja1.io/?quick=pocket&cam=live) · [How to change a throw and escape](README.md#breakfall--0370--rules-36)

The paired throw now has a second decision, two physical releases and a defender response. Camera, release cues, sound, landing motion and crowd follow the same event. Shared Three.js code is separated for caching. Production build and deployment verification only. Prioritize human review of the time to recognize a defensive cue on mobile and in a room with network delay.

**13 December 2026 · Live Wire 0.36.0 · rules 35**

[Open a real fight at the ropes](https://frwf2.ja1.io/?quick=rail&cam=live) · [Controls and openings](README.md#live-wire--0360--rules-35)

New normal-match openings, advancing strikes, three-hit style endings, queued grabs, rope reversals, running footwork and broadcast art. Production packaging and release checks only. Human playability, low-end frame times, screen-space contact and hardware input latency still need measurement.

**13 December 2026 · Wild Card 0.35.0 · rules 34**

[Play a shuffled match](https://frwf2.ja1.io/?wild=1) · [Directional launches and air catches](README.md#wild-card--0350--rules-34)

The new match rules, arena print, boot geometry, aerial contacts and ground follow-up are in this release. Gameplay measurements in the First Bell report describe 0.32.0 only. Remaining work includes device latency capture, contact review on the full roster, and human evaluation of the new match pace.

**13 December 2026 · Riot Act 0.34.0 · rules 33**

[Position-sensitive controls](README.md#riot-act--0340--rules-33) · [Try the clinch sequence](https://frwf2.ja1.io/?gym=riot)

The new input map links standing attacks to clinches, catches, carries and mat work. Sprint attacks open at tick nine above 3.2 m/s, and release remains available for six ticks after letting go. New presentation work includes a close clinch camera, shoulder and head clearance in a pin, hand support during lifts, hair movement and a narrower resting stance. These are procedural changes. The latest passes have production builds only. The earlier timing numbers cover 0.32.0.

## Follow Through and Crossfire review retained for the candidate

Try a short exchange in both seats, including a timed low check, a failed cover and an escape on the last available tap. Compare the same matchup at the fence and at a post. Use the result timeline to retry the setup before taking a fresh rematch.

| Area | Retained upstream behavior | Remaining review |
| --- | --- | --- |
| Controls | Timed neutral replies, signature pursuit, directional defense, timed grip release and paced escapes | Measure how long it takes a player to see and answer the cue on a real display |
| Contact | Paired landmarks, foot plant, recoil and fixed-step secondary motion | Review the largest sleeve gap, all support surfaces and the transition back to a standing pose on film |
| Moves | Sixteen new strike profiles, four throws, mounted body hooks and a timed bridge | Review silhouettes and misses at full speed, starting with the original 24 profiles |
| Arena | Deflections, skid, targeted dive steering, ground saves, official pursuit and crowd anticipation | Record four-player occlusion, edge clearance and clothing coverage at creator extremes |
| Rematch | Timeline, repeatable setup, CPU opening response and daily Encore | Compare player choices and measure fatigue from repeated contacts and pins |
| Broadcast | Private opening memory, next-card prefetch, retry count and late-alarm recovery | Observe a full production day, resource cost and policy cycle |
| Delivery | Local validation and independent Cloudflare deployment; earlier release records describe the then-observed Actions block | Verify exact Worker, both pages and reconnect behavior at release |

## Historical work packages

[Earlier release notes](docs/release-history.md) and [the previous execution brief](docs/next-phase.md) retain their original version-specific findings. The archive below is historical; the current tables and validation report govern this repair.

<details>
<summary>Expand earlier roadmap entries through 0.24.0</summary>

## Inside three · 0.24.0 · rules 23

Front ties support steering, guarded counters and three linked contacts that earn a power throw. The training card teaches the same commands as a live match. The daily booking uses ordinary singles rules and records local best efforts across retries. The new scoreboard reads the simulation totals in play, rooms, recordings and spectator seeks. The [release instructions](README.md#deploy-the-full-game) cover the production script.

## Ringside · 0.23.0 · rules 22

The [implementation and evidence record](docs/evidence/0.23.0-validation.md) covers per-wrestler styles, two-press selection, the official, arena effects and recovered art. This integrates the earlier rules 21 control changes. Previous sections document their own release targets.

## Close combat · 0.22.0 · rules 21

The release baseline is 0.21.0 / rules 20 at `bb8b3020c37fa542c431e79f1d1fc45b40b9168b`. PR #2 merged, Cloudflare production deployment succeeded, and [Live federation run 49134449560](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49134449560) passed. The [postmerge acceptance run 49134449597](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49134449597) also succeeded. Those are baseline receipts. The [0.22.0 acceptance record](docs/evidence/0.22.0-validation.md) records this pass's measurements; its release PR and exact-commit workflows record publication.

**Input contract.** Keep Punch, Kick, Grab, Guard, Action and Jump / Pin in the same six positions across desktop, portrait and landscape. Display the available move without changing the primary command sent by a device. Preserve Action covers, add the Jump pin/kick-out/count alias, and keep Dodge and advanced actions accessible in More. A cancelled contact cannot leave Guard latched or release a slide attack. Test actual game actions and damage, not a stand-alone control mock.

**Authority.** Browser and room ingress use bounded four-press FIFOs, preserving each press's modifiers. The simulation owns startup acceptance and recovery buffering for human rules 21 commands. Preserve deliberate order, cap bursts, report rejected or expired commands, allow defense to interrupt pending offense and clear stale input on reconnect. Replay the recorded press stream through the same authority. CPU commands keep their existing decision path; new human conveniences must not rewrite CPU cover choices. Old rules retain their input behavior.

**Move selection and movement.** Keep Punch within hand/forearm attacks and Kick within leg attacks. Neutral selections consider reach, stamina, approach and recent strikes; explicit directions and Guard keep their authored alternatives. Running Punch has clothesline, flying uppercut and diving forearm paths with actual takeoff, contact and replanting. Walking and running share a continuous distance-driven gait phase, with different stride lengths and support duty. A remote action must appear on its authoritative startup tick inside a packet interval.

**Contact and materials.** Inspect the controlling and defending hands in a collar tie, the receiving trunk around a carrier's head, the airborne elbow against its actual receiver, planted support, body/prop footprints and post-impact settling. Preserve controlled grip and throw paths. Any damped settling begins after actual impact; this work does not introduce a general free-ragdoll solver. Reduce painted collar teeth and oversized shader tears without changing costume identity, source UV orientation or preserved mesh data. Keep blood marks on their original side and retain the existing toggles.

| Acceptance area | Required frozen-candidate evidence |
| --- | --- |
| Inputs and feedback | Actual mouse, keyboard, two-thumb and gamepad presses; rapid ordered bursts, overflow, recovery, interruption, room batching and replay parity |
| Responsive pad | Six reachable targets, Jump outside More, remapped hints, no target collisions, drag cancellation, safe-area and orientation review |
| Running and support | Walk/run/stop transitions, roster cadence, planted feet, airborne uppercut and forearm contact, no forced hit on a miss |
| Paired combat and props | Neck/arm control, receiver defense, torso/crown clearance, elbow landing, standing prop clearance, prone rope footprints and post-impact damping |
| Materials and access | Original assets/mesh retained; blood off, reduced motion and performance settings; no new per-frame texture upload |
| Release | Complete tests, seven-format card, rooms, browser suite, asset inventory, production build, exact-commit CI, deployment and live smoke |

Targeted tests and local screenshots are useful intermediate evidence. Final counts and publication receipts belong in the validation record. Physical iOS/Android touch comfort, controller hardware, sustained frame time and broad multiplayer latency remain separate qualification work.

## Keep the show running · 0.21.0 · rules 20

The executable scope and remaining quality work are maintained in [the liveness upgrade plan](docs/liveness-upgrade.md). The released pass combines paired ground combat, continuous spectator scheduling, bounded Cloudflare policy evaluation, impact reactions and presentation. Its results are retained in the [0.21.0 validation record](docs/evidence/0.21.0-validation.md). Keep rules 19 and earlier deterministic; previous replay links must retain their original behavior.

The release must demonstrate all six ground actions and defensive branches from both seats; fitted short/tall contact and support; exact room interpolation; automatic spectator continuation through network and Worker failures; paired policy promotion and rollback; alarm recovery without audience-driven retry storms; and shared cards reconstructing the same outcome. A passing simulation cannot substitute for visible contact inspection or physical-controller playtesting.

## Step outside · 0.20.0 · rules 19

A perpendicular Dodge during the last six ticks of an incoming parryable strike commits seven stamina. Check both seats before advancing either. Only a strike that passes the normal geometry checks opens a counter. The nine-tick step uses the existing room contact field and leaves seventeen ticks to respond after planting. A queued answer starts on the plant. A missed or interrupted reply earns no practice credit.

Run `node --test tests/weave.test.js` and `npm run test:card`. For visual review, open `/?mode=training&drill=weave`. Check both directions on a phone and gamepad, watch the shoulder lead the step and verify the arm drag lands before the score changes. Check a room from both seats at normal speed.

## Design goals and release requirements

Players must be able to tell a clean hit, a block and a miss apart with the feed hidden. Aim, reach, stamina, timing and the opponent’s choices decide the outcome. A seeded match must give the same result on the authority and in a replay. A camera cut cannot take control away during a counter window. Live rooms, reduced motion and a blood toggle are part of the release checks.

Run the fitted-rig suite on actual wrestler models, the full match sweep on every venue and the browser checks on desktop and phone layouts. Test real-device input, low-power frame times and headset placement separately before claiming hardware support.

## Standing strikes · 0.19.0 · rules 18

A punch should start in the hand and shoulder while the legs carry the step. On a kick, watch the support boot stay down and the heel come back under the body. The authority owns travel and damage. The renderer receives the same step distance and angle in room packets and uses the fitted pelvis and leg lengths to keep support. A seek discards old contact marks.

- Keep the first damage tick, reachable limb lengths and the distinct paths for a clean hit, a guard and a miss. The standing-strike regression follows seven full attacks through recovery on the actual rigs. It checks early head travel, remaining travel before impact, support drift, deck clearance and the return of the free foot.
- Exercise all ordered hook pairings and the five movement paths in the normal test suite. For a roster sweep run `FRWF_GEOMETRY_SWEEP=1 node --test --test-name-pattern="different heights" tests/rig-contact.test.js` and repeat with `FRWF_GEOMETRY_SWEEP=close` for high kicks.
- Replay Dome seed 19117 with Chad and Dale on rules 18. Compare the two jabs at ticks 53 and 74 with the feed hidden. Follow the uppercut, missed kick, left hook and calf kick through tick 489. These visual checks complement joint distances, which cannot certify surface contact or player feel.
- Practice on a narrow phone with Hands and feet. Check that repeated hits, whiffs and blocks cannot advance the alternating requirement. Verify the pace resets on rematch and never changes a room clock.

Next, measure contact against the mesh silhouette as well as the joints, review running and spinning transitions separately, and compare timing and touch comfort on physical iOS and Android devices.

## Table camera · 0.18.1 · rules 18

Keep the landing visible when a rail blocks the referee’s path. The official can move to the near flank while the rail is standing. Auto checks the lateral clearance at the start of a lift and holds the angle through the landing. Cover positioning takes precedence for a count. Verify Underground 60148 in motion and on seek, including the table break at tick 145. Check both phone orientations. The next coverage target is overlapping bodies in four-wrestler exchanges.

## At the bell · 0.18.0 · rules 18

**Player control.** Six approaches vary how a CPU closes distance. Decisions use the venue, wrestler profile and the other wrestler’s observed movement. They cannot queue a forced attack or read the other seat’s input. Ordinary tactics resume at close range, at the ropes, on an attack, after contact or after 132 ticks. During a knockdown the CPU must allow 24 ticks before a ground lift and respect a committed recovery. Manual lifts keep their timing. Auto follows the nearest broadside through the carry with a rate limit. Fixed cameras and reduced motion stay available.

**Touch acceptance.** Preview counter choices from the current stick position on the pointer event. The preview must never consume a tap or advance the simulation. In the two-thumb exercise, verify the high kick cue during that same pointer event, then require the return to connect. Verify all eight combinations in the move list against the four touch buttons and their Guard variants.

**Comparison.** Use `npm run test:rematches -- --venues` with rules 17 and 18. Hold both the fighter pairing and the seed constant while changing venues. Count the ordered first four hits by move ID. Count the first hit, block, parry or secured grip as engagement. Fight Lab records both measures and rejects a start longer than five seconds. No input, stamina, damage, hit resolution or match clock is changed to meet a target.

| Hard singles, 2,530 bouts per version | Rules 17 | Rules 18 |
| --- | ---: | ---: |
| Distinct four-hit openings | 780 | 1,479 |
| Mean time to engagement | 0.653 s | 0.770 s |
| Slowest start | 2.33 s | 2.58 s |
| Mean distinct landed moves | 24.001 | 23.945 |
| Mean duration | 92.16 s | 91.86 s |
| Bouts flagged | 0 | 0 |

The gain is concentrated in the opening. Overall landed variety stayed close to 24 moves per match. Rules 18 produced 2,003 carry landings, 900 slips and 213 reversals across the card. A regression replays the same knockdown with and without a get-up command. The follow-up lift at tick 1055 must disappear on the recovery branch. Keep the 0.17.0 yard replay linked below on its original rules.

## Fight out of the carry · 0.17.0 · rules 17

**Design goal.** Give both players control from takeoff through release. The first legal release is tick 38. Grab can escape on ticks 20–37 and every 75 ticks thereafter while held. Resolve both seats together before the ordinary fighter update. An early throw press stays queued, another route replaces it and Dodge clears it. Disable the generic second reversal during flight. Prior rules retain the original timing and move choices.

**Motion and controls.** Preserve the mat pose in world space, move the pelvis over the shoulder and change hand targets during the release. The camera follows the paired rigs. The phone exposes Lift on front ties, names the four releases, supports a Guard slide and marks the escape window. The practice slowdown is local to the escape lesson. Test all eight release paths from both seats, the last valid escape tick, both exits, room interpolation, a two-hand seat and pickups from the floor. Fitted head and belt paths are proxies for visual continuity. They cannot establish clearance of every skinned vertex.

**Match quality.** The 0.17.0 release compared rules 16 and 17. On the same 506 ordered CPU pairs in five venues, the number of distinct landed carry moves across the card went from one to eight. Rules 17 produced 2,966 lifts, 1,970 landed releases, 790 escapes and 206 reversals. Mean clean move variety per match rose from 23.535 to 24.001 and throw families from 5.649 to 5.928. Mean duration rose from 91.12 to 92.16 seconds, with a 42.52–134.25 second range. No rules 17 bout crossed the existing flag thresholds, compared with three one-sided results on rules 16. Four-hit opening variety declined from 814 to 780. The mean longest quiet stretch rose from 4.71 to 4.75 seconds. These hard singles results do not measure human enjoyment.

**Next checks.** Track opening variety separately from finish variety. Expand fitted collision probes beyond the trunk and extremities to hair, sleeves and apron-edge contact. Check one-thumb slips, portrait layout and sustained frame pacing on an iPhone with Safari. The six-hour Fight Lab rotation measures landed carry IDs and reversals and gives a small selection bonus for variety. It never changes match rules or player commands.

## Breaking the carry loop · 0.16.1

**Regression from full-venue play.** The 0.16.1 comparison replayed 506 ordered pairings in all five venues under rules 15 and 16. Holding the seed fixed isolates the effect of changing the venue. In the yard, seed 83213 produced four successive powerbombs because a nearby object triggered a contextual lift. The original 33.55-second bout had 12 clean contacts to zero. The revised bout lasted 63.3 seconds and had 17 contacts to eight, with 14 changes of attacker.

**Acceptance.** Keep the original rules 15 recording playable and flagged. At the ambiguous input tick a manual lift must still work. The CPU must respect the existing carry cooldown. Compare the same bout through a complete pinfall and require two-sided play before Fight Lab can feature it.

**Venue results.** All 2,530 hard singles simulations with rules 16 finished in 43.50–134.25 seconds, averaging 91.12 seconds. No bout triggered the repetition threshold. One pair at seed 83055 triggered the one-sided filter in three venues. Fight Lab skips those candidates. The 506 seeds produced 814 distinct four-hit openings across five venues. The test intentionally repeats a seed in each venue, so arena changes do not guarantee different opening exchanges.

## Steer the counter · 0.16.0

**Requirements.** Sample the direction on the same tick as the attack input. The room, desktop and phone must agree on the available moves. An early parry opens a choice, with range, stamina, recovery, blocking and throw reversals still in play. Match rules 15 add five directional responses using existing fitted animations. Rules 14 recordings keep their original three. A CPU can switch height after a landed kick and choose a directional reply with enough stamina. The high kick now scales the hip drive with the distance to the opponent. The hit test and damage limits stay unchanged.

**Repeatable evaluation.** Run `npm run test:rematches -- --roster` to play every ordered pair in the 23-wrestler roster at hard difficulty, rotating across five venues with seeds 83000–83505. Compare the same matches across versions. Each opening is the first four landed move IDs. Immediate repeats compare each wrestler’s landed move with their own previous one.

| Measure across 506 matches | Rules 12 | Rules 14 | Rules 15 |
| --- | ---: | ---: | ---: |
| Distinct landed moves per match | 20.96 | 23.05 | 23.35 |
| Distinct move families per match | 10.58 | 10.28 | 10.56 |
| Matches with a landed high kick | 415 | 314 | 432 |
| Immediate repeats | 4.06% | 1.14% | 1.02% |
| Changes of attacking wrestler on successive hits | 15.32 | 20.90 | 20.43 |
| Matches with a playable takeover | 489 | 495 | 493 |

**Close contact.** Use `FRWF_GEOMETRY_SWEEP=close node --test --test-name-pattern 'different heights keep' tests/rig-contact.test.js` for all 506 ordered pairings at 0.74 m. Allow the hip to turn through on spinning kicks. Check the boot joint against the target and enforce the fitted bone lengths. These measurements cannot rule out clothing or mesh intersections.

**Continuous checks.** Every six hours Fight Lab records how many bouts included a high kick and the average number of throw families. The selection worker uses synthetic play and never deploys code or changes match rules. The 506 rules 15 bouts finished in 42.68–125.45 seconds with 506 distinct openings. This sample covers one venue per pairing. Test the remaining venue combinations, physical phones and high-latency rooms separately. Watch for the small decline in throw variety compared with rules 12 and look for recovery states where players cannot act.

## A clearer view of counters · 0.15.1

**Camera acceptance.** Over 80 hard singles matches with the same seeds and rules, 719 of 2,903 contact frames previously projected less than 60% of the distance between wrestlers onto the camera’s horizontal axis. The new angle reduced that count to 69. Keep it below 10% in the seeded test. This estimate uses the base camera at 60 Hz. Check overlapping limbs, props and special cuts separately in rendered replays. Recheck the Hupman and Dale Damage yard replay after camera changes.

## Change the finish · 0.15.0

**Player control.** A fresh Guard can catch an eligible frontal contact during eight simulation ticks. A new catch needs 30 ticks and another press. A counter has 26 ticks to start. Validate both seat orders, the original attacking slot, range, stamina and ring level. The cross and sweep must still pass normal contact checks. The drag must still admit a reversal. Training completion requires a landed return. Preserve rules 13 for replays.

**Alternate finishes.** Prefer a recent deficit when both wrestlers are standing on the same surface, close enough to engage, with at least 18 stamina available to the player and at least six seconds before the original finish. Fast-forward the same simulation from the bell with the actual inputs or both CPU seats. Check the reconstructed health before handing over. Keep this local and unranked. Omit the option if the match has no suitable point.

**Evaluation.** In 80 hard CPU matchups across five venues, rules 12 / 13 / 14 averaged 21.28 / 22.08 / 22.75 distinct moves and 10.58 / 10.11 / 10.26 move families. Mean durations were 85 / 91 / 88 seconds. Rules 14 averaged 2.76 parries and 2.61 landed returns. 76 bouts had a playable handoff. The family count is still below rules 12. These simulations describe the engine and cannot measure player enjoyment.

**Next review.** Compare the frequency of different throw families, late counter attempts that miss and the share of turns lost to low stamina. Check the timing cue on a physical phone and under realistic room latency before considering a wider window. No change to shared move timing is made by the scheduled worker.

## Fight Lab and second strikes · 0.14.0

**Goal.** Give a player more decisions after a clean hit and vary the opponent’s rhythm without changing how a direction selects a move. Keep ranked results, practice and recorded inputs separate from the match selection worker.

**Acceptance.** The alternate links require a clean opener against the same opponent. A blocked opener, a cancelled input and a replay of older rules cannot earn one. The first damage frame must put the wrist or boot within 18 cm of its target joint at both test distances. Pressure, circling, countering and tie-ups use ordinary commands. The CPU samples its own seed and committed events. No input prediction is permitted.

**Scheduled work.** At 00, 06, 12 and 18 UTC Cloudflare simulates eight full hard singles bouts across all five venues. A new ruleset starts once from a Durable Object alarm. The worker keeps eight reports per ruleset. Only scheduled work and the bootstrap alarm can run bouts. The public GET at `/api/fight-lab` returns the featured card, selection time, current metrics, flagged seeds and recent summaries. Live players send no telemetry to it.

Reject a bout for a lull over 14 seconds, fewer than seven distinct landed moves, a consecutive repeat rate over 24%, fewer than three landed moves by either player or a length outside 30–300 seconds. Rank the rest by variety and exchanges. Recent wrestlers, venues, opening moves and finishes get a temporary penalty. If all eight fail, keep the last valid pick in history. Metrics guide selection and review. They never overwrite authored move timing or deploy code.

**Next checks.** Compare full matches with returning players and physical touch controls. Measure whether a well-timed defensive choice can start a visible counter. The worker’s CPU metrics cannot measure player enjoyment.

## Replay framing on phones · 0.13.2

The timeline must leave the full camera view and seed visible when a long highlight arrives. The browser test opens the fan entrance, pauses, resizes to 320, 390 and 744 pixels and checks that the canvas still matches the viewport. Switching to a close-up must leave Pause in the same place on the 390-pixel phone. Validate touch feel and legibility on physical iOS and Android hardware separately.

## Fitted table clearance · 0.13.1 · rules 12

The reference pairing alone missed nine intersections in 46 landing scenarios. Build head-space contact points from each original mesh and check the shoulder seam as the receiver rolls past the timber. The extra work runs near an intact or collapsing table during vertical throws.

The regression in `tests/rig-contact.test.js` uses Chad as the carrier and every roster slot as the receiver for both the piledriver and jackhammer. Each case must reach and break the table. The test measures the deformed render mesh separately from the collision points and checks travel between ticks. It covers the Yard setup facing the long edge. Side approaches, custom clothing, shader-driven loose strands, oblique corner strikes and a moving second pair remain separate coverage goals.

## Inverted lifts and the three-count · 0.13.0 · rules 12

A player should see the head clear the table, the free hand brace, the near knee fold and the referee slap the mat. The count and the kick-out input share a clock. Every camera, network sample and replay must leave the result unchanged.

| Requirement | Regression check |
| --- | --- |
| No head through an unbroken tabletop during the Yard piledriver. | Sample the posed skin and hair inside the 1.60 × 0.665 m top before it splits. Check the clearance against the 0.679 m surface. Repeat with the jackhammer. |
| Keep both wrestlers in view. | Project heads, hands and feet in the inverted shot in portrait and landscape. Check the three-quarter view from either side of the press and leave room for the phone controls. |
| Keep the leg hook outside the covering hip. | Check the supporting knees, hand-to-knee distance, heel and boot heights across three pairings and both approach sides. |
| A green prompt must accept a press on the next simulation sample. | Submit a remapped Action at every offset in a count from both seats. Verify one success per beat and two separate successes at low health. |
| A count must happen beside the shoulders. | Check the fitted palm on each beat and the referee’s route past the rail. Replay Yard seed 174506 without scripted inputs. The break occurs at 3442, the first count at 4812 and the final three at 5107, 5167 and 5227. |

Run `node --test tests/physical.test.js tests/rig-contact.test.js` for the contact checks. Use `FRWF_FULL_CARD=1 npm test` for the full local suite with the expanded input sweep, then the room and browser checks. Review the [table sequence](https://frwf2.ja1.io/exhibition.html?a=holly_claw&b=mondo&venue=yard&seed=174506&rules=12&tick=3350) and [closing exchanges](https://frwf2.ja1.io/exhibition.html?a=holly_claw&b=mondo&venue=yard&seed=174506&rules=12&tick=4601) with the move feed hidden.

**Remaining work.** Extend measured surface coverage to fingertips, long hair during rolls, the edges of broken furniture and simultaneous tag exchanges. Evaluate referee paths in crowded corners. Profile the fitted referee on physical phones and verify the count on a headset. The current contact constraints leave the authority in charge of the outcome. They do not provide general rigid-body collision for every prop and character.

## Solid tables · 0.12.0 · rules 12

**Goal.** A player should be able to use an intact table for separation, steer a throw onto it and then walk across the wreckage. The match, replay and both players in a room must agree when it breaks.

| Requirement | Acceptance check |
| --- | --- |
| Block walking, sprinting and grounded contact through a table. Preserve motion along an edge. | Replay the same two-wrestler approach under rules 11 and 12. Check both short ends, long sides and corners against the fitted 1.60 × 0.665 m top. Use 0.53 m center clearance on open floors and 0.34 m in the tighter ringside lane. |
| Keep the fight moving. | Start a pair of CPU opponents across each axis of the table. They must find a route around the edge and reach striking or grappling distance. |
| Break on the descending body, even when the boots miss. | Sample the Yard powerbomb at ticks 60–69. Expect one break at 62, followed by one landing at 69. Preserve the original support frame, wood and trim in the collapse animation. |
| Keep one damage calculation and one break event across clients. | Compare the compact room event timestamp with the other player’s full state. Compare landing marks independently. Scrub through the contact between two snapshots. |

Run `node --test tests/table.test.js tests/wreckage.test.js`, then `npm run test:rooms` and the browser drills. The 2,530 seeded CPU singles under rules 12 ran from 32.32 to 136.50 game seconds, with a median of 75.97. The sweep produced 1,942 pinfalls, 543 knockouts, 45 submissions and 2,431 distinct sequences of the first five selected events. These numbers measure simulation variety. They do not measure input latency or player enjoyment.

**Next prop work.** Audit rail and pallet contacts at the same fitted scale. Check the swept path of boots and elbows on dives, carrying near corners and four-wrestler scrambles. The current collision model uses a standing radius and a falling body segment. The folding frame and fragments are visual effects. Review remaining intersections frame by frame before adding more solid objects to narrow lanes.

## Ringside reactions · 0.11.0 · rules 11

### How to judge a match

Turn off the feed. Ask a player to identify the attacking leg, the defender’s response and who can move first. A new name alone fails this check. The change of direction, joint path, point of contact and recovery should still make sense in slow motion. A guard or a swing in open air must never create an injury. The same input and seed must preserve the result through pause, replay and room snapshots.

| Area | Requirement | What to verify |
| --- | --- | --- |
| Direction | Eight standing diagonal kicks, four with Guard. The up pair attacks high and the down pair strikes low. | Compare approach, impact and recovery. Forward sprint and the neutral clinch retain their own moves. |
| Footwork | The support leg carries the shift. A checked low strike meets a shin. A confirmed low strike changes the receiver’s stride. | Only hits on the same side compound. Speed loss caps at 17% and fades over 225 ticks. |
| Wear | Distinguish a fresh fighter from an exhausted one. Accumulate damage separately on each side of the face. | Inspect the first clean hit, a repeated hit, an unmarked block and the blood toggle. Fabric splits expose dark lining. Limit mat stains to the latest 12. |
| Audience | The seats closest to an exchange react first. Signs use the card and current event. The lights follow the crowd. | Flashes come from individual seats. Reduced motion suppresses flashes. Spectacle must leave the play area readable. |
| Interference | Only standard local singles in a ring allow an interruption. It cannot award a fall, heal a fighter or introduce a third player slot. | Seek before entry, through contact and after the exit. Test a guard, an active strike, assistance and cancellation. |
| Replay | Preserve earlier rules. A moment link must recreate the match from inputs and seed. | The Link control includes the 60 Hz tick. The new matchup and replay buttons clear that offset. |

### What ships

The boot follows a curved path through its chamber, extension and return. Opposite arcs share the same two-bone reach constraint. The leg hit travels with a room frame, as do fabric wear and delayed drops on the canvas. The head shader layers bruising, a split brow and a wet lower lid over the existing face map. Shirt dampness, stains, lining and loose threads are surface shading. Geometry stays intact. One bent knee and staggered heels soften a resting fall. Fragments move clear of a downed torso. The larger tag camera leaves more room for simultaneous action.

A seeded invitation selects about one in six eligible cards. After 22 to 37 game seconds the guest needs recent action and a clear entry within seven more seconds. They come in under the rear ropes. They may head straight for the wrestler behind on health or cross the opponent’s path first. A clean approach gives that wrestler up to 12 Hype. A front guard sends the fan over the nearest ropes. An active strike that catches the fan spends its contact. Pins, holds and trips to ringside can end the visit early. Neither the camera nor the number of rendered frames decides the outcome.

### Reproduce the release card

Use `node tools/roster-sweep.mjs > matches.csv` for the 23-wrestler roster, both orders of every distinct pairing and all five venues. Across the 2,530 standard CPU matches the shortest, median and longest times were 32.32, 75.92 and 136.50 game seconds. The sample produced 1,949 pinfalls, 535 knockouts, 46 submissions and 2,429 distinct strings of the first five selected events. This checks variety in the opening and the time limit. It cannot measure enjoyment or human balance.

Only the two rings were eligible. Across 1,012 eligible cards, 179 fans entered. Of those, 101 reached their wrestler, 62 went over the ropes, 14 were knocked down and two withdrew. The [three playable examples](docs/release-history.md#watch-three-unscripted-run-ins) reproduce real CPU decisions with rules 11. Test the event and timeline checks with `node --test tests/house-night.test.js`. The full-match skeleton test adds Beer Bandit Bill vs Atlas, seeds 17 and 11. It bounds per-tick movement of the hips, head, wrists and boots. The rendered mesh still needs visual review at close range.

### Next milestones and release gates

1. **Contact and silhouette.** Compare both directions of each high and low arc from front, side and overhead. Add contact checks at the outer boot and glove surfaces. Look for a trapped support foot, hair through a shoulder, a guest crossing a recovering fighter and a limb inside a second tag exchange.
2. **Crowd and character art.** Replace the shared spectator rig on the referee and visiting fan with dedicated gait, grab, exit and landing clips. Compare side-by-side lighting and fabric breakup on dark, light and patterned outfits. Budget secondary cloth and hair motion against a four-wrestler scene.
3. **Human playtests.** Use the touch slide, keyboard chord and controller bumper in ten bouts per pair. Log unintended moves, reads with the feed hidden, early losses and voluntary rematches. Capture physical iPhone and Android input latency and frame-time percentiles. Browser emulation covers layout and event handling.
4. **Network and tabletop.** Keep interference out of authoritative competition. Repeat reconnect checks with packet delay and spectators. Check real WebXR placement, scale, accessibility settings and view stability on supported hardware before advertising device support.

Older entries below retain the acceptance evidence and design decisions for their respective releases.

## Directional strikes and front holds · 0.10.0 · rules 10

Added explicit directional priority, confirmed inside hooks and knees, guard, reversal and queued releases. The lift camera fits both heads and the supporting hands in landscape and portrait. The carrier rotates around the hips. Repeated knockdowns blend from the interrupted recovery. Beer Bandit Bill vs Atlas on hard, seed 7, covers a dive during a get-up. Rules 9 remain selectable for old recordings.

All 2,530 ordered singles bookings completed in 31.42 to 128.77 game seconds with a median of 75.52. The first five selected event labels produced 2,425 distinct strings. Those counts describe the fixed seed set and do not measure player enjoyment.

## Flight, contact and recovery · 0.9.0 · rules 9

Unassisted swing paths use the wrestler’s measured reach. The final alignment stops tracking the defender after impact. A low check lifts the facing shin and a body guard drops one arm. Ground reaction, weight transfer and the contact clock are sampled separately. Local play presents the contact tick before advancing. Sparse room frames start the reaction and the visible result on the same event tick.

Local inputs preserve quick taps across the opening ticks of a strike. The replay stores each action on the simulation tick that accepted it. Stamina, reach, chip damage and the online protocol remain unchanged.

The fitted-rig checks follow six inputs through clean, guarded and out-of-range attempts. They measure actual extension, target gap, post-contact separation, recoil, effect origin and kick height. Additional tests cover a three-press burst, its replay and contact inside a four-tick room packet. Run `FRWF_GEOMETRY_SWEEP=1 node --test --test-name-pattern="different heights" tests/rig-contact.test.js` for the full ordered cast at 1.1 metres. Use `node tools/roster-sweep.mjs > matches.csv` for seeded autonomous singles across every venue.

## Queued actions during a render stall · 0.8.3 · rules 9

The local input timer used to stop after 140 ms without a rendered frame, even when a player pressed Action. It can now spend a single fixed step on a pending command during a display stall. The browser test holds animation frames after a keyboard tie-up, requires the Prism Arm Drag to start while frames are held, then releases rendering and checks damage and completion of the cover. A blocked JavaScript thread still has to resume before any input can be serviced.

## Stance and head clearance · 0.8.2 · rules 9

The headbutt now measures the opposing head position through approach, impact and recoil. Tests step Guard + Grab from standing into recovery on four differently sized matchups. Use `FRWF_GEOMETRY_SWEEP=1 node --test --test-name-pattern="different heights" tests/rig-contact.test.js` to measure 64 strikes for all 506 distinct ordered pairs at 1.1 metres. This isolates the animation and contact solver using a fixed attack state. Input mapping and open-ended match behavior have separate tests.

## Reach across weight classes · 0.8.1 · rules 9

Added weighted hip transfer, support boot placement and a per-tick limit on correction during interrupted strikes. The rig suite exercises 64 quick and heavy moves at five ranges across Chelsea vs. Atlas, Atlas vs. Chelsea and Chad vs. Dale. For the 697 contacts in these poses, the 95th percentile distance between striking and target joints was 191 mm. The maximum was 257 mm on a headbutt. Distances include the offset from joint to surface. This test excludes the spear, which needs a torso collision measurement. Full roster results matched 0.8.0 across all 2,530 rows after excluding the version column.

## Contact and recovery · 0.8.0 · rules 9

Standard singles and online singles now share opening reserve, stamina costs for early covers and progressive hold damage. The old immediate wins are replayable with rules 8 in the test suite. Live combat reports the attacker, defender, move, outcome, axis and actual health loss. A rejected grab cannot become a hit. Guard damage is capped at one fifth of the corresponding clean strike. Four neutral follow-ups require contact. A missed top-rope splash penalizes the diver.

The release card covered 2,530 ordered bouts across five venues. The shortest, median and longest times were 30.43, 77.08 and 132.65 game seconds. There were 2,422 distinct five-event openings and 1,884 pinfalls, 593 knockouts and 53 submissions. These numbers describe seeded CPU matches. The separate player-input sweep covers idling, punching, kicking, rushing for a pin and pursuing a clutch.

Rig checks measure the joint gap on the first damage tick at two starting distances for 17 strikes. The camera tests include a crossover and a lone survivor. Continue checking visible mesh contact on unusual height pairings and low-frame-rate phones. A joint distance bound cannot establish perfect skin contact or device performance.

## Long matches and frame pacing · 0.7.1

Five-minute Iron Man runs 18,000 fixed steps in singles and private rooms. The 36-bout sample recorded 187 falls and five draws. A changeover uses 96 ticks of game time. Tests check the bell during that interval, clean input on restart, retained scouting, compact frame updates and the phone scoreboard.

Adaptive graphics responds to four consecutive long frames by reducing render resolution and switching from dynamic shadows to contact shadows. Quality returns gradually during sustained recovery. Missed paints have a short input sampling window, with a shared time cursor to avoid advancing the same tick twice. Keyboard Guard retains quick taps so a brake between frames reaches the ropes logic.

## Fight night · 0.7.0 · rules 8

Standard singles now allow 300 seconds on the game clock. Freshness, balance and stamina scale early damage and hard landings. CPU opponents vary rear releases and space out carries. Early pin attempts depend on the opponent's condition. There is no minimum match time. Replays can still select rules 1–7. The original seed 87 recording uses [rules 7](https://frwf2.ja1.io/exhibition.html?seed=87&rules=7).

Movement uses one analog stick with a dead zone, a separate sprint threshold and independent touch capture. Local phone matches wait for the first gameplay input. Cancelled contacts and focus loss release the stick. A contextual row puts get-up, counters, cover and escape within thumb reach. The pace selector only changes the local playback clock. Camera cuts stay on one side of the action, respect manual selection and reduced motion, and yield to a pin or a replay.

Rig tests cover a paired ankle catch at all four edges, the fall, planted-foot recovery, a high kick and complete matches under current and historic rules. The browser test rotates through four viewport sizes, checks control collisions and issues concurrent touch inputs. The 96-seed Hard rematch sample produced 95 different first-five-event sequences, 51 pinfalls and 45 knockouts over 1,869 to 5,810 ticks. The separate 216-match suite spans six formats. These are simulation and Chromium checks. Physical iOS Safari frame pacing and headset tracking still need device testing.

## Ringside · 0.6.3 · rules 7

Two low takedowns share the grip and counter windows with the existing throws. The arm drag follows the selected side. The trip keeps the support boot on the deck while the other leg sweeps. A collar tie, outside hand, shoulder brace, posted palm and knee hook follow the other rig. Interrupted limbs use the last world position before re-solving the two-bone reach. Camera direction adjusts when wrestlers line up. Close-ups use the existing mesh with the baked pupil tint removed from the clone, a moving iris, asymmetric wear, light response and jaw motion. The portrait isolates one fighter for inspection.

The CPU samples lane, pace and tie-up preferences separately from its success rolls. It can use called strikes, whips, trips, arm drags, a corner approach, a taunt or a cover. Health, stamina and the observed pattern of guard and grip affect those choices. Rules 1–6 remain selectable by saved tapes. Compact frames append the direction of the drag. A tolerance on the cover path score keeps a symmetric approach from selecting different shoulders across runtimes.

### Repeatable checks

- Run `npm test`. The 96 hard matches between Bill and UFO Mark use seeds 1–96. A distinct opening means a different ordered list of the first five eligible event labels. The test requires multiple finish types and both winners. Inspect the rendered contact separately.
- [Seed 87](https://frwf2.ja1.io/exhibition.html?seed=87) includes an arm drag, a rear switch, four covers, a rope return and grip reversals. The rig test checks every tick of this match and seed 17. The old rules 6 near-fall and transport test stays in the suite.
- The spectator recorder stores a checkpoint every two seconds. Seeking restores the nearest checkpoint, resimulates to the cursor and warms the previous 22 ticks of pose history. Live camera smoothing and soft shadows can differ when scrubbing. Highlights only include elapsed play. The recorder test compares authoritative states after seeks on both sides of a rope return.
- The browser suite tests the new grip from keyboard input and the playback, sound and camera controls. Local Worker tests run two- and four-seat rooms. Check frame pacing on phones and controllers, measure contact over more roster pairings, review hair and cloth clipping, and validate tabletop tracking on physical hardware before increasing fidelity presets.
## Ringside · 0.6.2 · rules 6

At the edge of a hook’s reach, the attacker leans over the planted leg and shifts up to 5 cm toward a circling opponent. The change uses the current relative positions. Arm length, match scoring, the room protocol and the input tape format stay the same.

The new test in `tests/rig-contact.test.js` runs 529 ordered pairs at 0.86, 1.10, 1.25, 1.40 and 1.55 m. Each defender stands still, comes forward, backs away and circles in both directions. Two hooks and both guard states make 52,900 attempts. Of these, 19,270 landed cleanly and 21,444 were blocked. The other 12,186 attempts missed. The maximum wrist-to-head distance was 208 mm, the maximum wrist-to-guard distance was 123 mm and the minimum separation between head joints was 251 mm. These are skeleton measurements on the first tick of scored contact. The test also plays three Chelsea mirror-match sequences from the start of the wind-up to catch differences between seeking and continuous playback.

After a corner splash the feed shows recovery. Once the wrestler can act, the coach uses the same distance and position checks as the pin command. The cover cue takes priority over the nearby ropes. The four-corner test checks both sides of the recovery window and the browser test finishes with one Action press.

Run `npm test` for these checks and the seeded fight card. The live game check uses the Performance graphics setting in software-rendered Chromium, with motion enabled. It requires a replay, rear control and a completed drill with a screenshot of each stage. Confirm `/api/release` reports the package version, rules 6 and the deployed Worker ID.

## Ringside · 0.6.1 · rules 6

Wrestlers with an aggressive forward stance now limit their lean at close range. They still lower their stance against smaller opponents. The remaining separation lets a shorter opponent step in and reach the target without crowding the defender’s head. This change runs in the shared pose code for games, replays and exhibitions. It makes no change to authority, room messages or saved matches.

### Repeatable contact check

Run `node --test tests/rig-contact.test.js tests/strike-timing.test.js` with the shipped GLBs. The full pairing test starts the 23-by-23 cast at 1.1 m and varies the ring angle. Two hook directions and both guard states produce 2,116 exchanges. The test reconstructs tick 12 directly from local state, a compact room packet and the highlight buffer using the arena’s pose function. Wrist distance and head spacing agree within 1 mm. The minimum head-joint separation increased from 168 mm on 0.6.0 to 300 mm in the updated test.

The continuous walk and strike checks separately compare the original 0.5.0 poses with current behavior. Wrist distances include the hand and the target’s surface. They measure joints, so a small residual distance is intentional.

| Measurement | P95 at 0.5.0 | P95 at 0.6.1 |
| --- | ---: | ---: |
| Wrist to head joint over 92 clean hooks | 512 mm | 184 mm |
| Wrist to facing guard wrist over 92 blocks | 507 mm | 95 mm |
| Support ankle height error across 60, 30 and 20 Hz samples | 94 mm | <1 mm |

The local Strike timing drill measures command-to-contact time in ticks. A browser test releases both keys in a single task, deliberately misses, lands three hooks and checks the rematch. Browser queue time is reported separately. The next manual checks are moving targets near the reach limit, skin and boot intersections, physical input devices and network latency. Use the current package version and rules 6 in the release checks below.

## Ringside · 0.6.0 · rules 6

Gameplay uses a shared 60 Hz engine with explicit rules 1–5 preserved for older input tapes. The new rules charge time for a pin approach, keep the count clock separate, resolve late strikes against extension and simulate rope returns and crossings. Rendering samples the fighters at fractional ticks. No render-side IK updates the authority.

The roster shares a bind-pose correction, muscle contours, fitted knee protection and footwear. The grip uses the partner’s moving joints. A leg hook, posted palm and shoulder lift replace the instant cover. Replay framing uses rig landmarks. A facial shader uses the original face maps and the fighter palette. Wear follows confirmed head contact. The blood setting suppresses the marks. The visual deck model has four decaying modes at fixed boundaries. The game keeps its existing arena dimensions for compatibility. Frequencies, timing, contact radii and match rules are tuning choices.

### Evidence and limits

- The fight card runs standard, Iron Man, Brawl, Tag, Royale and best of three in five venues. The metrics count unconnected completed striking windows, blocks, fake-outs, reversals, covers and escapes. The longest gap measures time between major events including counts. A draw at the clock is a finish.
- The full rig test compares two instances of seed 17, one with both models posed each tick, one without rendering. It checks compact snapshots, link lengths, hip and head travel and hand-to-knee distance through the count. The backstage test checks replay projection and head clearance. These are landmark measurements. They can miss skin intersections and do not guarantee frame rate on a particular machine.
- AR is a 2027 spectator prototype. A secure context, immersive AR, local space and hit testing are required. A horizontal surface transforms the ring to 0.8 m wide. Exit restores broadcast scale. Physical lighting, occlusion, drift, mobile thermal load and shared real-world anchors need device checks before competitive AR.

### References

[WWE on the deck, steel frame and boards](https://www.wwe.com/classics/deconstructing-the-wwe-ring) informed the restrained landing response. [Punch phase study](https://pubmed.ncbi.nlm.nih.gov/30789570/) informed separated anticipation, contact and recovery. [Skinning and joint deformation](https://doi.org/10.1145/2897824.2925959) informed the mesh inspection. The implementation uses the original rig and linear skinning. [WebXR capability detection](https://developer.mozilla.org/en-US/docs/Web/API/XRSystem/isSessionSupported) and [hit testing](https://developer.mozilla.org/en-US/docs/Web/API/XRSession/requestHitTestSource) describe the browser interfaces.

## Fight Night · 0.5.0 · rules 5

The playable loop is **watch → drill → book a rival → challenge a friend**. The match desk runs a German suplex from recorded input using the selected duo. In the Training Hall, three walk-in mats take the player from a switch behind to applying and escaping a submission. Take that experience into a six-point rivalry season, a timed Iron Man match, a private four-player tag match or a ranked singles booking.

| Area | Implemented in 0.5 | Evidence and remaining qualification |
| --- | --- | --- |
| Grip and defense | A 19-tick pivot creates rear control. Its final eight ticks remember a release, which a reversal cancels. Three releases, directional escapes and an escalating reversal cost make control contestable. A third counter separates the pair. Fresh wrestlers absorb ordinary contact better. An idle perch times out after 210 ticks. | Run the 23-rig demonstration, two-counter exchange and the formerly stalled seed 136. Review visible gaps at contact across height extremes and on the widest custom builds. |
| Submission | The Riverbend clutch uses six 42-tick beats. Ticks 20–35 accept one Action and one Grab per side’s role. An attack adds 17, a miss costs 5 and a defense removes 23. At 100 the defender taps. Zero pressure, six survived beats or exhausted attacking stamina release the hold. | Reproduce simultaneous responses and verify the hold in compact room frames. Measure human reaction success at the default cadence before tuning the window. |
| Roster and broadcast | Individual entrance and celebration cues, signature pacing, the two-person suplex bridge and a count-tracking referee. Context meters, captions and a replay angle that avoids the near ropes. | Record entrance, exchange, missed move, exhaustion and finish for each wrestler. Review blind identification and contact accuracy with players. Full performance capture and photoreal character production remain open. |
| Progression | Hard bookings pay an extra point. A title bout selects the hottest rival. Each rival retains 65% of the measured guard, grip and strike tendencies, rounded to hundredths. Two-minute Iron Man resolves on falls. The ladder and offline season are separate. | Test saves, repeated result handling, title defenses and draws. Sample 216 CPU bouts across six formats. Compare rematch choices and difficulty using human sessions before balancing for competition. |
| World and creation | A Training Hall joins five venues and the Cup marquee. Completed mats change color. Search the shared roster by build or name. New designs have publisher-controlled withdrawal and restoration. Reports hide locally and enter a review queue. | Verify the route back to the grounds, first-publisher rights and public search after withdrawal. Build a staffed moderation console and account recovery before a broad creator launch. Connected interiors beyond this concourse remain future work. |
| Live competition | Private two- and four-seat rooms use per-seat tickets, a paused reconnect window and unanimous rematches. Ranked singles uses a separate queue and transactionally recorded Elo results. | Run mixed-client room tests, reconnect slot 2, resolve team forfeits, reject client results and repeated awards, and replay a 60-second sprint after a vote. Validate identity, latency, real network loss and collusion resistance before awarding prizes. |
| Delivery | The Worker, assets, AI binding, four SQLite-backed Durable Object classes and custom hostname share a release. The public version endpoint and a main workflow check delivery. | Check the exact GitHub acceptance run, Cloudflare deployment and live verification for each release. Keep physical device qualification and multi-region load tests separate. |

### Results from the 0.5 acceptance card

[The isolated acceptance job](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/48912399066/job/150430827392) passed all 68 rules and regression tests, all 216 seeded bouts and the Worker room suite. It verified the 6,936-entry original tree inventory, the 132 runtime originals and 24 selected kit assets.

| Format | Bouts | Mean simulated duration | Mean bytes per sample per seat | Draws |
| --- | ---: | ---: | ---: | ---: |
| One fall | 36 | 26 s | 1,120 | 0 |
| Iron Man | 36 | 120 s | 1,139 | 11 |
| Brawl | 36 | 60 s | 1,172 | 0 |
| Tornado Tag | 36 | 24 s | 2,053 | 0 |
| Battle royal | 36 | 40 s | 2,103 | 0 |
| Best of three | 36 | 63 s | 1,142 | 0 |

The CPU initiated 28 clutches with four submissions. Iron Man produced 149 falls. The next balance session should measure how many chances a player gets to regain control in fast tag matches, how often a first-time player recognizes the clutch cue, and whether tied Iron Man matches lead to voluntary rematches. Record decisions before adjusting CPU or damage values.

### Verification and rollout

1. Run the checks in [README.md](README.md). The seeded card varies roster, venue and difficulty. Inspect timing and packet sizes alongside stalled matches. Each packet estimate covers a serialized, uncompressed message to one recipient. It excludes transport overhead. CPU scores are diagnostic.
2. Play the three mat lessons with a keyboard, a phone, and a physical controller. Automated browser coverage uses simulated touch and the browser gamepad API. Verify performance, captions, motion settings and disabled blood. Revisit training after a loss.
3. Deploy through the connected main build. Keep migrations v1–v3 in order. Migration v4 adds FederationLadder. The existing registry creates additional tables without replacing public designs. Never reset live storage to test a release.
4. Confirm the public release reports version 0.5.0 and rules 5. Compare the live Worker ID to deployment history. Load the compiled game and read the ladder and roster. The live workflow checks a private four-seat invitation, a lost connection, coaching and a playable Chromium drill. Review its captured screens. Check rollout logs before admitting a larger audience.
5. If release checks fail, identify the affected binding, bundle or route. For a gameplay regression, redeploy the last good game code with the current binding and migration history retained. Keep the ladder class exported across a rollback. Verify room creation, public designs and the release endpoint again. Prior rules remain selectable for recordings from versions 1 through 4.

## End-to-end upgrade plan

The first session should take a player from choosing a wrestler to calling a move, understanding the opponent’s answer and choosing another booking. A long session should connect a backstage scrap, a title defense and a private rivalry without losing the identity of the wrestler. The original Front Royal portraits, names, posters, signature calls and locations give the federation its identity.

| Delivery order | Player experience and implementation | How the release earns its place |
| --- | --- | --- |
| 1 · First bell | Start a match from the desk or deep-link a lesson. Show contextual input for the current grip, carry, landing and defensive window. Carry the selected wrestler and gear into the booking. | Complete a lesson by keyboard, controller and touch. Measure time to a first intentional throw with first-time players. Automated controls include a remapped key, touch emulation and simulated gamepad buttons. |
| 2 · Competitive exchange | Model initiative, timing, poise, stamina, recovery, limb-specific recoil and move ownership in the shared simulation. Follow the current strike-to-grapple route with front/rear control, counter chains, directional escapes and a second reversal with a cost. | Prove that clean, blocked, whiffed and countered branches diverge. Replay the same inputs against the same rules version. Inspect both participants at contact across size extremes. |
| 3 · Ringside Wreckage, 0.4 | Carry, steer and release onto breakable set pieces. Add swingable and throwable gear, three distinct perch attacks, local surface wear, lamp failures and venue mastery. Attach contact, sounds and the replay to registered game events. | Finish the table drill using normal inputs. Compare both network views after the collision. Cover dives that miss, out-of-ring landings and mixed-version recordings. |
| 4 · Federation grounds, 0.4 | Give five venues different arrival silhouettes and an opponent, format and house challenge. Let players track an entrance on the map. Make collecting all five house spots open a repeatable, two-out-of-three Federation Cup main event. Persist the result per wrestler. | Walk to a tracked gate, enter its booking, return to the same district, qualify for the Cup, resolve the championship and reload the tour record. |
| 5 · Athlete and broadcast production | Expand the existing 23 movement profiles with individually directed entrances, celebrations, referee counts and transitions out of failed moves. Prioritize signature keyframes, facial likeness, sweat, planted feet, occlusion and continuous contact. Produce front, side and replay takes for each size pairing. | Hide the HUD in a blinded wrestler-identification session. Measure foot slide and hand-to-target error. Have players identify an intended hit, block, recoil and escape from the film. |
| 6 · Career, opponents and rules | Extend the title circuit and branching gauntlet with rival histories and booking consequences. Grow existing in-bout scouting into named tactical personalities. Add tag exchanges and match stipulations only when both sides have an answer and usable training. | Play complete seasons, resume after reload, and reproduce each result from inputs. Compare matchup distributions, unanswerable loops and rematch choices across difficulty levels. |
| 7 · World and audience | Expand from five staffed venue entrances into explorable connected interiors. Add visible audience sections, crowd reactions tied to exchanges and backstage encounters with a payoff in the ring. Stream scenery by district and reuse verified original art. | Follow a complete booking on a phone and laptop. Verify venue identity with HUD hidden, audible material differences, distraction controls, streaming latency and bounded memory across repeated visits. |
| 8 · Multiplayer and creation | Extend the existing two-seat authoritative rooms and shared wrestler catalog with reconnect, consensual rematches, searchable creations, moderation and four-human tag. Add ranked results only after reconnect and duplicate-result handling work. | Run WAN pairs under delay and packet loss. Recover one disconnected seat and resolve simultaneous counters, save conflicts and duplicate submissions. Exercise publish, discover, play, unpublish and restore. |
| 9 · Edge delivery and operations | Deploy the Worker, four Durable Object classes, static assets, AI corner coach and custom hostname from the same main commit. Keep match authority independent of AI and media delivery. Benchmark room lag, bytes per spectator, cold loads and cost per active match before adding services. | Check both CI and Cloudflare commit identities. Join a live room, exercise a booking and fetch the film. Rehearse rollback with a previous compatible Worker and retained assets before changing persistence schemas. |
| 10 · Launch qualification | Finish remapping, caption and reduced-motion passes, tune crowd/impact mix, collect player feedback and publish device-specific quality settings. Treat fun, responsiveness and likeness as human acceptance criteria. | Record median and p95 frame time on named hardware, input-to-contact distributions, completion and voluntary rematch rates. Proposed targets are 60 fps on the reference desktop and 30 fps on the reference phone. Pick the devices and interview players before claiming launch quality. |

Rows 3 and 4 established the Wreckage and Federation Cup baseline. The 0.5 table above tracks improvements across the other eight areas. The next production priorities are measured input and animation quality, wider network qualification, account recovery and moderation, and connected venue interiors. The sections below preserve earlier design decisions and release records in their original context.

## Historical design and release notes through 0.4.1

## What the game should feel like

Watch two wrestlers from across the ring with the HUD hidden. Their guard, footwork and recovery should identify them before the camera shows a face. In a playable exchange, a fresh opponent should usually absorb a kick standing. Sustained pressure, a well-timed signature or a completed throw earns a fall. A player should be able to choose a particular move, see the opponent's chance to answer it, and understand who won the exchange. One complete, repeatable title run matters more than a catalog count.

## Contact and character acceptance for 0.3

1. Stage a clean hook and a blocked exchange with the same two wrestlers and the regular controls. Sample the striking hand and receiver at the contact tick. A guard should receive the blow at the arms. A clean hook should meet the face before the head and shoulders turn.
2. Use the roster's mass and balance figures for displacement, first step and recovery. Separate head, torso and leg responses into contact, weight transfer and a return to the fighter's own guard. Check old replay rules independently.
3. Preserve each source atlas and facial silhouette. Shape muscle along the rig, taper at joints, limit sweat to exposed skin and build optional facial wear from confirmed head contact. Keep the existing character mesh count.
4. Review real-time footage from the match camera and the ringside replay. Exercise the complete corner branch, a legacy and a current room client, production builds and the deployed custom domain. Blinded roster recognition, player enjoyment and hardware frame-time measurements remain playtest work.

## 0.3 feature expansion

Ship a four-opponent Midnight Gauntlet with a saved corner between bouts. The first win opens a choice of a backstage Brawl or a Turkey Dome sprint. The corner offers health or hype before the next entrance. Finish against a fresh headliner and track the best cleared card for each wrestler locally. In ring-equipped battle royals, an elimination whip should produce a visible rope crossing, a timed apron save and a definitive landing when the defender misses. Keep the rest of the field active throughout.

The same release adds a local Tornado Tag card. Select both partners, keep all four wrestlers active, allow a nearby partner to break a cover, and build a three-wrestler tandem powerbomb against a secured opponent. The first fall belongs to the team. The victory screen, record, coach and replay must preserve teammate identity.

## 0.4 · Ringside Wreckage

1. Put the supplied folding chair, galvanized bin, timber pallet and barricade into the five arenas at playable scale. Retain the original table. Respect each prop's material, pickup weight, durability and landing footprint. A throw onto an empty part of the floor should leave a local impact mark.
2. Let the player pick up a downed wrestler or lift from a grip, steer the carry, and release on a chosen spot. A defender gets a timed escape. Heavy receivers cost more stamina and slow the carrier. Build lift, support, walking, release and crumple as connected poses. The carrier and receiver must agree online and in replay.
3. Give each perched wrestler an elbow, missile kick and crossbody. Build different takeoffs and landings, allow the defender to evade, and allow a dive to a downed opponent or from a corner to ringside. Link confirmed punch/kick chains to a close-range grappling finish chosen from the wrestler's own move set.
4. Ship an environmental practice booking with a clear objective. Validate occupied and empty landings, unique prop ownership, broken props staying broken, old replay rules, two-client synchronization and actual in-game footage.

## Release sequence

| Milestone | Playable deliverable | Acceptance |
| --- | --- | --- |
| 0 · Live baseline, 38fc670 | Isolated Worker, 23 roster IDs, 5 venues, deterministic singles, royale, training and invitation rooms | Original runtime art is byte-verified. Two production browsers joined and resolved a forfeit. |
| 1 · Wrestler identity and match depth (shipped foundation) | Authored movement for every roster ID, progressive balance, confirmed strike chains, directional holds, distinct paired throws, impact replay, reactive venues, adaptive CPU, title circuit, match formats and shared wrestlers | Validate all standing strike mappings, both comeback outcomes, a playable shared definition and two real room clients. Follow the commit-linked production deployment in Cloudflare. |
| 2 · Competitive grappling | Chain holds with position and initiative, differentiated escapes, sustained front/rear control, branch choices after the first rope return, turnbuckle exchanges and landing-surface awareness | Two human-controlled seats can trade control, escape and counter. Input playback reproduces outcomes. Test center, ropes, corner and ringside in both orientations. |
| 3 · Animation and likeness | Bespoke key poses for top signatures, locomotion starts/stops, foot replant on pivots, collision-aware camera, cloth, hair and face audits for each wrestler | Film idle, circling forward/backward, a stopped strike, a throw and a recovery from front and side. Measure planted-foot drift, hand separation, penetration and frame time. Include the smaller phone viewport. |
| 4 · Federation and arena life | Showground encounter hosts, mastery objectives, venue-specific crowd sections and chants, props with accumulated damage and physical debris, champion entrances and match storytelling | Finish the circuit from the showground and resume the same visit. A prop breaks only from a validated contact. Someone joining mid-reaction sees consistent match state. |
| 5 · Multiplayer and creator ecosystem | Rejoin grace period, matchmaking, ranked rules, rematch agreement, creator catalog search, reporting and moderation, versioned identity and reversible publication | Test latency, jitter, disconnects and simultaneous inputs on two WANs. Keep custom attribute budgets equal. Competitive records come from the server. Exercise publication, discovery, moderation and restoration under load. |
| 6 · Launch qualification | Controller and touch parity, graphics presets, warm/cold loading, accessibility, public playtesting and release operations | Publish device-specific frame-time percentiles, bytes transferred, room-message bandwidth, authoritative tick lag and cost per player-hour. Compare captions, effects controls and reduced motion. Tag the release and exercise rollback against the prior version. |

## Decisions from FRWF-1

Source reference is `mbarbine/platphorm-frwf@7b11c65`. Keep stable IDs, provenance and the original art. Carry game rules over individually so their effects can be observed from a real match.

| Original system | Decision for the rebuild |
| --- | --- |
| Fighter styles, stat distributions, kick chains and finishers | Retain authored fighter data. Give each roster entry an explicit silhouette, cadence and recovery. Young variants and the Beer Bandits need individual motion. |
| `systems/hitCombos.ts` | Restore all fourteen named recipes. Only confirmed contacts extend a chain. Expire by time and target. Let players discover the inputs in the move list. |
| Legacy movement and rig experiments | Use the current skinned meshes, planted-foot and paired-hand solvers. Preserve the legacy rejected changes as evidence. Measure real rendered movement before selecting a new solver. |
| Match circuit and mastery board | Introduce a saved five-venue championship path with fair retries. Host encounters, distinct-win reputation, objective medals and exploration continuity belong to the federation milestone. |
| Falls, timed kicks, pin and venue boundaries | Keep authoritative outcomes and context inputs. Replace fixed knockdown thresholds with position, fatigue and recoverable balance. Add an actual multi-fall scoreboard. |
| Audience, visual assets and legacy effects | Reuse authored spectators, venue models, posters and surfaces. Give the crowd an event clock and the arenas a distinct light palette. Impact highlights are captured from the actual match. |
| Ring objects and environmental play | Keep top rope, ringside and landing-triggered table breaks. Rebuild pickups, throws, destructible fragments and referee interactions with replicated ownership in milestone 4. |
| Legacy online implementation | Keep one simulation authority per room. Version the wire protocol, retain older clients, and avoid sending hidden bot state or replay history every frame. |

## Current release work packages

1. **Movement.** Author stance width, lead side, upper-body guard, individual gesture, gait, cadence, stride and recovery. Blend action transitions. Support feet retain their world-space targets. Compare a heavy, a counter striker and a roughneck in the same camera shot. Check programs for all 23 entries and inspect representative clips. Human recognition across the full roster requires a blind player test.
2. **Combat.** Give each wrestler a directional throw board. A power move's choreography and commitment determine its timing. Add a late reversal window to long lifts. Restore confirmed combo finishers and clean-hit links. Let a full-strength defender stay upright after a single ordinary kick. Spend and restore balance, ease displacement across ticks and expose the result in the HUD.
3. **Match play.** Make exhibition, battle royale, drills, the five-stop title circuit, best-of-three and a time sprint accessible from the desk. Test match end, first fall, second fall, time decision, replay and rematch. Persist circuit progress per wrestler and keep it local.
4. **Replay and atmosphere.** Preserve full input replay. Keep a bounded buffer of visual state, pick an actual hit, reconstruct the approach and landing, and offer a slow-motion ringside camera. It must never pause someone else's live round. Add crowd response, colored lighting, surface shading and optional stylized blood.
5. **Opponents.** Keep CPU decisions deterministic at fixed ticks. Use actual match observations, stamina, balance, range, tendency and wrestler stats to choose a response. Evaluate repeated guarding, repeated strikes, approach, reversal, exhaustion and adaptation against multiple opponents. Longer-term learning across sessions needs separately evaluated persistent policies.
6. **Creation and sharing.** Select a source rig, motion identity, build, ring name and two attire colors. Publish a bounded design into a durable shared catalog. Anyone with the link can pick it. Load it in another browser, use it in a match and save the design inside the replay. Multiplayer must validate the same bounded design.
7. **Edge and release.** Keep 60 simulation steps per second, interpolate across lower-rate network frames and send changed controls. Exercise legacy and compact clients against real workerd. Check expired and abandoned rooms. Push the exact tested tree, wait for GitHub and Workers Builds, verify the production desk and a two-client session.

## Strike direction and feedback

Make straight shots, both hooks, uppercuts, low shots, stomping and arcing kicks selectable on purpose. Preserve each fighter's neutral chains. Show every direction and guard modifier in the move list. Give hooks a lateral arc, body shots a low shoulder, knees a bent striking leg and spinning kicks a clear return to stance. Verify that the move displayed is the one the simulation selects and that a block or whiff cannot start a confirmed combo. Inspect a real input-driven exchange before deployment.

## Brawl and showground release scope

Keep one-on-one wrestling available directly from the desk. Add a last-wrestler-standing Brawl with disabled covers, a visible ten-count and a limited timing-based comeback. Support it as an invitation-room ruleset. Give each showground entrance a venue-specific rival and rules, save victories and return the player to that venue after a fight. Verify a missed count, a successful comeback, the one-on-one rules, and returning to the same entrance. Select supplied photographs and scenery only where they change a recognizable place, readable material or audience behavior.

## Delivery order after this release

Extend the released grip-switch, Irish whip and return strike into **one uninterrupted exchange** featuring hand fighting, a counter, a rope return, a finish and a pin. Build the state transitions and replay tests first. Author the paired motion against those transitions. Add the inputs and prompts. Record the exchange through a normal match and two live clients. Expand to other moves only after the chain reads clearly from the regular camera. Keep the published ring available during development.

Then schedule a roster silhouette test and two-player playtest. Record where players misidentify wrestlers, lose track of input, see sliding/overlap, find a dominant tactic or stop wanting a rematch. Use those observations to decide which choreography and online changes ship next. The quality target is a player judgment and needs evidence beyond automated tests.

## 0.2 release checkpoint · December 11, 2026

The executable strike matrix covers all 23 fighters, two buttons, five stick positions and two guard states. The neutral choices retain the source fighter's sequence. Twenty-nine rules, animation and replay tests cover range, balance, the reversal-to-rope-return sequence, finish rules and custom attributes. Six Chromium scenarios exercise the real desk, full and impact replays, title booking, Brawl and publication in one session followed by play in another. The independent workerd integration uses an older full-state and a compact-protocol socket in the same room.

The equipment and materials selection is recorded in `public/kit/sources.json`. Five venue plates and one outdoor sky came from the world archive. Two animated spectator rigs, ring steps, a yard canopy and four playing-surface or pad textures came from the later deliveries. The two static props are batched by material. Source hashes and shipped-file hashes are recorded for all fourteen assets. The art checks also verify 132 original runtime files and 6,936 entries in the pinned source tree.

[Watch the development capture](https://plathorm-frwf-2.phear.workers.dev/highlights/rope-return.mp4). Its two scripted seats play the same input game as a person. Across 197 consecutive 30 fps frames, Chad lands right and left hooks and a confirmed One-Two Boot, Dale takes the grip and Irish-whips Chad, and Chad answers off the ropes. This is an offline render. Blind recognition, sustained device frame-time measurements, longer human bouts and competitive WAN testing remain open.

The production target is [the Ringfall II Worker](https://plathorm-frwf-2.phear.workers.dev). Each commit on main starts the Game acceptance workflow and a Workers Build. The deployment history records the active version and traffic percentage for the exact Git commit. The next production slice should finish the corner, escape and pin branches and capture them with two independent players before adding more move names.

## Production hostname and corner coaching

The next deployment puts the same Worker and both existing Durable Objects behind frwf2.ja1.io and keeps the workers.dev entry available. A push to main must deploy without a dashboard upload. Fingerprinted code and delivery images get long-lived cache headers. HTML revalidates and personal room data stays uncached. Generate venue-image variants from the supplied originals, check the chosen width and encoding in Chrome, and retain the WebP fallback.

The corner coach will turn a bout's observed result into a practice goal. Select from bounded game situations and send only the approved game mechanics to Workers AI. Cache one generated note per lesson across the federation so a rematch never requires another inference. Expose the paired drill from the same screen. Verify actual generated advice at the custom hostname and the authored fallback in local testing.

The edge release includes three new playable drills. A successful three-hit One-Two Boot completes combo practice. A registered rope contact completes the whip drill. Three distinct well-timed presses complete the standing-count comeback drill. The result screen picks a lesson using the player's match statistics; the AI receives only fixed, game-specific lesson text. The shared coach coalesces requests and persists generated lessons for seven days.

The five mobile AVIF venue plates weigh 26,036–35,699 bytes each, compared with 146,660–241,112 bytes for their previous full-size WebP versions. Desktop AVIF and mobile WebP variants are also in the build. The published image filenames contain checksums. The Cloudflare production configuration preserves the workers.dev entry, routes the game hostname, and binds the three Durable Objects and Workers AI. Local tests use an isolated environment with the authored playbook.

## Corner exchange and live match reaction

The first follow-up after the hostname release is a corner-to-cover exchange. From a secured grip, Guard + Run + Grab targets a turnbuckle. Corner contact must appear in the event stream, the defender can answer a committed rush with a timed dodge, and a missed rush costs initiative. A clean impact creates a cover opportunity. Both seats use normal controls, and old recordings retain their original rope path. Add a camp drill, a move-list entry, a short corner camera treatment and crowd feedback for the actual reversal or landing. Exercise the hit, dodge, recovery and cover in simulation and through the browser.

### Corner release evidence

Version 3 adds a corner call on keyboard R, controller LT and a dedicated touch button. The prior guarded run-and-grab rope exchange stays available in version 2 recordings. A landed rush leads to a cover and a late dodge sends the attacker into the pads. Both players get a camp drill. Crowd interest decays over time and responds more strongly to reversals, contested exchanges, covers and signatures. The ringside camera moves toward a committed rush and respects reduced-motion preferences.

A live coaching test exposed an incorrect generated One-Two Boot instruction. The revised design asks Workers AI to choose among approved cues. Every displayed button sequence comes from the game definition. Unexpected model output falls back to the exact authored lesson. The test suite includes that failure case.

The next evaluation needs two human players. Record ten bouts per pair, time to first intentional grapple, corner attack and escape rates, repeated dominant entries, why players decline a rematch, and frame times from two named physical devices. Use the film and replay to identify hand/foot misses and pose issues before expanding the moveset again.

The network acceptance test now sends the host's grapple, corner whip and rush through a live Worker room; the second WebSocket sends its dodge. The server records the missed splash and both wire formats receive the result. A landing-clearance regression checks each turnbuckle and the orientation of the defender before the cover. The two-branch clip is a development capture of normal match inputs at 800 × 450 and 30 fps. Offline capture does not establish a hardware frame rate.

## 0.3 release candidate · Main Event

Tornado Tag, Midnight Gauntlet and over-the-top battle royal eliminations are playable through the match desk. Tornado Tag runs locally against CPU teammates and opponents. Online invitations retain their two-seat rules. Four-wrestler networking remains a separate milestone. The gauntlet persists the chosen wrestler's stage, route, current health, hype, facial wear, best finish and crowns in this browser.

The contact study records a right hook, the opponent blocking the next hook, a body shot and a kick. Its replay uses the same simulation frames and original skinned models. The impact tick places the striking hand joint about 0.19 m from the defender’s head joint, with about 0.45 m between the two head joints on this particular exchange. The surface of the knuckles extends past the hand joint. This is a measurement of one pairing. Full-roster, both-hand and gamepad playtests remain open.

The tag tape records the tie-up at tick 35, the tandem lift at 36, the landing at 85, the cover at 87 and the other team's pin save at 133. The turnbuckle tape records both the scoring and defensive branches. Revisit capture-based contact and foot placement as new moves enter the selectable move list.

The final balance pass gives a hurt CPU a chance to survive a cover, taking health, technique, hype and match difficulty into account. Kick-out inputs score once per count window. A successful escape after two earns a crowd reaction.

Next production work is character-specific performance capture and crowd audio, tag-team matchups with human players, more showground encounters and held-out athlete-recognition tests. Evaluate frame time on real phones and laptops before making a hardware performance claim.

## Wreckage release and next playtest

The ringside set uses the supplied folding chair, bin, barricade and pallet. Together their optimized meshes and embedded textures total 459,116 bytes. Each floor venue has eight environmental props plus the table. The two rings add collapsible steps. The five venues have different house spots, and the game collects them per showground wrestler. An in-arena screen follows actual match events. A knocked-over lamp changes the existing lighting rig, and a hard landing briefly changes the receiver's posture, guard and first steps back.

The browser drill and mixed-protocol room test exercise the same route from tie-up to a carried opponent landing through the backstage table. Flat ground preserves structured impact marks. The fixed venue buildings, bleachers and arena foundations remain structural scenery. The next playtest should examine carrying around corners, contested pickups, readability of the three dive silhouettes and whether players can find each house spot without help.


### Federation Cup and production acceptance

The five house spots feed one repeatable title booking. The Cup marquee checks the selected wrestler’s record, names the next opponent, and books a hard two-out-of-three-falls match at FRWF Arena. Winning advances the local cup record and rotates the champion. A loss leaves qualification intact. The showground map and ground arrow track a selected gate on keyboard, controller and touch. The staff turn toward the approaching wrestler. Fans in the arena turn toward an exchange, with the nearest spectators reacting first.

Six newly adapted showground models preserve the supplied oak, case, roof panel, straw bales, timber fence and string lights. Two instanced foliage and trunk batches frame the concourse against a layered ridgeline. A dedicated exploration camera keeps gates and signage in frame. The kit manifest tracks source and shipping digests. The public release record reports the running Worker version for comparison with the Cloudflare deployment history. Four-person online tag and beta ranked play followed in 0.5. Fully destructible buildings, connected interiors, per-athlete performance capture and physical-device qualification remain open.


The v0.4 qualification run completed 60 seeded matches across singles, Brawl, battle royal, Tornado Tag and the Federation Cup. Across the 12 title bouts the challenger won seven, with six pinfall decisions, five knockouts and one time decision. Those runs check reachability and stable outcomes. They do not measure enjoyment or establish competitive balance. All ten new set and scenery models reproduced their shipping SHA-256 digests from the supplied archive.


### 0.4.1 · Private-room departure

Live verification of 0.4 confirmed an immediate forfeit through Leave match. Browser navigation could keep the old room ticking while the document was being discarded. The follow-up explicitly closes the seat on page departure, preserves ordinary tab switches, and exercises navigation away using two browser sessions.

</details>

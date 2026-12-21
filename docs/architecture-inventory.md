# Ringfall II — Architecture inventory

**Current architecture diagrams:** [Logical runtime architecture](ARCHITECTURE.md) · [Cloudflare infrastructure](CLOUDFLARE-ARCHITECTURE.md). The detailed inventory below remains historical at its stated base; the new docs distinguish current configuration from proposed post-freeze architecture.

**Phase 0 · pinned source `d32d84ce` (PR #26 merge) · December 18, 2026**

This inventory describes the runtime as it stands at the pinned source: every
module's responsibility and the dependencies that matter for changing it. It is
an inventory, not a qualification record; behavior claims belong to the
[validation evidence](evidence/0.5.1-validation.md) and to the Phase 0 baseline
record. The Unleashed vertical-slice changes that arrived with PR #26 are
documented by their own [implementation notes](UNLEASHED-IMPLEMENTATION.md) and
are listed here only where they sit in the module map. Later merges are
separate sources and are not described.

## Shape of the system

One npm package, `frwf-ringfall-ii` (0.5.1), type `module`, Node ≥ 22.13. The
only runtime dependency is `three` 0.187.0. A Vite build produces two entries —
the game (`index.html`) and the continuous show (`exhibition.html`) — which a
single Cloudflare Worker serves as static assets behind an API/room layer.

| Layer | Where | Owns |
| --- | --- | --- |
| Fixed-step match authority | `src/simulation.js` and its combat modules | Commands, legal actions, motion and collision, damage, ownership, count, result. No client transform decides a hit or a winner. |
| Shared geometry | `src/anatomy.js`, `src/contact.js`, pose and fit modules | Body dimensions, proxy shapes, support and grip markers, joint limits, trajectories. |
| Client motion and presentation | `src/actors.js`, `src/arena.js`, pose/response/render modules | Retargeted pose, IK, bounded secondary response, deformation, hair, debris, camera, crowd, audio. Cannot create damage or move an authoritative target. |
| Historical authorities | `src/legacy/rules30`–`rules38`, `src/preserved.js` | Exact published simulation, codec, control and Arena graphs for rules 30–38; rules 1–37 replay is pinned by golden hashes. |
| Edge services | `edge/` | Worker entry, five Durable Object classes, admission budgets, show scheduling, coaching, health. No D1; state lives in Durable Object storage. |
| Off-path evaluation | `tools/`, Fight Lab | Seeded cards, timing probes, policy trials, art/archive verification. Never required to process a fighting input. |

## Edge layer (`edge/`, 10 files)

The Worker configuration (`wrangler.jsonc`) names `edge/worker.js` as the
entry, binds `dist` as `ASSETS` with the Worker running first on `/api/*`,
sets the `frwf2.ja1.io` custom domain, the `AI` binding (production only), the
`CF_VERSION_METADATA` binding, a six-hour cron (`0 */6 * * *`) and five
Durable Objects. There is no database binding.

| File | Responsibility | Depends on |
| --- | --- | --- |
| `worker.js` (522 lines) | HTTP/API routing, `/api/release`, room WebSocket entry, and the `RingRoom` class: authoritative ticks, seats, held-input lease, receipts over the wire, reconnect and interruption reporting. Re-exports the other four object classes. | `src/broadcast.js` frame packing, `src/league.js`, `src/command-queue.js`, `src/corner.js` lessons, `src/creations.js`, legacy rules 32/34 direct actions, the edge modules below. |
| `ladder.js` | `FederationLadder`: ranked queue, standings and rating updates (`ratings`). | Simulation results reported by rooms. |
| `creators.js` | `WrestlerRegistry`: public community designs, ownership and reports behind `/api/wrestlers`. | `src/creations.js` design validation. |
| `corner.js` | `CornerCoach`: lesson notes behind `/api/corner`; authored playbook locally, Workers AI note in production, seven-day cache. | `src/corner.js` lesson catalogue. |
| `fight-lab.js` | `FightLab`: scheduled balance trials and the broadcast show's named instances (`labName` is rules-scoped); alarm ownership and epoch retirement. | `src/card-lab.js`, `edge/channel.js`, `edge/health.js`. |
| `channel.js` | The continuous show channel: changeover timing and the rules-scoped channel name the show object schedules under. | Current rules from `src/league.js`. |
| `admission.js` | Application-level admission ledger: bounded active rooms and per-source creation, queue, connect and design rates; daily-rotating source digests, no raw addresses. | Reuses the `LADDER` binding under a separate named object. |
| `request.js` | Byte-limited streaming JSON/text body readers used before any parsing or forwarding. | — |
| `room.js` | `roomRules`: version negotiation for bookings and invitations across historical epochs. | `src/league.js` current rules. |
| `health.js` | `labHealth`: freshness assessment distinguishing fresh, stale, degraded and stopped Lab/show state against the clock. | Lab records from `fight-lab.js`. |

## Simulation core (`src/`)

| Module | Responsibility |
| --- | --- |
| `simulation.js` (164 KB) | The fixed-step authority (60 Hz, `HZ`/`DT`): match creation, per-tick stepping, action resolution, damage, counts and results for the current rules; dispatches historical epochs to their preserved authorities. Exports `createMatch`, `step`, `currentRules` (via `league.js`), input cleaning (`cleanInput`, `ACTIONS`). |
| `league.js` | The registry: roster and fighters, venues, the move catalogue (`moves`, `moveAt` — including each move's timing, category, stamina cost and anticipation duration) and `currentRules` (39). |
| `preserved.js` | The historical dispatch boundary: `preservedRules` / `preservedAuthority` select the exact published module graph per epoch; Workers never import renderers through this path. |
| `command-queue.js` | Press identity and the receipt ledger (see the [0.6 contract](../src/combat-contract.js)): `enqueuePress`, the rules 21 `commandFor` path, the rules 25 `sequence`/`takeBeat` path, and the rules 39 `continuationCommand` with `inputReceipt` and `cancelPresses`. Limits: `pressLimit` 4, `captureLimit` 6, `continuationLimit` 9, `intentCaptureLimit` 10; the ledger retains the newest 16 receipts per fighter. |
| `action-state.js` | Action-instance identity: `initializeActions` seeds per-fighter instance, start tick, press identity, transitions and receipt state at rules 39; `amendActionInstance` / `startActionInstance` keep a repeated move from inheriting its predecessor's age. |
| `intent-model.js` | Bounded Bayesian opponent beliefs (rush, retreat, shell, pace) updated every four ticks from committed, visible motion only; target selection with hysteresis (`selectTarget`) and the delayed rush/retreat counter (`observedCounter`). The `classic` policy is the ablation path. |
| `combat-intent.js` | Neutral-press strike selection: deterministic fitting of an authored strike to button, direction, momentum and confirmed strings (`matchesButton`, `runningPunch`, `contextualStrike`). No random draw. |
| `context-command.js` | Contextual action resolution (cover, climb, lift, prop, exit) as a version dispatcher over the rules 30–38 variants plus the current graph; `canContextCover` is shared with the authority's cover entry so a prompt cannot bypass its rules. |
| `exchange.js` / `exchange-read.js` | Strike exchange resolution (`resolveStrike`, `linkTime`, `followUp`) and the decision record: approach reads, candidate decisions and settlement used by replays and diagnostics. |
| `symmetric-exchange.js` | Equal-time arbitration: contacts share one eligibility frame; a landed blow cannot erase its peer (`beginExchange`, `deferContact`, `settleExchange`). The D01 mechanism. |
| `fight-sense.js` | CPU tactical choice inside the authority: situation read, strike/throw selection and link choice from legal actions only. |
| `tactics.js` | Style and level-change tactics used by CPU policies. |
| `initiative.js` | Approach sampling, grip response and strike variation for CPU openings. |
| `trials.js` | Bounded CPU policy comparison on identical bookings (the Fight Lab's in-sim evaluation core). |
| `endurance.js` | Fatigue and accumulated-damage model: damage factors, fall breaks and timed-fall rules across a long match. |
| `wear.js` | Per-fighter record of real impacts carried through rewind, mirror and room projection (`leaveMark`, `recordDamage`). |

## Combat execution (`src/`)

| Family | Modules |
| --- | --- |
| Strikes | `strikes.js` (limb loading), `strike-base.js` (grounded strike base and step), `strike-timing.js` (local drill timing, kept out of replays), `swing.js` (identical unassisted path for whiff and hit), `level-kick.js` (committed kick choice), `first-bell.js` (compact openers), `crossfire.js` (strike/throw motion samples), `live-wire.js` (neutral three-hit strings and closers), `rhythm.js` (strike envelopes and feints), `parry.js` (weave/parry timing), `defensive-step.js` (guard capture and redirects). |
| Grapples and ground | `grappling.js`, `grip-intent.js` (explicit release grammar shared by preview and commitment), `inside.js` and `infighting.js` (inside chains and choices), `chain.js` (grip contest timing), `struggle.js` (live resistance and breakouts), `matwork.js`, `mat-exchange.js`, `mat-pose.js` (ground positions and blows), `pin.js` (cover entry, kick-out windows and effort), `carry.js` (carry landings and wriggle), `hoist.js` (lift base and release arms), `breakfall.js` (release choice and landing arcs), `crawl.js` (grounded crawl step). |
| Aerial and running | `breakaway.js` (flight profiles and launch commitment), `running.js` (stride, crossing and drive), `run-choice.js`, `run-in.js`, `pursuit.js` (planted chase step after a committed approach), `footwork.js` (kick lanes and leg loading). |
| Objects and scenery | `object-combat.js` (the authority owns acquisition, release, swept contact and the resting prop), `object-pose.js`, `environment.js` (equipment and set pieces, held/loose pieces), `prop-flight.js`, `prop-clearance.js`, `table.js` / `tabletop.js`, `scenery-impact.js`. |
| Contact and geometry | `contact.js` (71 KB: chain solving, contact binding, foot planting, pelvis release), `anatomy.js` (articulation and contour), `body-clearance.js`, `grip-fit.js` (grip points and support weight), `lift-support.js` (carrier/receiver solved together), `aerial-contact.js`, `landing-pose.js`, `rope-contact.js` (pinned Arena rope envelope), `joint-constraints.js` (cosmetic anatomical limits; authority keeps roots, contacts and damage), `contact-patches.js` (palm centres and fit error). |

## Presentation (`src/`)

| Family | Modules |
| --- | --- |
| Actors and rigs | `actors.js` (54 KB: actor construction and posing), `athlete.js` (exertion, binding, contact shading), `articulated-response.js` (bounded articulated secondary layer: fixed-step joint particles and motors — explicitly not a full rigid-body solver), `secondary-motion.js`, `response.js`, `fall-motion.js`, `fall-pose.js`, `press-pose.js`, `tie-pose.js`, `rack-pose.js`, `flight-pose.js`, `drive-pose.js`, `mat-pose.js`, `variation-pose.js`, `variations.js`, `motion.js`. |
| Arena and venue | `arena.js` (45 KB), `arena-runtime.js` (published rules 30–38 keep their complete rendering graphs; revision and disposal), `arena-dress.js`, `arena-light.js`, `house-light.js`, `contact-light.js`, `contact-shadows.js`, `deck.js` (canvas geometry and response), `canvas-marks.js`, `canvas-print.js`, `scenery.js`, `environment-render.js`, `terrace.js`, `stands.js`, `sightline.js` / `sightlines.js` (camera clearance), `framing.js`, `director.js` (camera angles and impact framing), `cinema.js` (cinema lens). |
| Crowd and atmosphere | `crowd.js` (heat, calls, attention, fan response), `audience.js` (seat identities from the booking; no gameplay RNG), `bout-story.js` (exchange capture and encore goals), `royal-arrival.js`, `band-shirts.js`, `fight-kit.js`, `ring-gear.js`, `claw-gear.js`, `regalia.js`, `sportswear.js`, `textile.js`, `garment.js`, `filaments.js` (fitted hair strands and contacts), `closeup.js` (face layer, expression, groom), `reference-kit.js`, `ringside-detail.js` (tailoring and complexion in body space). |
| Broadcast and replay | `broadcast.js` (frame sampling and packing: `sampleAction`, `packFrame`, `publicFrame` — the compact rules 39 packet and its historical widths), `film-room.js` (scenes, reels, frame links, shot transport), `recorder.js`, `turning-point.js`, `finish-frame.js`, `scoreboard.js`, `input-feedback.js` (captions for interrupted strikes), `strike-timing.js`. |
| Audio | `sound.js` — one cue clock for every client; no timers or looping sources survive a mute; impact, tone and venue events are scheduled from match events. |
| Performance | `performance.js` (signature phases and finish poses — the name is theatrical, not profiling), `fight-performance.js` (posture and guard phrasing), `frame-budget.js` (adaptive quality: shadow pass drops early under load, recovers slowly), `ultra.js` (local presentation tuning only; never touches the room protocol or the engine). |

## Client, modes and meta (`src/`)

| Module | Responsibility |
| --- | --- |
| `main.js` (115 KB) | The game client entry: desk, local play, room client, creator, film room and settings; assembles the layers above. |
| `exhibition.js` + `exhibition.css` | The continuous-show client: spectator programming against the LAB channel. |
| `show.js` / `showground.js` / `show-worker.js` | Show formats, bounded history and candidate limits; venue stops; the show's worker-side helpers. |
| `input.js` | Device input: keyboard, pointer, touch and controller adapters, binding migration (`migrateBindings`), the `Input` class and `readPress`; one ownership gate for every device. |
| `controls.js` | Guidance: parry/runway/carry/touch advice and control help derived from the action registry. |
| `call-pad.js` | Combo call choices and next-combo presentation. |
| `thumbstick.js` | Touch thumbstick vectors with run hysteresis. |
| `surge.js` | Recorded ordinary controls with current-rules assist choices (`surgeInput`, `surgeCommand`, `surgeHint`). |
| `league.js` modes | `gauntlet.js`, `season.js`, `daily.js` (UTC daily card), `circuit.js`, `championship` support in tests, `seed-book.js` (saved bookings), `wild-card.js`, `house.js` (earned spots and board cues), `gym.js` / `gym-card.js` (training stations and drill sequences), `corner.js` (lesson catalogue and review), `opening.js` (opening plans), `demonstration.js` (control teaching on selected rigs). |
| `creations.js` / `creator-ui.js` | Community wrestler designs: build, validation against the receiving roster, display names and attributes; the creator UI installer. |
| `card-lab.js` | The Fight Lab core: run the real authority with empty seats, measure contacts, choose and rotate evaluation cards (`measureBout`, `runCard`). |
| `gallery.js`, `portrait.js`, `venue-images.js`, `venue-live.js` | Presentation surfaces for designs, portraits and venue plates. |

## Historical archives (`src/legacy/`)

Nine epoch trees, `rules30` through `rules38`. Each carries a `manifest.json`
and a `src/` mirror of that epoch's complete module graph (roughly 145 files
for rules 38; the earlier epochs are comparable), preserved byte-exact from
its published source. The current tree's version-dispatching modules (for
example `context-command.js`) import the matching epoch module rather than
reimplementing it. Rules 1–29 have no tree here: their replay behavior is
pinned by the golden hashes in `docs/evidence/0.30.0-replay.sha256` and
`0.37.0-replay.sha256` and checked by `tools/check-legacy.mjs`. Canonical
rules 38 is the `latest05` source; an earlier same-epoch source differs and
is not interchangeable with it.

## Tests (`tests/`)

97 Node test files at the pinned base (`node --test --test-concurrency=1
tests/*.test.js`), covering authority behavior, receipts, contact and rig
fits, compatibility for rules 30–38 and the published 33–36 set, room and
epoch behavior, input devices, and presentation lifecycles; PR #26 added
ten more (input capture receipts, input readout, impact presentation,
highlight desk, first exchange, cinema lens, keyboard movement tap,
running-strike pose, release evidence, fight-lab quality) and modified
three (articulated contact, pointer input, sound). Eleven Playwright specs
under `tests/browser/` at the base, thirteen at the pin (PR #26 added the
first-exchange and highlight-playback specs), cover rendered play and
require a browser and a local Worker; they are not part of the Node tally.
`tests/rooms.integration.mjs` runs separately under `npm run
test:rooms` and needs a build.

## Tools (`tools/`, 25 files at the base, 27 at the pin)

| Tool | Purpose |
| --- | --- |
| `hand-speed.mjs` | The timing probe (`npm run test:timing`): walk-in combo attempts across rules 30–32 and current; asserts approach, recovery and guard bounds. |
| `check-legacy.mjs` | The golden gate (`npm run test:legacy`): hashes both AI and recorded-press paths for rules 1–37 against the published digests. |
| `fight-card.mjs` | The seeded bout card (`npm run test:card`): 252 bouts across seven formats at the current rules in the 0.5.1 record. |
| `rematches.mjs` | Ordered non-mirror pairing comparison across venues and rules pairs. |
| `crossfire-card.mjs`, `pressure-card.mjs`, `rhythm-card.mjs`, `season27.mjs`, `season-report.mjs`, `contact-card.mjs`, `performance-card.mjs`, `roster-sweep.mjs` | Paired-rules and roster measurement cards; historical comparisons stay pinned to their own rules pairs. |
| `guard-fit.mjs`, `cover-fit.mjs` | Contact gates (`npm run test:contact`): guard and cover fit measurement in millimetres. |
| `verify-art.mjs`, `verify-archive.mjs` | Asset verification (136 original files, venue assets, responsive images) and archive verification against the preservation inventory (6,936 entries). |
| `live.mjs`, `live-play.mjs` | Public endpoint checks; `live-play` exercises real production services and stays out of read-only audits. |
| `confirm-cloudflare.mjs` | Post-deploy confirmation: live Worker identity, package version, rules and both entry bundles. (PR #26 modified this file; its release-evidence companion is `release-evidence.mjs`.) |
| `fight-lab-quality.mjs`, `release-evidence.mjs` | Added by PR #26: matched-seed Fight Lab policy guardrails and build/serve release receipts. See the PR's implementation notes. |
| `import-catalog.mjs`, `pack-venue-kit.py`, `royal-portraits.mjs`, `first-bell-frames.mjs`, `resilience.mjs`, `show-lab.mjs` | Catalogue import from the heritage archive, venue kit packing, portrait production, frame extraction, delayed/loss input simulation and show experiments. |

## Assets and preservation

`public/` holds the served static assets by family — `archive/` (poster
manifest), `assets/`, `audio/` (with `provenance.json`), `characters/`
(manifests and materials), `highlights/`, `kit/` (venue source manifest),
`optimized/`, `portraits/`, `venue/` (audience, surfaces and completion
textures) and `video/` — 185 binary files (WebP, PNG, GLB, AVIF, MP4, JPG,
MP3) beside six text manifests. `preservation/` holds the FRWF1 source
inventory (`source-tree.tsv`, 6,936 entries), file modes and the runtime
asset manifest used to reconstruct the pinned original tree. The `heritage`
git submodule carries the private historical archive; it is optional for a
normal build and is not vendored into this repository's tree.

## Documentation map

`README.md` (play guide and release front page) · `ROADMAP.md` (program
history and forward plan) · `docs/combat-repair-plan.md` (the 54-finding
register and ten-phase program) · `docs/branch-review.md` (source and branch
reconciliation) · `docs/051-source-reconciliation.md` (latest05 pinning) ·
`docs/operations.md` (running, verifying and releasing) · `docs/controls.md` ·
`docs/release-history.md` · `docs/evidence/` (per-release validation records,
golden replay hashes and the 0.5.1 checkpoint logs) ·
`docs/ringfall-unleashed-plan.md` (the 1.0 program charter) ·
`docs/UNLEASHED-IMPLEMENTATION.md` (PR #26's slice notes).

# FRWF2 Unleashed — implementation specification and acceptance ledger (0–20)
Companion: [roadmap](UNLEASHED-ROADMAP-0-20.md); binding [charter](ringfall-unleashed-plan.md), [qualification](UNLEASHED-QUALIFICATION.md), [maturity](UNLEASHED-PHASE-MATURITY.md). Baseline `8d03bcf5aa9a02e77558bcfb5c557f4421678da7`. The 0–14 charter stays intact. New phases 15–20 are work packages, not replacement priorities.

## Verified starting point
- `simple-combat-input.js` translates local explicit edges before recording. `simulation.js`, `command-queue.js`, `combat-intent.js`, `fight-sense.js`, `exchange.js`, `impact.js`, `spotbook.js` own current strike/queue/recipe decisions.
- `impact.js` has fourteen legacy recipes with four current-rule hand-ending corrections. `unleashed-moves.js` contributes 24 strike and 12 throw contact profiles; not 36 independent clips. `continuations.js` already accepts selected late throw continuations and `mat-exchange.js` implements seven named ground actions including senton.
- `rope-travel-pose.js`, `running.js`, `rope-contact.js`, `actors.js`, `contact.js` share crossing/rope presentation. `showground.js`, `ground-route.js`, `world-checkpoint.js`, `ground-booking-desk.js`, `ground-scouting.js` implement current walkable hub and persistence subset.
- Existing `8d03bcf` main includes blood/transition improvements, but visual confirmation is absent. Prior locomotion candidate `bee1e5282bed82ece27ce399d7d3181caca36408` was created, not on main at inspection. Reconcile it rather than silently discarding it.

## Execution contracts
Input capture -> explicit intent -> legal context -> selected move/receipt -> startup -> actual contact event -> regional sell -> recovery. Explicit move, defense, reversal and existing pair ownership outrank assistance. Rank only legal affordable moves; never homing a strike into guaranteed contact. No extra damage or clip credit for a miss. Capture physical and dispatched commands separately with pressId/actionInstance. One edge cannot consume two actions. Lock target identity and floor through buffered continuations. When blocked/interrupted, cancel the link, not the input receipt.

Use observed target pose, relative direction/velocity, distance, guard, stamina, confirmed hit history, rope/post proximity, held item and grounded state. Separate candidate scoring from authority. For a new authority move, freeze rules39 archive, pin fixtures, increment rules epoch with explicit migration and room compatibility before activation. Rules 1–29 shared-band snapshots and 30–38 archives are non-negotiable. Do not activate new damage, AI policy, hitbox, startup/cancel timing or authority recipes on the same rule ID merely to meet a deadline.

## Phase 15: combo and proximity implementation
Target representative strings: K–K (low then body), K–P (check into uppercut), P–K (straight into kick), K–P–K (switch levels), P–P–K, P–K–Grab–Throw, K–K–Grab–Throw, blocked kick -> guard/reset, whiff -> movement/recovery. These are design targets, not claimed new bindings. Start with existing real routes; map low/body/high, lead/rear, advancing/retreating, pocket/long reach and stamina bands. Add route variants only with a distinct startup/contact/recovery curve and signed-off hit/block/miss receipts.
- Uppercuts: low chamber, weight transfer, rising contact under guard, receiver reaction by actual hit. Headbutts: close-range brow contact, short recoil, clinch variant and escape priority.
- Kicks: compact front/low kick, sweeping low, side/thrust, roundhouse, switch, axe, running and aerial variants; separate support boot, chamber, extension and recoil. Tune visible timing against authoritative contact, not a new impact clock.
- Throws: same-target confirmed strike->grab link, front/rear tie, lift/release, landing and continuation; no teleport or post-release victim switching. Preserve costs and counter opportunities.
- Test: five taps per device/seat, both guard and unguarded opponents, short/valid/long gaps, high/low reserve, direction reversal, running and grounded target. Measure physical-to-start, start-to-contact, accepted/canceled/rejected reasons, contact error and variety. Proposed p95 ordinary accepted-input-to-start <=100ms when free, queue within legal window otherwise; hardware measurement required.

## Phase 16: ground routes
Current: elbow_drop, leg_drop, head_plunge, mount, hair_drag, pull_out, senton. Make existing senton accessible without losing neutral Jump/pin or defensive chords. Add new distinct knee drop, standing stomp, seated kick, rolling elbow and alternate ground strike sequences in new rules epoch only: define attacker start/end posture, receiving body landmark, avoidance window, legal floor and approach, cost, recovery, contact event, reversal and interruption. Ground damage remains event-driven, nonlethal sporting fiction; allow roll, guard, bridge, disengage and reset. Audit body geometry for short/tall wrestlers and both prone orientations. Mount input limits, target lock, rope boundary, no repeated charge on buffered press.

## Phase 17: rope and traversal
Separate entry and exit motion into approach, hand brace, crouch/leg clearance, transfer, release, settle. Match torso height to existing crossing clock and mat/apron floor, distinguish lead and trailing limb. Four sides and corners, opposing camera directions, no rope penetration, no lost control on exit. Confirm all existing rebound, corner climb, dives, apron pull-out, running jump routes before new apron attacks. Do not change crossing coordinates or ticks without rules epoch.

## Phase 18: animation and asset register
For every move ID record family, source profile, authored clip/retarget status, paired receiver phase, contact bones/anchors, clearance, recovery, camera, SFX, VFX, asset path/rights, GPU tier, test/clip evidence. Status: absent, procedural, authored, tested, accepted. A variation name alone does not count. Work sequence: locomotion and strike/throw critical path -> ground/rope -> reactions/victory -> attire/skin/gear -> venue/props/crowd. Build original/appropriately licensed rigs, glTF compression, KTX2, LODs, sampled clips and streamed bundles; binary assets staged on authenticated checkout with SHA-256 manifest. Current procedural work is not mocap or photoreal qualification.

## Phase 19: open world
Improve the existing compact hub before expansion: route discoverability, gate approach, contextual prompt, camera and obstacle smoothing; checkpoints per wrestler; a match return resumes position and route. Then introduce connected training/backstage/locker/parking/street districts, walkable entrances, persistent NPC relationships, scouting and optional rival encounters. Split exploration from ranked authority, route legal interaction via explicit entry, bounded local saves/migrations; multiplayer and continuous exhibition do not require a perpetually rendering browser. Measure route failure, cold entry, memory, frame time and persistence.

## Qualification matrix and ledger
Every row must capture revision, fixtures/seeds, command IDs, observed outcomes, rigs, device/browser/backend, measured contacts, logs/artifacts and pass/fail. Record NOT RUN and blockers, not an inferred pass. Original 38 groups remain open wherever evidence is missing.

| Work | Current state | Next evidence |
|---|---|---|
| 0–14 | Partial; existing maturity ledger governs | Full original receipts, exact tests, device/production proof |
| 15 | Existing recipes/profile and queue system; expansion open | Real input traces for kick-first/mixed/throw strings, epoch/archive plan before new authority |
| 16 | Seven existing actions; additional attacks open | Ground attack and counter fixtures, accessibility, distinct actual rigs |
| 17 | Existing ring crossing/rope poses; visual defects open | All ring venues and corners, both directions, frame/contact/clearance captures |
| 18 | Existing procedural rigs and original art; coverage incomplete | Per-move clip and asset inventory, rights, LOD and shader validation |
| 19 | Existing Showground routing, checkpoints, scouting | World route and save regression, actual district asset/scene work |
| 20 | Not qualified | Full repository/replay/browser/device/Cloudflare and rollback receipts |

## Integration and runbook
Read current main + PRs + latest docs and releases, pin SHA, separate code ownership, fast-forward only. Documentation can land independently. Code candidates remain held until the binding qualification gates pass; use an authorized complete checkout/runner, never bypass disabled CI. Run `npm run test:controls`, targeted new fixtures, `npm test`, `npm run test:legacy`, `npm run verify:archive`, `npm run verify:art`, `npm run build`, `npm run test:browser`, contact/fight-lab/reciprocal and exact release evidence. Inspect actual render frames and hardware (iOS touch, keyboard, physical gamepad, native WebGPU + fallback), not only arithmetic. Deploy via authenticated Cloudflare workflow only after gates, verify served asset hashes and rollback. Do not change billing or expose credentials.

See [ground contact and grip continuity](UNLEASHED-GROUND-CONTACT-AND-GRIP.md) for the phase 15–16 presentation candidate; new authority attack families remain open.

See [local standing stomp](UNLEASHED-LOCAL-STOMP.md) for opt-in Phase 16 attack expansion and outstanding integration gates.

## Modern runtime decision
See [modern runtime / archive separation](UNLEASHED-MODERN-RUNTIME.md). Frozen historical sources are read-only; new gameplay work targets the modern runtime. Historical integrity and release evidence remain required; do not silently reinterpret stored replay IDs.

## Phase 15 — centered-stick aerial rush candidate (held)
Baseline `3b9e013504ff70a29da4fc645e73c232158b0369`; rechecked unchanged input and rush route blobs at `d4cd0d309c378bc2477ada6d51a7ce3753603622`. The exact `simple-combat-input.js` (`bdb272a4038b942c5364112efcf7a2428d7056e4`) and `breakneck.js` (`0fb0b13c7254947d841c5acf2dfd22abc5cf1192`) blobs were reconstructed locally and verified by Git hash. A Node 22.16.0 regression using the actual rushRoute implementation failed 2/6 cases on baseline and passed 6/6 on a local candidate. The two failing cases were centered-stick Run+Kick and Run+Punch during a running jump while facing the rival. Candidate: hoist the existing grounded `facing` and `forward` expressions ahead of the airborne branch; use `forward` instead of `toward>.75&&motion>=.48` for the airborne Run chord. Retain the exact earlyRoute gate, age, stamina, floor, distance, defense and physical press ID; no authority or archive changes. Tests covered real Switchback/Thunderclap route selection, explicit direction, retreat/lateral/dead-zone input, wrong facing, no Run, Guard, expired jump, insufficient reserve, wrong floor, downed target, distance limits and old rules/training. This is module-level route evidence, not a hit/block/miss or full match result.

Runtime patch NOT merged. No authenticated full checkout available from this runner (GitHub DNS resolution failed); exact current full-suite, browser, contact, replay, device, R2 and deployment checks NOT RUN. Next: integrate the candidate with the modern runtime only after checking the concurrent archive boundary refactor, add normal input match-step and browser hit/block/miss fixtures in both seats, then run the binding gates. No gate credit or production promotion claimed.

### Repository candidate available
[Candidate 6d09624](https://github.com/mbarbine/plathorm-FRWF-2/commit/6d09624666cba3c6ce17946a829d92b4baf958b6) on `unleashed/air-rush-97fc133` preserves the actual routing change, six focused tests, twelve authored match-step outcome/replay fixtures, and test:controls wiring against modern-runtime base `97fc1338ce3d1bda790a5745c2480e8351db0bcf`. Focused Node tests rerun: 6/6 PASS; candidate source/test blobs match tested local files (`c68c90dc81b2b832c0b3fa8de7f837eac5e8274e`, `d2eebe797da3d51b189afba2feadab287dc87688`). Integration fixtures NOT RUN; no push workflow returned for candidate. GitHub and npm DNS resolution still unavailable in local runner. Qualify the candidate and fast-forward/reconcile against fresh main before promotion; no need to recreate it. No runtime merge or deploy.

### Direct-main source integration
User explicitly renewed direct-to-main source integration after the held candidate and its unrun qualification were disclosed. Reconciled candidate `6d09624666cba3c6ce17946a829d92b4baf958b6` against `b282576795e4991b4e4f8eee3477f8bbcc59de9d`; the original adapter and rush-route blobs were unchanged. Re-ran the exact candidate adapter and test blobs in Node 22.16.0: six focused tests passed, zero failed; git diff --check passed. The twelve match-step fixtures are authored, NOT RUN; no browser, rig, physical device, replay suite, Cloudflare, or full-repository qualification claim. Git checkout retry failed DNS resolution (github.com). Integrate source and tests only; do not publish a release, deploy or claim gate acceptance until the binding checks are complete. Existing workflow configurations and historical archives remain untouched. External automatic deploy configuration has not been verified.

Rebased onto `45f0ea2443f48d4a2ca2e1993a7899bc24aebad1` after concurrent mounted-input ownership changes; no overlapping files or force update.

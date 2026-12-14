# Combat, presentation and the continuous show

> This page records an earlier release. For Contact Repair 0.5.1 and rules 39 use [current controls](controls.md), [reconciled source](branch-review.md) and [release evidence](evidence/0.5.1-validation.md).

**Follow Through runtime baseline · 0.30.0 · rules 29**

This document retains the historical Follow Through 0.30.0 / rules-29 runtime catalogue, including Crossfire. PR15, First Bell/Ringside, Roughhouse, Riot Act, Wild Card, Live Wire, Breakfall, Full Contact, Breakneck, Ultra and Block Party subsequently changed the runtime. Their reports and published behavior keep their source-specific attribution. The combined repair is **0.5.1 / rules 39**, with final qualification and publication pending. The [latest reconciliation](051-source-reconciliation.md) records the pinned `05cb6b72` baseline and same-epoch public-38 ambiguity. Current receipts, inside-strike grammar, contact, objects and service ownership are tracked in the [repair plan](combat-repair-plan.md), [current controls](controls.md) and [candidate evidence](evidence/0.5.1-validation.md). Historical catalogue counts and measurements below are not new-source acceptance. The six visual references extend the contact, material, lighting and independent crowd targets; headless tests do not establish that those targets are achieved.

[Play guide](../README.md) · [Evidence](evidence/0.30.0-validation.md) · [Operations](operations.md) · [Next phase](next-phase.md) · [Earlier design record](https://github.com/mbarbine/plathorm-FRWF-2/blob/865e93bc765072eff39ed38477cc478ae14c7976/docs/liveness-upgrade.md)

The match is a fixed 60 Hz simulation. Inputs decide what the wrestlers try, state and collision decide the outcome, and the fitted bodies present it. A camera cut, a slow renderer or a rewind must not award a second hit. A complete game review follows all three stages.

## What is in the catalog

| Inventory | Count | Interpretation |
| --- | ---: | --- |
| Roster | 23 | 19 available initially, three Young variants and Mike unlockable |
| Venues | 5 | Two equipped rings, three open floors |
| Drills | 24 | Includes Follow through, Break the clutch, Inside three, Air time, Beat the count and older timing lessons |
| Imported move keys | 148 | Base catalog in `src/data/catalog.json` |
| Runtime move keys | 342 | Includes finishers, utility actions, shared bases and variants |
| Discipline-specific additions | 120 strikes and 36 paired releases | Four weighted influences in `src/spotbook.js` |
| Inside paths | 10 | Two existing and eight additional arcs in `src/infighting.js` |
| Flight profiles | 11 | Four ordinary jump strikes, three running jump outcomes, two sprint kicks and two get-up attacks |
| Paired mat actions | 6 | Separate state machine in `src/mat-exchange.js` |

The rows overlap. The 342 entries in [league.js](../src/league.js) are quick 63, heavy 134, grapple 85, finisher 24, aerial 4, ground 3, prop 2, utility 6, flight 11 and clinch 10. Individual IDs can share a rig, animation curve or release shape. A press sequence, a mirror image and a pairing are separate coverage cases. Only a review of timing, pose and outcome can establish a distinct performance.

[Follow Through](../src/pursuit.js) accepts one more Action during the approach to a standing signature. Both seats make the choice before either advances. With at least 12 ticks left in the wind-up, a valid press spends four stamina and records the tick and the original angle. The step eases in and out over at most 0.34 m. The whole approach is capped at 1.18 m. The 1.13 m lift test, lateral limits, obstacles and defensive options still apply. The training slow-down affects local presentation time only.

The room sampler hides the decision until the press and uses the attacker's clock to switch both bodies from approach to lift. A reversal during the gather can still deny the landing. The decision log links delayed choices to the original input and records the step separately from the signature. The CPU considers a tie or another exchange before spending a full meter. When both wrestlers are tired, it can walk forward for up to four ticks and reassess the gap before committing. An existing link keeps priority. The attacker sees the second-tap window on Action. The defender sees the remaining approach on Guard. Each bar follows simulation time. Neutral replies give priority to candidates that can make contact during the remaining opening.

[Crossfire](../src/crossfire.js) adds 16 standing strikes and four throws across the four disciplines. The last plain block or missed swing opens a 26-tick reply. A successful Riposte changes recoil and hype. It uses the normal damage calculation. A parry, weave, broken guard, mat contact or intervening exchange closes the opportunity. A confirmed Brawl hit can prompt a follow-up. Its target can still step away or defend. Both the recommendation and the committed neutral step use the same projected gap. Turning toward a moving opponent is limited to 0.145 radians before the step locks.

[Aftershock](../src/pressure.js) adds eight strike profiles. Its run is derived from confirmed events for the same pair over a rolling 75-tick interval. A hit at the same level starts a new run. The third hit adds hype and a reaction accent without a damage multiplier. A new run requires three fresh contacts.

[Assisted selection](../src/fight-sense.js) projects the gap over a short horizon, accounting for lateral movement, guard and the committed step. When no eligible move projects within reach it favors the nearest fit. The forecast never moves a target or awards contact. The seeded draw scores legal alternatives using the wrestler’s blend, exhaustion, available space, counter timing and previous outcomes. A training drill, a booked recipe or a firm direction keeps its direct mapping.

The prior [action ledger](evidence/0.27.0-ledger.json) separates 40 new strikes and 16 releases from 40 variations. [Second Wind](../src/second-wind.js) defines the new contact profiles. [Variations](../src/variations.js) and [joint poses](../src/variation-pose.js) layer 12 running and airborne choices, eight returns, twelve ground and eight post variations onto existing motions. Rebuild the ledger when the neutral weighting changes. A staged selection test measures reachability under those conditions only.

## From a press to a result

| Step | Source | Current behavior |
| --- | --- | --- |
| Capture | [input.js](../src/input.js), [thumbstick.js](../src/thumbstick.js) | Save a fresh press with its axes, guard and run. Touch can slide from Guard to a second action. Held keys do not manufacture repeated attacks. |
| Interpret | [context-command.js](../src/context-command.js) | Resolve a human primary against partner, cover, carry, corner, traversal and equipment conditions. A legal Jump pin clears its direction to avoid a climb. The CPU issues internal commands directly. |
| Buffer | [command-queue.js](../src/command-queue.js), [worker.js](../edge/worker.js) | Device capture holds six edges. A room accepts up to six punches or kicks, four for other actions. An eligible live human standing string can retain four P/K presses behind the current start. Each carries its original modifiers, target and expiry. Misses and blocks cost extra recovery. Guard, interruptions and target changes can cancel the tail. Reconnect clears buffered releases. |
| Select | [combat-intent.js](../src/combat-intent.js), [fight-sense.js](../src/fight-sense.js), [spotbook.js](../src/spotbook.js) | Preserve explicit calls, drill constraints and confirmed links. Neutral choices consider distance, momentum, blocking, posture, fatigue, space, history and style. Seeded weights preserve repeatability. On neutral repeats, prefer other eligible IDs. Out of range, vary the motion while preserving the hit test. |
| Resolve | [simulation.js](../src/simulation.js), [exchange.js](../src/exchange.js), [parry.js](../src/parry.js) | Startup, range, direction, defense and collision determine a hit, block, parry or miss. Parry uses an eight-tick window, a weave uses six and a reply has 26. An interrupt can end a sequence. |
| Pose | [ensemble.js](../src/ensemble.js), [actors.js](../src/actors.js), [contact.js](../src/contact.js) | Pose both rigs, fit a support foot, aim the active limb or pair of grips, then apply reactions and clearances. Earlier poses can affect interpolation. Test cold seeks separately. |
| Transfer | [broadcast.js](../src/broadcast.js), [recorder.js](../src/recorder.js) | Compact state includes totals, flight, breakout, spring, tie and recent-strike fields. Show checkpoints and short highlights support different kinds of rewind. Compare event times as well as final state. |

[Exchange read](../src/exchange-read.js) uses two decaying Bayesian estimates for a rush and a guarded opponent. Closing speed, a recent retreat, guarding and an incoming swing update hand-tuned likelihoods. Tap rate and changes in lateral direction bias neutral selection. No model trains on player accounts. To inspect a match, call `observeDecisions(match)` before stepping it. The returned local log keeps at most 120 press records, with stance, target, axes, weighted bids, resolution and contact fields when available. The log lives in a weak map. It never enters the broadcast packet. Rules 26 give each candidate its own seeded sample based on a stable ID. Direct action chords and legal commitments keep priority over neutral ranking. Capture and render timestamps still need separate instrumentation.

The timing drill measures command-to-contact simulation ticks separately from browser queue time. Neither measures physical button-to-photon latency. A captured edge may be accepted, buffered, rejected or expire. Review those outcomes before blaming animation timing.

## Contact and control windows

- **Guard.** [Directional defense](../src/defensive-step.js) samples a fresh Guard edge. A timed lateral response can travel up to 24 cm across eight ticks in a clear lane. A low check restores six poise. Repeated passive blocks within 78 ticks drain balance. Only the original contact scores.

- **Grip.** The owner steers the tied pair. A defender with stamina can hold Guard to slow travel. Guard + Punch or Kick starts a short exchange. Three confirmed contacts can lead to a throw. A blocked inside strike opens 16 ticks for a counter. The ordinary early reversal window uses held ages 5–21 or rear ages 10–24. A turn locks in a rear release after the pivot. A live fresh Grab delays an ordinary release to offset 32 under rules 26. The hands settle by offset 10, leaving 22 contest ticks. Rules 25 kept offset 22. The owner can replace the stored choice, enter an inside exchange or pivot. Defender taps resolve first, including the last eligible tick. The room sends the countdown and a flag for the stored release. An online opponent sees the commitment flag without the private action choice.
- **Clutch.** The owner switches behind, then uses Guard + Action in a two-person, non-Brawl bout inside the playing area. The pressure check uses six beats of 42 ticks. The owner presses Action at phases 20–35. The defender taps to escape under live rules. The CPU can consider a clutch earlier from rear control. Beyond the opening reserve, a CPU defender’s fatigue, skill and a seeded timing tendency influence tap consistency. See the [before and after sample](evidence/0.27.0-validation.md).
- **Pin.** The fitted cover path finishes before the count. Phases 39–53 of each 60-tick count offer a bonus. The escape target depends on health, stamina, balance, accumulated falls and opposing power versus technique. The first 1,800 ticks in standard singles and online standard protect against an early finish. The clock, teammate save and recovery logic remain distinct from the escape UI.
- **Effort.** [struggle.js](../src/struggle.js) accepts one eligible press every three ticks, with at most one bonus per scoring beat. It stores the target on first evaluation of that contest. Once the reserve expires, zero health or health below eight combined with severe fatigue, low balance or four falls can close the meter. The final qualifying grip tap resolves ahead of a simultaneous throw. Paced input can earn two steps after a six-tick interval following the last credited tap. A first tap earns one base step. Both styles use the same fatigue and bonus logic. Beat the count and Break the clutch use live effort. A carry, a standing count and a mounted escape follow separate rules.
- **Flight.** [breakaway.js](../src/breakaway.js) fixes direction and bounded travel at launch. A running jump checks for an automatic press at age 16. A manual attack can change the choice beforehand. A recovery strike needs a nearby eligible opponent on the same side, age at least 26, health above five, room and stamina. [flight-pose.js](../src/flight-pose.js) rotates about the hips. The rules determine contact even when the fitted limb cannot reach a visible surface exactly.

### Mat contact ages

These paired actions use relative animation age in simulation ticks. A guarded drop, missed landing, escape or obstruction can shorten or change the route. A downed opponent’s simulation origin is at the boots. Shoulder and head targets are estimated from build and orientation, then refined by the fitted rig.

| Action | Entry | Contact | Normal end | Cost | Defender |
| --- | --- | ---: | ---: | ---: | --- |
| Jumping elbow drop | Punch | 28 | 65 | 13 | Early roll or guard |
| Jumping leg drop | Kick | 32 | 75 | 15 | Early roll or guard |
| Head plunge | Guard + Kick | 36 | 86 | 18 | Early roll or guard |
| Pounce | Guard + Punch or eligible Jump | 25, then 45 / 66 / 87 | 104 | 14 then 4 per punch or 5 per body hook | Guard or escape between blows |
| Hair drag | Grab near the head | 20 | 74 | 12 | Escape early or break the grip |
| Apron pull | Grab from ringside by the boots | 17, landing 59 | 68 | 14 | Escape before extraction |

In rules 28 the first eligible mounted press owns the next beat. Punch targets the head. Kick targets the torso and drains three stamina on a clean hit. Guard + Grab in the 15 ticks after a mounted block costs nine stamina, cancels the queued strike and starts a 27-tick bridge. Both seats recover on the same clock. The rider is stunned for 18 ticks. Room interpolation reconstructs the queued choice at the original press tick and hides each impact until contact.

A legal cover takes priority over a Jump mount. A table can block the travel corridor. Dragging changes position without continuous damage. A short protected interval limits immediate recapture. In rules 26 one active pair can reserve a mat exchange while the other wrestlers keep playing. A third wrestler within 1.38 units can spend seven stamina on Action or Grab before contact or between mounted blows. Tag limits the save to the defender’s teammate. A Guard + Grab drag in eligible two-seat play can bring the defender up into rear control after a contested pickup. The standing clutch still requires another decision.

## What the audience sees

- **Grip.** [Contact patches](../src/contact-patches.js) use landmarks on the fitted arms, shoulder and collar. Solve the supporting arm before targeting the opposing sleeve. [Grip fit](../src/tie-pose.js) preserves segment lengths. The study measures hand landmarks against fitted patches, with independent checks for planted boot travel.
- **Falls and edges.** [Secondary motion](../src/secondary-motion.js) reconstructs a limited two-segment response at 120 Hz from the impact. [Surface response](../src/surface-response.js) changes travel on turf, ropes and hard edges. The 60 Hz authority owns contact, damage and recovery. The solver does not simulate full-body rigid dynamics.
- **Presentation.** The camera accounts for nearby fixtures and flight. Uniform highlights, cloth seams and underlayer coverage use the original meshes. The official follows a moving target and the crowd anticipates a committed exchange. A separate shader scope keeps the official’s stripes compatible with the athlete material.
- **Timeline.** [Bout history](../src/bout-story.js) keeps the first turn, longest exchange, greatest recovery of the score margin and final action without retaining the entire bout. A CPU loss can affect its opening in the next local rematch. A same-seed retry preserves the original settings. The local daily Encore mark is cosmetic.

- **Bodies.** [Grip fit](../src/grip-fit.js), [cover posing](../src/press-pose.js) and [prop clearance](../src/prop-clearance.js) cooperate with paired animation. [Fall motion](../src/fall-motion.js) adds damped limb response and surface-dependent movement to authored paths. [Body clearance](../src/body-clearance.js) projects seven points along a falling ringside body, including the head and shoulders. [Finish poses](../src/finish-frame.js) continue the fall and move the winner clear on copies of the result. Full joint-constrained collision and an active physics recovery controller remain proposed.
- **Wear.** [Sportswear](../src/sportswear.js) applies rig-weighted underlayers, trims and sweat on the original meshes. [Wear](../src/wear.js) and [canvas marks](../src/canvas-marks.js) capture the visible history of impact. Optional blood and reduced motion remain user choices. Individual garment coverage and every close-up angle still need direct inspection.
- **Venue.** Support shadows, local lighting, haze, dust, flexing ropes and selected breakables respond to the bout. Performance mode can suppress extra effects. Some props have explicit collision and durability. Decorative scenery has no general destruction model.
- **Official and crowd.** [Referee beats](../src/referee-beats.js) and [the official rig](../src/official.js) drive checks, signals, clearance and count timing. [Terrace poses](../src/terrace.js) anchor shoes, bend at the hips and vary the timing of nearby fans’ gaze, reactions and gestures. The official tracks the landing. The quality and variety of those reactions remain open for human review. Spoken commentary was removed in 0.21.
- **Scoring.** [Scoreboard](../src/scoreboard.js) reads per-wrestler cumulative counters. `m.score` tracks match points. [Daily](../src/daily.js) stores each objective’s best value by UTC day with a local streak. Replays and the spectator show have no daily award path.

## Continuous spectator show

The shared schedule exposes a small health record with ready count, delayed state and accumulated retry cycles. The channel retains opening patterns privately. Alarm repair handles a missing or overdue wake-up. Pending public lineup hints can prefetch up to two models at low priority on a visible, adequately provisioned connection. Low-memory or data-saving clients skip that hint. Use **Return to live** after local viewing.

[The exhibition](https://frwf2.ja1.io/exhibition.html) follows the shared current and next cards. A viewer reconstructs elapsed simulation time, including on return from a suspended tab. Manual seek, playback speed, replay and Next allow local control. A shared clip carries its wrestler pair, seed, rules, format, strategy, venue and tick. A paused or suspended browser cannot guarantee continuous execution.

[Shortlisting](../src/show.js) rotates across the 19 initially available roster entries, the five venues and standard, sprint, Brawl, Iron Man and best-of-three formats. It rests recent pairs for 24 bookings, rests wrestlers for two and changes venues. Scoring favors distinct openings, outcomes and closers among completed candidate simulations. It can avoid a repeated outcome only when another eligible bout exists. The winner comes from the recorded simulation.

[Channel scheduling](../edge/channel.js) stores current and next bookings, history, seed, sequence and policy. Boundary alarms advance the shared schedule. Duplicate deliveries reuse stored work. Late wakes skip stale material. [Fight Lab](../edge/fight-lab.js) serializes state changes and schedules bounded retries. Ordinary audience reads share the result. If the service fails, the [local worker](../src/show-worker.js) considers at most eight candidates, checks a four-second budget between simulations and yields between fights. The foreground watchdog and a fallback card protect playback. The budget cannot interrupt a single in-progress synchronous fight.

## Policy evaluation

The production trigger is every six hours. A new rules namespace can request a bootstrap alarm on its first read. The evaluation and scheduling objects have separate identities. Evaluation keeps up to eight recent card reports.

1. Compare a baseline, incumbent and challenger on the same eight case seeds. Available strategies are classic, pressure, variety and counter.
2. Use four training cases and two separate pairs of holdout cases. [The trial](../src/trials.js) requires a complete comparison, training gain above 0.35, positive mean gain in both holdouts, no negative individual holdout gain and passing quality gates.
3. Retain the existing policy when promotion fails. An unsafe or degraded incumbent can roll back independently. A promotion applies to future spectator bookings only. The Worker cannot author code, publish a build or change the ranked rules through this mechanism.
4. Inspect [the trial record](https://frwf2.ja1.io/api/fight-lab) for the decision, scope, quality flags and failures. [The public schedule](https://frwf2.ja1.io/api/show) omits outcomes. For earlier promotion and rollback examples see the [rules 20 study](evidence/0.21.0-validation.md).

The small policy trial helps catch regressions. Human enjoyment, device performance and the variety of unscreened matches need separate evidence. The [next-phase plan](next-phase.md) identifies the missing measurements.

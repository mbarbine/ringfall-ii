# Ringfall II · implementation and acceptance review

## Ultra acceptance

Use [all nine scenes](ultra.md). Scrub forward and back through the same hit. Inspect grip release, the hair bundle and shirt wear from both sides. Repeat at ⅛×, with reduced motion and with blood disabled. Confirm speed remains independent of shared room timing.

Compare Air surge at F 46 from Side and Reverse. The sole should lead the knee into the opponent. Resize the paused view, step back once and advance again. For the two royal finishes inspect the last five ticks before F 128 or F 113 and the first seven after. Save the matchup link, view, frame, device and input sequence when reporting a mismatch. [Release evidence](evidence/0.5.0-validation.md)

## Breakneck acceptance

[Use the current move guide](breakneck.md) and [check the results](evidence/0.39.0-validation.md). In Rush, compare a straight run, cross run, running jump and cross jump with the same attack. A spent star must clear immediately. Under a mount, compare a free push, a guarded bridge and an attempted escape during danger. Switch reduced motion on, then repeat a slam. Spectator and network play must retain the server clock.

The following sections preserve earlier acceptance plans. Outstanding review includes real-device ergonomics, independent likeness feedback and visual inspection of hair, cloth and arm intersections under each camera.

**Ringside · 0.32.1 · rules 31** · [Combat review](first-bell.md) · [Validation](evidence/0.32.0-validation.md)

Start Quick match with a single punch. Then try Punch, Punch, Kick. Compare standing still with closing distance through normal Start. Switch to Ten kicks, Hardline headbutt, Flying catch and Mount rush in Training camp. Try the same combination in each of the four styles. Repeat against resistance, switch seats and log which inputs felt late or produced a different action. Keep the original commands, card and equipment settings with the observation.

## Earlier Contact Repair review

**Contact Repair · 0.31.0 · rules 30** · [Measurements](evidence/0.31.0-validation.md) · [Plan and open work](combat-repair-plan.md#8-contact-repair-implementation-and-next-tests)

## Test the new controls with two people

Switch seats after each round. Start a fresh tie with one tap, then two. Follow with a five-tap burst. Test a block, escape, interruption and a deliberate throw. Distinguish a missed press from a move that started but missed. Try both players reaching for a grab on the same frame. Move apart and try it again. Confirm the result remains clear on replay.

Compare an overhead cover and a low camera through every escape pulse. Look for light between wrist and knee, a floating supporting hand, merged heads or a change of identity when rewinding. In a room, switch tabs while running and check that control expires. Repeat with a real controller and a phone over Wi-Fi. Record the build, venue, seed, seat, device and frame times with each issue.

## Earlier Follow Through review

**Follow Through · 0.30.0 · rules 29** · [Release measurements](evidence/0.30.0-validation.md) · [96-route ledger](evidence/0.27.0-ledger.json)

## Test a retreat, a stop and a sidestep

Start [Follow through](https://frwf2.ja1.io/?mode=training&drill=pursuit) and let the first attempt miss. Repeat with two taps and watch the boot, hip and first frame of the lift. Try it at full speed with a second player who can stop or step sideways. Check both roles in a remote room. Compare the cue with the last accepted input on real displays. Count failed setups, blocks and short strikes separately. Review tired kicks in Brawl before extending any move's reach.

## Review Crossfire in both seats

On a phone and a controller, alternate a plain block and a timed parry. Check that the gold prompt leaves enough time for the first reply, then try a directional override. In a mount, alternate head and body choices. Switch seats and bridge on the first blocked beat. Check the HUD at the shortest landscape height. Compare Brawl misses with the number of attempts, especially the longer signature setups. Both schedules reached all 20 additions. Human timing, hit readability and sustained device performance remain the deciding tests.

## Review the new assistance

Compare a neutral press against a retreating rival, the same press at the rail and a deliberate direction from both seats. Then try the third contact after changing levels under pressure. Record expected action, chosen move, outcome and whether the next press arrived in time. Split results by controller and venue. Check neutral selections separately from directed moves before changing the forecast. The paired CPU card measures variety and pace. Human intent and visual contact quality still need player review.

## Second Wind foundation

| Workstream | Implemented | Still requires review |
| --- | --- | --- |
| A · Intent | Stable per-action sampling, level changes, directional guards, local decision bids and outcomes | Correlate controller edges with the first visible motion and every refused prompt under load |
| B · Holds | 22 ticks after hand placement, paced taps, clutch practice, ground pickup, save and exhaustion cues | Blind first-use trials, latency and balance at low reserves |
| C · Contact | Coupled arm placement, planted rear boot, limited fixed-step limb response, floor and fixture checks | Largest misses, skin clearance, varied props, difficult recovery and full-body fall simulation |
| D · Repertoire | 40 new strikes and 16 throws plus 40 variations with staged selection evidence | Human approval of distinct movement and the original reference set, ordinary play paths for every profile |
| E · Venue | Surface-specific travel, Dome dive steering and four-seat mat interruption | Complete fixture destruction, all swept contacts and multi-body occlusion |
| F · Presentation | Fabric and sweat response, uniform fix, official pursuit, audience timing, landing frame and audio | Creator extremes, uncut venue reels, contrast, fit and device performance |
| G · Rematch | Timeline, opening response, daily reward, show history, alarm repair and public health | Blind replay preference, longer balance sample and production cost per card |
| H · Release | Versioned simulation, deterministic fixtures, integrated local checks and independent Cloudflare path | Physical-device results, twelve-person study, real-time soak and operational recovery exercise |

### Next review order

1. Film the worst sleeve and collar pairs, then the same exchange with reversed seats. Examine the planted boot, turn, head clearance and the frame after release. Reject apparent contact when the hands miss on screen.
2. Compare late-cover decisions and sequences by fighter. Keep a blind seed group for each new adjustment. Check changes against player steering, control and match length before accepting a change in finish mix.
3. Run the participant study and hardware matrix below. Observe a full day of live bookings with a cost trace. Keep the first 24 actions and the new ledger in review until those observations are available.

## Original acceptance brief

The remainder preserves the agreed targets and the baseline for comparison. Its proposed tasks describe scope. The table above and the evidence record distinguish implemented work from outstanding acceptance.

**For review · 13 December 2026 · based on [0.26.0 / rules 25](evidence/0.26.0-validation.md)**

[Roadmap](../ROADMAP.md) · [Branch reconciliation](branch-review.md) · [CPU measurements and reproduction](evidence/0.25.0-cpu.md) · [Runtime guide](liveness-upgrade.md)

## Recommended next milestone

**Make a short exchange worth replaying from either seat.** Keep the same controls. Start in the yard with two quick taps, a block, a change of level and a grip. End at the barrier, on the mat or with the defender taking control. Repeat at the ring edge. Review the result at normal speed with the HUD hidden before inspecting slow motion. Treat the targets below as proposed acceptance criteria.

| Priority | What changed in 0.26.0 | What needs review next |
| --- | --- | --- |
| 1 · Every press | A standing attack accepts four pending strikes. Guard cancels. A bounded decision trace links press to outcome. Rush and guard estimates bias neutral actions. | Follow five physical taps to five distinct wind-ups on a controlled target. Include a held key, direction reversal, an interrupted string and a stalled frame. Record first visible response and return to stance. |
| 2 · Fight the grip | Early release waits 22 ticks. All 4,048 fresh synthetic cases allow the three-tap escape. | Measure the interval from the first readable hand contact. Add an equivalent paced control, show terminal fatigue and tune both seats under latency. |
| 3 · Sell contact | Twenty-four new strike profiles and reaction accents. Floor clearance now follows the torso and head. | Review paired surfaces on short and tall rigs. Keep the planted foot still. Prioritize under-apron falls, heads near scenery, crowd overlap, objects in the hand, pickup, release and a clean camera lane. |
| 4 · Change the rematch | New spectator gestures, official focus, finish spacing and a rematch cue. CPU clutches rose from 10 to 123 in 360 bouts. | Pins still account for 306 finishes. Compare repeat openings, decisions after a failed cover, escapes and closing sequences on unseen seeds. Never force a result. |

The [original grip study](evidence/0.25.0-grip.md) recorded 2,024 immediate throws that beat even perfect taps. The [baseline bout study](evidence/0.25.0-cpu.md) recorded 322 pins, 35 knockouts and three submissions. Use the [new results](evidence/0.26.0-validation.md) as the next comparison point. Preserve the earlier studies for replay compatibility.

**Scope for review.** Finish the paired exchange, floor interactions and player comparison before expanding to 96 reviewed actions. Keep open-world exploration for Phase 10. The controls, hold states, movement, object ownership and live event records should be reusable there.

[Input](#a-make-every-press-explainable) · [Holds](#b-make-both-players-matter-in-every-hold) · [Contact](#c-make-the-contact-hold-up-at-full-speed) · [Moves](#d-expand-the-repertoire-without-adding-buttons) · [Venues](#e-give-each-venue-its-own-physical-rules) · [Presentation](#f-make-the-audience-understand-the-hit) · [Rematches](#g-make-a-rematch-worth-playing-or-watching) · [Acceptance](#release-evidence)

## The exchange to build first

Take a small wrestler against a heavyweight in the yard, then swap seats. The first player closes behind two deliberate Punch taps. The first glances off a raised guard. The second changes level because the opponent keeps guarding high. The defender sees the hand being caught and can step out or turn the tie. If the attacker closes, both boots move under the pair as they steer. The defender can win the grip, spend stamina on a reversal or get driven toward the barrier.

From the same starting state, play out three branches.

1. **Fight out.** A fast series of real taps separates the wrestlers. The last tap wins a tie with a queued throw. A fresh defender can immediately choose a counter. The release frame never replays that last tap as an attack.
2. **Take the back.** The attacker switches grips during the struggle. The defender’s free hand reaches for support. A resisted turn can become a standing escape, a clutch, a roll-through or a cover. A clean guard on the right beat changes position. The player can tell how much effort is left and why a worn-out wrestler stayed down.
3. **Commit to flight.** The defender slips out and runs. Jump then Kick changes the airborne attack before commitment. If the rival sidesteps, the original trajectory carries through. A missed landing leaves a believable opening for a ground follow-up. A block, hit and miss each have different feet, contact sound, reaction and recovery.

Repeat at the Dome corner and the backstage table. Put the camera at normal gameplay distance first. The viewer should identify the initiator, the contact, the defense and who can act next with the HUD muted. The same recorded commands must reproduce each branch in both seats and survive a seek.

## Delivery order

Build the following in one integration branch after review. Land the work in separable commits, write the fixtures alongside the features, then run the full acceptance sequence on the assembled candidate. No intermediate production releases are proposed.

| Order | Work | Depends on | Evidence at freeze |
| --- | --- | --- | --- |
| 1 | A. Decision trace and compatibility | Reviewed base | Rules 24 and 25 reference tapes, move ledger and paired decisions |
| 2 | B. Contested control and C. Hand, foot and body contact | A | The three playable branches with the actual input and contact frames visible |
| 3 | D. Expanded movement and E. Arena contact | B and C | Reviewed move sets and the same actions landing differently in all five venues |
| 4 | F. Characters, official, crowd, camera and sound | Contact markers from C and E | Comparison films from ordinary play, low-detail and reduced-motion passes |
| 5 | G. CPU, broadcast and reasons to return | Stable gameplay events | Matched cards, unseen seeds, rematch study and continuous-show soak |
| 6 | H. Cross-device, room and release qualification | A–G | One acceptance report, known limitations and a rollback rehearsal |

## A. Make every press explainable

**Touchpoints** include [input](../src/input.js), [context selection](../src/context-command.js), [queue](../src/command-queue.js), [fight sense](../src/fight-sense.js), [controls](../src/controls.js), [room authority](../edge/worker.js) and [broadcast](../src/broadcast.js).

- **A1.** Give each edge a sequence and capture its axes, facing, target, motion, stance, freshness and modifiers. In a bounded developer trace, record its sampled tick, acceptance or rejection, permitted alternatives, selected move, contact tick and recovery. Record why an input expired or lost priority. Keep the trace off the normal room packet and out of public replay links.
- **A2.** Share one eligibility query between the prompt and the authority. Resolve mandatory states first, including a count, active grip, carry, mount or perch. Next honor an explicit direction, guard chord, booked combination or jump follow-up. Finally rank legal neutral choices using posture, distance, speed, available limbs, room, fatigue, injury and recent actions. Freeze the choice on commitment. Define what happens when the target moves or is interrupted.
- **A3.** Keep seeded variation repeatable. Break ties with stable move IDs and a sample derived from match seed, seat and decision index. Avoid coupling choices to the number of rendered frames or candidates enumerated. A neutral tap can vary its side and height. An explicit hand attack stays in the requested family. Preserve the six current primaries and the More tray.
- **A4.** Cover the ambiguous transitions explicitly. Jump at a valid cover, Jump on the perimeter of a downed rival, Guard while coasting, early Punch during takeoff, a blocked tie, an assisted save, and Action near a gate, a post and a loose object each need a single predictable result. Surface the available action before commitment and a short reason when it is refused. Give touch players the same escape and parry opportunities without opening More.
- **A5.** Version every simulation change together. Record reference fixtures for supported historical rules first. Add future packet fields compatibly, keep old decoder defaults, pin live rooms to their starting rules and refuse a genuinely incompatible join with a recoverable message. Reject stale input after a reconnect.

## B. Make both players matter in every hold

**Touchpoints** include [simulation](../src/simulation.js), [inside exchanges](../src/infighting.js), [effort](../src/struggle.js), [pin](../src/pin.js), [carry](../src/carry.js), [clutch](../src/chain.js) and [mat play](../src/mat-exchange.js).

| State | Attacker | Defender | Resolution |
| --- | --- | --- | --- |
| Acquiring a grip | Choose short strike, steer or queue release | Post, tap free or time Guard + Grab | Establish hand contact before control. Show which side owns the tie |
| Secured tie | Transfer weight, switch or cash in confirmed hits | Resist direction, counter a blocked beat, turn or escape | Reserve a visible contest interval before an ordinary immediate throw can consume the tie |
| Rear control | Choose clutch, return, carry or release | Peel, roll or return to facing | Renew the choice when leverage changes. Prevent endless switch loops |
| Clutch | Time pressure or transition to position | Tap to build progress and time a green bonus | Show separate pressure and escape values. Award the winning action once |
| Pin | Choose cover angle and maintain control | Tap, catch a count bonus or receive an eligible teammate save | Begin the count after shoulder contact. Show a terminal condition clearly |
| Mat and recovery | Choose drop, mount, reposition or back away | Roll, guard, escape between beats or rise through a counter | Preserve safe separation and a brief recovery interval after a release |

**B1.** Measure how much of the 22-tick ordinary grip window remains after both hands settle. Aim for at least 18 usable ticks after the cue. Keep the owner’s queued choice visible to that player so the attacker stays involved. Tune the target against the time actually available. With the existing three-tick rate limit, a six-point escape can require almost the entire interval at maximum speed. Give fresh wrestlers enough time for a practical reaction and taps, extend vulnerable holds when necessary and measure time from the first actionable cue. Exclude earned immediate counters and already-terminal situations. Both seats must resolve a last-tick escape identically.

**B2.** Take a resistance snapshot at the first eligible frame, show the target and prevent later damage from moving it. Keep live effort, skill bonuses and class differences legible. Add an equivalent paced-input accessibility option with a capped progress rate and the same maximum reward. No automatic victory from holding an ordinary attack key. Preserve existing precision drills and add a short practice sequence for live clutches. Never display a winnable meter when exhaustion has already closed it.

**B3.** Extend the CPU’s rear-age checks at 21 and 29 ticks into bounded decisions at grip entry, completed switch and changed position. Score expected control, pressure, stamina, urgency and the rival’s observed escapes. Include routes into control from a failed cover, a roll and a blocked inside strike. Log which filter failed. Rebalance entry separately from clutch duration and tap difficulty. A successful submission must follow play. Keep Brawl and other ineligible formats out of its denominator.

**B4.** Turn defense into movement. Offer a lateral redirect, close counter and low check off the same timed Guard. Let repeated passive blocks spend balance and expose a visible opening. Retain counterplay against a player who fishes for parries. Show a distinct brace, deflection, guard break and miss. Reset any buffered attack belonging to a previous target or a lost exchange.

## C. Make the contact hold up at full speed

**Touchpoints** include [posing](../src/actors.js), [ensemble order](../src/ensemble.js), [contact](../src/contact.js), [grip fitting](../src/grip-fit.js), [flight](../src/flight-pose.js), [impact](../src/impact.js), [falls](../src/fall-motion.js) and [cover](../src/press-pose.js).

1. **Author both sides of a move.** Define stance, plant, load, travel, contact, follow-through, counter opening and recovery. Attach named palm, finger, forearm, boot, shoulder and torso contact patches to each fitted rig. Store the active side, local orientation, contact interval and allowed compression per patch. Fit the attacker and receiver against the same marker. Use the guard as the target on a block.
2. **Fix the perceived forward fall.** Plant the support boot, transfer weight through the pelvis, let the shoulder or lifted knee lead, then commit the trunk. Preserve natural reach. An out-of-range attempt should miss or step in before commitment. Avoid lengthening limbs, snapping the defender backward before impact or sliding the entire body to close a gap.
3. **Make a throw one continuous action.** Acquire both grips, transfer support to hip or shoulder, hold the loaded center of mass, choose an unobstructed release, open the fingers and carry the receiver into a credible landing. Preserve tangential velocity. Interruption must release both actors and clear any ownership exactly once.
4. **Give impacts direction and weight.** Blend region, angle, speed, tiredness, body mass, guard and floor compliance into a recoil, stagger, spin, stumble, brace or fall. Drive the visible response, audio transient, camera impulse, surface mark and optional sweat or blood from one timestamp. Limit dramatic slowdown to presentation. Never extend a network counter window through a camera effect.
5. **Introduce constrained physical falls.** Keep root trajectory, interruption, damage and recovery tick authoritative. Use a fixed-step joint-limited body for secondary movement with authored support targets and contacts against the floor, rail and table. Reacquire a prone, side or seated recovery pose from the actual landing. Keep the current damped path for low budgets and failed solves. Record enough phase and impulse state to reconstruct any seek. A render-only limb must never win a hit.
6. **Measure the visible contact.** Sample signed distances from fitted surface patches on approach, impact, sustained grips and release. Keep existing joint tests as fast regressions. Compare footage at normal speed, quarter speed and a cold seek. Check silhouette, balance and clearance over the entire motion, including failed attacks and interruptions.

## D. Expand the repertoire without adding buttons

Use [the catalog](../src/league.js), [style profiles](../src/spotbook.js), [running choices](../src/run-choice.js), [air choices](../src/breakaway.js) and [move book](../src/movebook.js). Preserve each wrestler’s existing identity and add preferences for dominant side, preferred distance, cadence, defensive risk, carry style and recovery. The four influences mix within every booking.

| Influence | Visible identity | An example route to author |
| --- | --- | --- |
| Kung fu | Short changes of level, upright checks and quick retraction | Deflected palm to a low return, then a turning throw when crowded |
| Capoeira | Lateral sway, changing lead foot and circular recovery | Side entry to an arcing kick, missed rotation into a grounded escape |
| Jiu-jitsu | Positional pressure, support hands and grip transitions | Blocked throw to switch, contested roll, clutch or release |
| Prison brawl | Broken rhythm, compact swings, shoves and a heavy step | Guarded rush to a short inside exchange, barrier rebound or stagger |

**Content proposal.** First review the 24 new profiles, six per influence, against the criteria below. Expand to 96 new reviewed actions only after the reference motions read well. Target 24 standing hand attacks, 16 kicks and sweeps, 12 running and airborne entries, 16 paired controls and throws, 12 ground actions, eight defensive returns and eight venue or post interactions. Assign one primary category per action. Give every wrestler a recognizable opening, reversal and closing sequence using the set. No new match mode is needed.

**Count what is real.** Maintain a ledger for each action with source rights, eligibility, input, lead and support side, timing, contact patches, opponent response, allowed variations, losses of control, audio, camera, CPU policy, room fields, replay fixture and review status. A mirror, a speed change or a new label cannot earn another authored-action credit. Record failed, blocked and countered outcomes separately. Keep a path toward hundreds of distinct performances and thousands of tested interactions without promising thousands of bespoke motions in one release.

**Coverage target.** For the proposed 96 actions, sample three contrasting size pairs, both seats, two approaches and at least three applicable results. That is 3,456 planned cases if all combinations apply. Replace ineligible cases with meaningful alternatives and disclose exclusions. Report unique authored, reachable, successfully exercised and visually approved counts separately. Existing catalog entries still need that classification.

## E. Give each venue its own physical rules

[Environment state](../src/environment.js), [scene impact](../src/scenery-impact.js), [clearance](../src/prop-clearance.js), [rope contact](../src/rope-contact.js) and [tables](../src/table.js) should share an interaction description with the renderer. Give each object a footprint, support height, material, allowed contact surfaces, durability, recovery behavior and replication cost. Mark decorative structures explicitly. Start with the grounded intersections and sightline failures visible around the bin, chair and cover in the supplied references.

| Venue | Proposed signature interaction | Required losing case |
| --- | --- | --- |
| FRWF Arena | Rope compression into a return, contested climb or apron transition | A mistimed climb or dive lands short, with a playable recovery and a clear referee lane |
| Turkey Dome | Turnbuckle spring into a steered flight, with the lower ring edge and nearby audience responding | A redirected landing misses the intended target and clears the post |
| Backyard Fight Pit | Turf skid and an elastic fence return into close control | A failed drive ends in a brace, leaving the rival free to turn |
| Backstage Fight Club | Carry toward an intact table, split the top on qualifying contact and scatter bounded debris | A displaced or already broken table cannot provide invisible support |
| FRWF Underground | Barrier deflection, local lighting change and a crowd recoil traveling along the rail | A deflected body clears a nearby speaker or resolves a second distinct contact |

Use swept volumes between ticks for high-speed motion, a shared landing query for AI and player hints, and stable IDs for replicated damage. Keep decorative debris local and bounded. A broken object must change its collision and appearance together. Test oblique approaches, two simultaneous occupants, the official, camera obstruction, recovery on uneven surfaces and replay after a break.

For Tag and battle royal, establish explicit pair ownership and reserved floor space. Define third-party interference, teammate saves, simultaneous collisions, partner elimination, interrupted carries, reconnect and timeout before enabling two-person mat paths there. A third wrestler must never inherit a stale target or a partner’s escape inputs.

## F. Make the audience understand the hit

**Character art.** Give each adult wrestler a fully clothed, opaque kit fitted through the entire pose range. Replace broad color-based coverage with explicit garment masks or meshes per rig. Repair collar edges, hip seams, sleeve transitions, eye direction, fingers, hair attachment and boot fit. Use facial effort, breath, blinks, jaw tension and delayed recovery to communicate exhaustion. Complete Holly’s provisional likeness review. Inspect creator builds and every skin and gear combination for visual artifacts under the brightest and darkest venue lights.

**Light and wear.** Establish venue-specific key, fill and rim light. Keep support and opponent shadows visible at the point of contact. Test the shadow fallback in [the frame budget](../src/frame-budget.js). Attach sweat beads and cloth darkening to local skin and fabric coordinates. Tie cuts and optional splatter to direction, contact strength and affected side. Settle droplets on the correct surface and preserve their position during a seek. Blood off must suppress cuts, spray, stains and replay remnants while keeping sweat and ordinary scuffs. Use bounded pools for particles, decals, lights and debris.

**Referee.** Extend [the current count and reaction rig](../src/official.js) into a position-aware sequence. Find an unobstructed lane, move with the exchange, check shoulders from the open side, kneel, strike the mat on count markers, signal a two-count or a break and return to a clear stance. Check on a grounded wrestler, react to a near miss, warn on an interruption and change routes around debris. Preserve authoritative timing even if a route is obstructed. The official should never occlude the decisive contact.

**Crowd and sound.** Give nearby fans different gaze targets and response delays. Let anticipation spread across seats before a climb, recoil locally at the rail and build to a late-count roar. Change signs, reactions and call-and-response by venue and performer. Layer footwear, cloth, breathing, ring tension, impact, material and crowd samples with bounded voices. Preserve captions and the existing no-voiceover choice. Review the earlier [asset decisions](evidence/0.23.0-validation.md#recovery-from-frwf) before importing anything from FRWF. Record the original blob, provenance, conversion, size and performance change. Exclude unverified, duplicate or broken assets from the bundle.

**Camera and HUD.** Frame the active hands, landing and both wrestlers before zooming. Preserve stick orientation through reversals. Pull out for flight, clear obstructions on the near side and hold the wide shot until both bodies settle. During a contest show one focus meter, its owner, bonus beat and the remaining count, with text and shape cues. Keep live scores legible on phones. Replays can use alternate angles after the exchange. Reduced motion suppresses involuntary shake, fast cuts and dramatic zooms.

## G. Make a rematch worth playing or watching

| System | Build | Guardrail |
| --- | --- | --- |
| CPU opponent | Track observed tactics, repeated approach lanes, guard habits and prior escapes over a short decaying history. Give each wrestler a response delay and confidence. Let pressure fade when a plan fails | Use only visible past events, the same legal moves, reach, resource costs and response windows as human play |
| Rematches | Change the opponent’s opening and approach after a loss. Use the same seed for an explicit retry, a fresh one for a rematch. Let a player practice the turning point from results | A replay keeps the original inputs and result. Practice cannot award wins, crowns or rating |
| Progress | Retain hits, falls taken and blocks. Add an optional post-match timeline for first reversal, longest exchange, biggest comeback and deciding moment. Rotate daily goals toward underused actions and unlock cosmetic signs or introductions | No competitive stat bonuses. Keep existing local saves readable. Separate scores earned across retries from single-match records |
| Spectator show | Broaden variety checks to opening families, sequences, failed attempts, styles, venues, winners and finishing routes. Prefer an alternative with comparable quality. Add a clear Live / Local / Replay indicator and a return-to-live action | Always simulate the result. Preserve exact shared moments. A repetition fallback logs its reason and plays a valid next card |
| Fight Lab | Record legal opportunities, selections, failures, contact, escape cost, reversals and outcomes by style. Replay a failed seed directly. Compare the incumbent and one challenger on paired cards | Keep automatic selection restricted to bounded spectator policies. Policy changes cannot modify controls, damage, ranked results or executable code |

**Continuous improvement.** Start from [the existing trials](../src/trials.js) and [Worker](../edge/fight-lab.js). Keep production batches small. Use the larger offline roster sweep to build a disjoint holdout set by pairing and venue. Score variety only after validity, movement, action opportunity and match completion pass. Test whether a policy can inflate its score through harmless repetition, endless escapes or implausible speed. Record the hypothesis, seeds, lift, worst regression, cost and rollback decision. Expose spoiler-free schedule health separately from evaluation details.

**Cloudflare and delivery.** Split heavy offline studies from the six-hour Worker rotation. Serve one schedule per rules version. Deduplicate alarms and policy writes, detect missing or stale next cards, cap catch-up after sleep and keep a playable local fallback. Preload only the next likely roster pair and venue within a measured memory budget. Keep higher-resolution textures optional. Cache fingerprinted assets, revalidate entry HTML, and keep live room and creator replies uncached. Measure bundle bytes, cold and warm entry time, Worker CPU, packet sizes, reconnect duration and failed loads before changing a limit. Keep the five current Durable Object classes unless evidence justifies an additive migration.

## H. Integrate once and qualify the release

Keep the simulation at 60 Hz. Preserve prior rules, input tapes and room compatibility while adding the next version. Existing devices should degrade shading, crowd density and cosmetic debris before losing input, contact markers, contest cues or the active fighters. Give each subsystem a failure path. If the secondary body cannot settle, return to the authored landing. If the schedule is unavailable, continue locally. If a proposed spectator policy regresses, restore the incumbent or classic policy.

### Release evidence

The following are proposed criteria for review. Where there is no measured baseline, record one on the same devices and fixtures used for the candidate. Include the worst failures, excluded cases and open items with every report.

| Gate | Evidence and proposed threshold |
| --- | --- |
| Intent and fairness | Replay recorded keyboard, gamepad and touch edges through local and room paths. Zero duplicate resolutions, leaked taps, wrong-family explicit calls or unexplained discards in directed fixtures. Include a held key, simultaneous buttons, overflow, direction release, a stalled paint and both seats |
| Contest | Chart ordinary first-tie duration, eligible taps, actual taps and outcome by stamina band. A fresh defender has a practical response path in every ordinary uncontested entry, and a terminal defender receives a clear cue. Check the final tap against throws, pressure and count transitions on the same tick |
| Contact | Start with the three reference branches. For sustained grips target p95 absolute surface gap at most 30 mm and no penetration deeper than 25 mm lasting over two ticks on the designated contact patches. For planted boots target no more than 20 mm drift on stable support intervals. Review every outlier on film. Preserve rigid bone lengths and a single authoritative impact |
| Content | Report the 24 reference actions first, then the 96-action ledger, the planned 3,456 interaction cases, roster-wide reachability and uncategorized legacy entries. Include at least one ordinary playable route and an interrupted or defended route per action |
| CPU | Repeat the release card and the additional 360 singles. Run all 506 ordered non-mirror pairings in five venues, then evaluate a disjoint seed set. Provisional diagnostic bands for standard singles are 3–12% submissions and under 85% pinfalls. Investigate outliers by fighter, venue and difficulty. Never force a result to satisfy a band |
| Watchability | Compare immediate repeat rate and longest same-family run per fighter with rules 25. Aim for 25% fewer consecutive same-family contacts where alternatives were viable. No new stalls or invalid poses. Review long quiet periods on video, including deliberate count and recovery beats |
| Players | Run a blind comparison with at least 12 people across novice and returning players. Rotate build order and seat. Ask them to perform jump/strike, defend a tie and escape a pin without coaching. Aim for at least 10 of 12 completing each task and eight preferring the new build for a rematch. Record confusion and observed return choices separately |
| Presentation | Check all 23 default rigs and representative creator extremes in five venues, bright and dark angles, two and four seats, at normal speed and on seek. Require full clothing coverage, clear official counts and no residual blood when off. Capture an uncut match, a miss, a near-fall and a recovery on each surface |
| Physical devices | Name actual desktop, integrated-GPU laptop, iPhone, Android and controller models. Record p50/p95/p99 frame time and stalls over 20 minutes. Initial p95 budgets are 20 ms on desktop and 34 ms on the mobile performance preset. Measure local input-to-first-visible-response with high-speed video separately from time to impact. Target p95 under 100 ms on ready-state presses |
| Rooms and replays | Replay the same seats under 0/60/120/200 ms round-trip delay, jitter, brief loss, disconnects and reconnects. Verify mixed protocols, saves, rematches, rating idempotency and forfeit. Zero divergence in authoritative result, score, event order and recorded state at equivalent ticks. Profile packet size against the historical [rules 24 card](evidence/0.25.0-validation.md#release-card) |
| Show and operations | Run a 24-hour continuous show with failures injected at card boundaries. Check late alarms, suspended tabs, empty selections, policy rollback and lost assets. Require no dead-end bookings, no duplicate results, no leaked outcomes and successful return to the shared clock. Record fallback counts and Worker cost per scheduled card |

### Release sequence and ownership

1. **Integration owner** rechecks main, outstanding branches, release identity and current PRs. Keep GitHub Actions disabled. Record local acceptance results and the independent Cloudflare build. Preserve a known-good application and Worker reference.
2. **Gameplay and animation owners** submit the decision trace, motion ledger, replay seeds, contact measurements and uncut clips. **Art and UX owners** sign off clothing, silhouette, contrast, camera, officiating, accessibility and input mapping from actual play.
3. **QA and platform owners** run the [acceptance commands](operations.md#acceptance-at-freeze) as one integrated pass, then the expanded CPU, show, network, hardware and player comparisons. Fix blocking failures, rerun affected coverage and confirm the exact final revision. Label unavailable evidence explicitly.
4. **Release owner** checks that the frozen revision includes the package, lockfile, rules, move book, controls, evidence and release notes together. Review the final diff before merging because main can deploy independently of GitHub acceptance. Use one publication route. Verify both entries, live Worker ID, a clean room, a reconnect, the show boundary and the first policy report. Keep the prior compatible Worker and assets ready for rollback.

Release blockers include unintended state divergence, loss of control, hidden or duplicated damage, missing clothing, a trapped room, a spoiler in the public schedule or an unrecoverable show. For missed quality targets, record the measured gap and propose whether to keep the prior implementation or continue work before release. The proposal does not claim hardware results, new assets or implementation work already completed.

## Review choices

- **Scope.** The recommendation is to prioritize the reference exchange and then earn the 96-action expansion through visible quality. If capacity is constrained, keep the physical and control improvements and reduce the published move count transparently.
- **Defense.** Offer rapid tapping by default with an equivalent paced option. Tune the opening contest against observed reaction time. Preserve an earned point of exhaustion.
- **Automation.** Keep automatic promotion limited to spectator policies. Use observed behavior and human review to decide changes to player combat, animation and balance.

# FRWF Ringfall II — combat and continuous-show upgrade

## Ringside · 0.23.0 · rules 22

The [implementation and evidence record](evidence/0.23.0-validation.md) covers per-wrestler styles, two-press selection, the official, arena effects and recovered art. This integrates the earlier rules 21 control changes. Previous sections document their own release targets.

## Release objective

Continue the existing game and preserve its roster, assets, online authority, archive and replay history. **0.22.0 / rules 21** focuses on button fidelity, close combat and credible contact. The released ground-combat and continuous-show work below remains part of the game. A player should see a readable commitment, physically placed contact, the appropriate reaction and a recoverable next decision. Spectators should find an active show through finished matches, failed background workers and temporary broadcast outages.

The verified baseline is **0.21.0 / rules 20**, merged through [PR #2](https://github.com/mbarbine/plathorm-FRWF-2/pull/2) at `bb8b3020c37fa542c431e79f1d1fc45b40b9168b`. Cloudflare production deployment and [Live federation run 49134449560](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49134449560) succeeded; [postmerge acceptance run 49134449597](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49134449597) also succeeded. The historical [0.21.0 evidence](evidence/0.21.0-validation.md) preserves its baseline, CI findings and measurements. The [0.22.0 evidence record](evidence/0.22.0-validation.md) must be completed against the frozen candidate before it makes a new release claim.

## Current correction · 0.22.0 / rules 21

### Six primaries, one authority

Desktop mouse, keyboard, phone/tablet touch and gamepad use Punch, Kick, Grab, Guard, Action and Jump / Pin. The visible pad keeps a fixed layout with the primary name and current move. Jump no longer needs More; Dodge, Gear, Corner, Taunt and Run remain secondary. The desktop pad includes remapped keyboard hints, and the movement stick accepts a mouse. Portrait and landscape layouts respect safe areas and keep independent touch contacts. Pointer cancellation must clear Guard without turning a cancelled slide into an attack.

`context-command.js` supplies the same choice to the HUD and the rules 21 authority. Devices still send their original primary command. Jump resolves to a legal pin, the defender's kick-out or a standing-count beat; otherwise it keeps Jump, including the existing ground option where a pin is unavailable. Action retains Cover and its existing defensive counts, then selects eligible lifts, gear handling and ring interactions without bypassing stamina, table, boundary or grip conditions. Resolve human commands only. The CPU keeps its existing internal move decisions, and rules 20 and earlier retain their original behavior.

### Ordered presses and readable recovery

`command-queue.js` bounds browser and room ingress to four complete press snapshots, including press-time direction, Guard and Run. The room consumes them in order rather than replacing one action with the latest packet. The match authority decides startup acceptance, bounded pending strikes, recovery buffering and interruption. Stale or overfull bursts are rejected; a missed opening cannot execute an unattended combination. Guard and a new defensive/context command can clear pending offense. Reconnect clears stale room and fighter buffers.

`inputFeedback` travels with rules 21 frames. The HUD can show the started move, a queued press, recovery, low stamina or a missed opening. Feedback describes the authority's decision; it cannot force an attack to succeed. Controller polling captures an edge before the stalled-presentation gate checks for a pending command. Polling and sampling share edge state to prevent repeats; a released Guard pulse survives one sample. Only a queued command can spend a tick while presentation is stalled. Replay passes the recorded press stream through the same authority. Room interpolation switches ordinary attacks, jumps and grips on their timestamp inside a packet interval, preserving their opening pose instead of waiting for the next packet endpoint.

### Move identity, gait and running contact

Neutral human strikes use distance, approach, stamina and recent moves to choose from authored actions. Explicit directional and guarded alternatives remain available. Punch must keep a hand/forearm attack and Kick a leg attack; a legacy combination cannot silently change a Punch into a kick. The rules 21 running Punch choice uses clothesline, flying uppercut and diving forearm. The runway drill deliberately retains its existing clothesline requirement.

`locomotion.js` advances a continuous gait phase from travelled distance, scales stride length to height and speed, and changes support time between walking and running. Stop/start and walk/run changes must not multiply a short stride into foot flutter or reset a planted foot. Replicated gait phase follows the forward wrap between room snapshots. Running uppercut and forearm motion include takeoff, an authored contacting limb and replanting; geometry tests do not substitute for watching the full-speed transition.

### Paired bodies, falls and materials

Front ties assign distinct roles to the attacker and receiver: neck/upper-arm control, wrist peeling and a shoulder post. Close guards have a lead hand and rear cover. Carried trunks receive a smooth head-clearance correction rather than a hard cutoff. The top-rope elbow folds its arm and follows the committed receiver contact while preserving a miss when the target leaves that line. Ground framing uses the posed bodies so the landing stays visible.

The fall follow-up uses hip-anchored lariat/knee descents with actual arm-to-upper-chest or knee-to-ribs contact. After confirmed impact, bounded analytic damping adds head, chest, arm and knee reaction while hands and boots settle to the floor. Controlled grips, throws, authored timing and hit decisions remain in charge. This is hybrid secondary animation, not a general free-ragdoll or rigid-body collision system.

`body-clearance.js` keeps standing bodies outside intact, unowned props on the same floor. A front/rear tie, carry or pressure hold translates as one group, including its stored pivot and takeoff anchors. A downed wrestler gains a fitted head-to-boot footprint as the fall develops, keeping the body inside ropes and corners rather than treating the boots as the entire body. A ring exit chooses a clear destination before its crossing curve starts. Held, broken, flying and other-floor gear does not become an invisible obstacle. Throws, aerials, pins and ground exchanges keep their committed paths and existing landing/break events; this pass never adds damage. The frozen tests and full-speed review must still verify these constraints together.

The material pass preserves the original meshes, UV orientation, vertex colors, faces and costume prints. A bounded atlas preparation softens isolated neckline paint teeth. Smaller shader splits and cloth-colored frays replace oversized gold zigzags. Each side retains its own blood transfer mark; the latest head-impact timestamp changes wet sheen without erasing accumulated wear. Blood off still clears these marks. Texture preparation is cached and adds no per-frame canvas work. Confirm reduced motion and performance settings with the integrated renderer.

### Current acceptance boundary

The new pad has targeted running-game checks for a mouse elbow, a mouse-driven throw followed by a raw Jump pin, four phone/tablet sizes, and real two-contact Guard/Mount input with pointer cancellation. Context and material checks cover the new pure choice and original GLB surface behavior. These are intermediate observations. Freeze the complete tree, run the full gates in section 5, then fill the [0.22.0 validation record](evidence/0.22.0-validation.md). Physical devices, sustained performance and player feel remain unqualified until measured directly.

## 1. Ground combat and player agency

All new actions use the existing 60 Hz match authority. The same actions and defensive windows apply to players, CPU opponents, recordings and two-seat rooms. Rules 19 and earlier retain their original behavior. Four-person ground grapples remain a separate interaction design task; the new paired moves require a two-person match.

| Action | Entry | Contact tick after commitment | Normal release | Cost | Defender response |
| --- | --- | ---: | ---: | ---: | --- |
| Jumping elbow drop | Punch near a downed torso | 28 | 65 | 13 | Early roll; guard the landing |
| Jumping leg drop | Kick near a downed torso | 32 | 75 | 15 | Early roll; guard the landing |
| Flying head plunge | Guard + Kick | 36 | 86 | 18 | Early roll; guard the landing |
| Pounce and mounted strikes | Guard + Punch; Jump where a pin is unavailable in rules 21 | 25, then 45 / 66 / 87 | 104 | 14, then 4 per punch | Guard; escape between punch windows |
| Hair drag | Grab near the head | Grip at 20 | 74 | 12 | Early escape or break the active grip |
| Apron pull-out | Ringside Grab beside prone boots | Grip at 17; landing at 59 | 68 | 14 | Escape before extraction |

The table describes action age rather than the absolute match tick. A miss has its own recovery and stamina cost. Successful damage is recorded once at contact. Hair dragging changes position without inventing damage on every tick. Recently released defenders receive a short protected interval against immediate recapture. Intact tables and ring boundaries constrain travel; an unsafe request is refused.

### Animation acceptance

- Rotate and lower the attacker around the fitted pelvis; preserve bone lengths.
- Keep support feet above their actual deck throughout crouch and takeoff.
- Place the elbow, leg, head or striking wrist against the target torso/head region at the simulation contact tick.
- Keep the hair grip and two ankle grips attached while the pair moves.
- Let the receiver brace, guard, roll, recoil or escape according to the actual result.
- Resolve release and recovery for both wrestlers together. Avoid a future impact appearing early in an interpolated room packet.
- Check the normal ringside camera and small phone layouts, then inspect representative tall/short pairings with the feed hidden.

Training camp exposes **On the mat** and **Under the ropes**. The move book and contextual buttons describe the actual available actions. Mounted punches require separate beats; holding an action does not create per-frame damage.

## 2. Continuous spectator show

### Booking and outcome variety

Fresh bookings use entropy for their seed, followed by deterministic simulation. A bounded, shuffled deck excludes the last 24 unordered pairings, rests wrestlers for two bouts, changes venues and samples five formats. The deck terminates without a random retry loop.

The selector evaluates complete matches. It favors quality, different openings and closers, and distinct outcome families. It avoids three identical results, two- and three-part outcome cycles, and a wrestler's third consecutive win across their own appearances when another clean causal result is available. It never swaps a winner, invents a finish, changes damage or reads a human's future input. Genuine repetition remains possible when the available legitimate outcomes require it.

History is bounded and validated before use. Winner IDs are normalized consistently whether they came from the foreground match's seat index or a measured card. Selected cards retain their exact rules, format and CPU strategy so the visible reconstruction matches the evaluation.

### Viewer lifecycle

The default exhibition joins the shared federation schedule. Every viewer receives the current and next card, plus a server timestamp. Loading models reconstructs the elapsed match; returning from a background tab catches up to the same timeline. The changeover follows a cancellable five-second elapsed-time deadline, independent of a slow rendering loop. A late server wake skips expired cards instead of simulating an unbounded backlog.

Pause, seek, speed changes, replay and manual Next give the viewer local control. A share link carries seed, rules, format, strategy, venue and tick with continuous play disabled. Rapid Next requests cannot create simultaneous bookings. Failed model loads move on to another card.

When the shared service is unavailable, a local show continues. Its background Web Worker measures at most eight candidates, yields between fights, stops after a four-second budget and has a foreground watchdog. Worker failure still leaves a finite valid fallback booking. This guarantees continued booking while the page can execute; it does not promise browser execution while the operating system suspends the tab.

## 3. Cloudflare scheduling and evaluation

The existing `FightLab` Durable Object class serves separate named objects for policy evaluation and broadcast scheduling. No new object migration is necessary. One shared booking batch serves the audience; HTTP reads do not run candidate simulations. Static assets carry fingerprinted cache headers, including the spectator Worker bundle.

The broadcast stores its current card, next card, bounded history, entropy seed, sequence number, active strategy and last evaluation timestamp. It commits the choices before setting a boundary alarm. Duplicate delivery reuses the stored cards. Reads repair a missing alarm, preserve a scheduled retry and cannot accelerate failure backoff. In-memory serialization prevents a policy update and alarm from overwriting one another across storage awaits.

Cloudflare documents alarms as at-least-once delivery with a finite automatic retry count. The implementation therefore tolerates repeated delivery, bounds each batch, persists progress and reschedules recovery after persistent failure. See the [official alarm documentation](https://developers.cloudflare.com/durable-objects/api/alarms/). Asset cache rules follow the [official static headers documentation](https://developers.cloudflare.com/workers/static-assets/headers/); API replies explicitly remain uncached.

### Actual improvement loop

1. Every six hours, simulate eight representative baseline matchups across the venue rotation.
2. Compare the current policy and one challenger using identical seeds, wrestlers, venue and rules. Strategies are the authored classic, pressure, variety and counter policies.
3. Measure successful contacts, changes of attacker, first engagement, quiet stretches, move families, repetitions, ground contacts, flags and exact outcomes.
4. Use four matchups for the training comparison and two separate two-matchup holdouts. The challenger must improve both holdouts, pass the training threshold and avoid extra quality flags or material repetition/lull regressions.
5. Promote only a passing policy for later spectator bookings. If the incumbent throws, returns invalid metrics or degrades against the original baseline, roll back independently of whether the challenger completed.
6. Persist the decision, hypothesis, gates, comparisons and failures. `/api/fight-lab` exposes the evidence; `/api/show` exposes only the replay configuration and schedule.

This loop evaluates and selects bounded CPU behavior. It does not edit source code, deploy itself, alter ranked play or treat its synthetic quality score as proof that people enjoy the game. Future policy types must enter the same matched-seed comparisons and holdouts before activation.

## 4. Presentation and reactions

This release strengthens the existing authored assets with fitted motion, contact-driven reactions and restrained effects:

- More visible facial blood trails and canvas stains, gated by the existing blood setting.
- Bounded instanced impact droplets with a greater blood proportion for marked hits.
- Facial strain and blinking from actual impact and fatigue, including prone and mounted states.
- Fine skin/sweat highlight variation with distance-dependent detail.
- Less opaque impact flashes so the strike and body reaction remain visible.
- Arena screen callouts, crowd response and layered impact sound for ground attacks.
- Two haze beams, one shared dust field and a fill light driven by the match clock. Performance mode and adaptive quality suppress the additional effect; reduced motion freezes its movement.

Lighting never feeds back into match state. Seeking recreates effects from the same recorded events. No new external model download or image-generation service is required at runtime.

## 5. Acceptance and release procedure

The deployable tree must pass the gates below. Record results against the actual candidate tree rather than assuming the baseline is still current.

| Area | Required evidence |
| --- | --- |
| Simulation | Complete existing unit suite; six ground moves and defenses from both seats; seven-format fight card |
| Geometry | Fitted short/tall rig contact, unchanged bone lengths, support clearance and bounded frame-to-frame movement |
| Replay | Archived rules parity; selected show replay exactly matches measured ticks, winner and finish |
| Networking | Mixed compact/full room protocols, frame interpolation, reconnect, four-seat forfeit, ratings, timed result and rematch |
| Spectator | Explicit live-off; failed Worker; invalid/failed API; automatic boundary; rapid Next; exact share/replay; narrow layout |
| Evaluation | Training/holdout rejection, promotion, incumbent failure rollback, independent rollback when challenger fails |
| Edge | Duplicate alarm, late wake, missing alarm repair, traffic-preserved backoff, stale policy rejection and spoiler-free cards |
| Assets | Runtime and preservation hashes; production bundle; Worker dry run |
| Publication | Review the exact diff, pass branch CI, merge, observe Workers Build, verify deployed version and live workflows |

The existing Cloudflare integration deploys main independently of GitHub acceptance. Therefore the reviewed branch must pass acceptance before merging. Changing the verification workflow alone would not create a production gate. Roll back by reverting the release commit; retain older rules and assets so historical replays remain usable.

## 6. Next quality milestones

The current correction is not the endpoint of the visual and combat program. Continue in this order after its release is verified:

**December 13 player correction:** no voiceover support. Browser speech and its setting were removed in 0.21.0. The current rules 21 pass prioritizes the fighting itself: a button press must start the intended action promptly, its visible limb must follow that action, contact must produce the correct receiver reaction, and recovery must accept the next deliberate command. Audit dropped inputs, unintended context substitutions and delayed actions before adding more systems. The supplied screenshots also require review of interpenetrating bodies, upright portable props, clothing edges and close-range framing. Automated pass counts do not establish that combat feels responsive or looks convincing.

1. **Running, spinning and tie-up continuity.** The earlier running-contact work is recovered in this release under rules 20: five-tick run handoff, distinct clothesline/spear approach timing, surface-aware contact, turning-kick support, planted collar ties and the running drill. Continue the capture review across more pairings and interrupted transitions; rules 19 weave recordings remain unchanged.
2. **Human play and perceptual review.** Record ordinary full-speed bouts and identify sliding, mesh interpenetration, hidden contact, confusing prompts and dominant tactics. Include a tall/heavy, short/quick and counter-based pairing. Use findings to choose the next motion changes.
3. **Four-person interactions.** Define interference, partner saves and interrupted ground moves before extending paired control beyond two seats. Keep the existing tag/royale authority valid while doing so.
4. **Character and environment detail.** Improve authored silhouettes, hair, clothing deformation, entrance performances, material lighting and audience reactions. Preserve source attribution and give every asset a memory/transfer budget.
5. **Broader environmental wrestling.** Extend contact-aware lifts and throws to additional breakable props, with owner/receiver defense, grounded landing, debris limits and replicated state. Structural scenery remains explicit until designed for destruction.
6. **Policy research.** Add tactic hypotheses only when reports identify a concrete failure. Expand held-out opponents and scenarios, measure manipulation of the quality score, and keep a reversible baseline. Human enjoyment remains a separate outcome.
7. **Device qualification.** Measure sustained frame time, thermals, touch comfort and physical controllers on named iOS/Android/laptop devices. Browser emulation and offline captures cannot establish those hardware results.

## Recorded candidate evidence

The [0.21.0 validation record](evidence/0.21.0-validation.md) retains that release's gate summary, measured show results, policy decisions and replay limits. The [0.22.0 validation record](evidence/0.22.0-validation.md) tracks the current candidate, with final checks explicitly pending until freeze. Local visual review does not authorize adding image binaries to this source-only publication.

## Evidence limits

Automated joint distances approximate contact and do not prove every clothing or hair vertex clears. Simulated outcomes establish determinism and rule reachability, not realism or competitive balance. A finite sample with no observed repetition defect does not guarantee every future show is unique. Report actual selected-versus-baseline metrics and keep the underlying seeds available for review.

# FRWF Ringfall II — combat and continuous-show upgrade

## Release objective

Continue the existing game and preserve its roster, assets, online authority, archive and replay history. Version 0.21.0 introduces rules 20. The player should see a readable commitment, a physically placed contact, an appropriate reaction and a recoverable next decision. Spectators should find an active show that continues through a finished match, a failed background worker or a temporary broadcast outage.

The baseline for this work is main commit `c297f848badc6e153271ddf50b1840c0822a90ae`, version 0.20.0 / rules 19. Its live deployment passed production verification. One postmerge arm-drag browser check failed and could not be reproduced in four baseline repetitions. That test now verifies rendering hold/resume explicitly and attaches diagnostic state; the prior failure is not claimed to have a proven cause.

## 1. Ground combat and player agency

All new actions use the existing 60 Hz match authority. The same actions and defensive windows apply to players, CPU opponents, recordings and two-seat rooms. Rules 19 and earlier retain their original behavior. Four-person ground grapples remain a separate interaction design task; the new paired moves require a two-person match.

| Action | Entry | Contact tick after commitment | Normal release | Cost | Defender response |
| --- | --- | ---: | ---: | ---: | --- |
| Jumping elbow drop | Punch near a downed torso | 28 | 65 | 13 | Early roll; guard the landing |
| Jumping leg drop | Kick near a downed torso | 32 | 75 | 15 | Early roll; guard the landing |
| Flying head plunge | Guard + Kick | 36 | 86 | 18 | Early roll; guard the landing |
| Pounce and mounted strikes | Guard + Punch or Jump | 25, then 45 / 66 / 87 | 104 | 14, then 4 per punch | Guard; escape between punch windows |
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

The default exhibition joins the shared federation schedule. Every viewer receives the current and next card, plus a server timestamp. Loading models reconstructs the elapsed match; returning from a background tab catches up to the same timeline. The changeover lasts five seconds. A late server wake skips expired cards instead of simulating an unbounded backlog.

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

The current feature pass is not the endpoint of the visual and combat program. Continue in this order after the release is verified:

**December 13 player correction:** no voiceover support. Browser speech and its setting are removed in this release. The next pass prioritizes the fighting itself: a button press must start the intended action promptly, its visible limb must follow that action, contact must produce the correct receiver reaction, and recovery must accept the next deliberate command. Audit dropped inputs, unintended context substitutions and delayed actions before adding more systems. The supplied screenshots also require review of interpenetrating bodies, upright portable props, clothing edges and close-range framing. Automated pass counts do not establish that combat feels responsive or looks convincing.

1. **Running, spinning and tie-up continuity.** The earlier running-contact work is recovered in this release under rules 20: five-tick run handoff, distinct clothesline/spear approach timing, surface-aware contact, turning-kick support, planted collar ties and the running drill. Continue the capture review across more pairings and interrupted transitions; rules 19 weave recordings remain unchanged.
2. **Human play and perceptual review.** Record ordinary full-speed bouts and identify sliding, mesh interpenetration, hidden contact, confusing prompts and dominant tactics. Include a tall/heavy, short/quick and counter-based pairing. Use findings to choose the next motion changes.
3. **Four-person interactions.** Define interference, partner saves and interrupted ground moves before extending paired control beyond two seats. Keep the existing tag/royale authority valid while doing so.
4. **Character and environment detail.** Improve authored silhouettes, hair, clothing deformation, entrance performances, material lighting and audience reactions. Preserve source attribution and give every asset a memory/transfer budget.
5. **Broader environmental wrestling.** Extend contact-aware lifts and throws to additional breakable props, with owner/receiver defense, grounded landing, debris limits and replicated state. Structural scenery remains explicit until designed for destruction.
6. **Policy research.** Add tactic hypotheses only when reports identify a concrete failure. Expand held-out opponents and scenarios, measure manipulation of the quality score, and keep a reversible baseline. Human enjoyment remains a separate outcome.
7. **Device qualification.** Measure sustained frame time, thermals, touch comfort and physical controllers on named iOS/Android/laptop devices. Browser emulation and offline captures cannot establish those hardware results.

## Recorded candidate evidence

The [0.21.0 validation record](evidence/0.21.0-validation.md) contains the complete gate summary, measured show results, policy decisions, replay limits and gameplay captures.

## Evidence limits

Automated joint distances approximate contact and do not prove every clothing or hair vertex clears. Simulated outcomes establish determinism and rule reachability, not realism or competitive balance. A finite sample with no observed repetition defect does not guarantee every future show is unique. Report actual selected-versus-baseline metrics and keep the underlying seeds available for review.

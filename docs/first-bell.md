# Ringfall II · First Bell

Open [Film room](ultra.md) at the desk. Click the theme six times to tune local timing and appearance.

## Current controls

[Royal block party](https://frwf2.ja1.io/?quick=royal) opens the new pair. Rotate the two selections to play as the Queen. Both are available from the desk.

For a running jump kick, hold **Shift** and press **E** a few steps away. Tap **Space**, then **K**. On touch, push the stick to the edge and tap **Action**, **Jump**, then **Kick**. [Surge](ultra.md#play-surge) also accepts a follow-up during the first 28 ticks of a clean knockdown. Steer to crawl while down. Use Action to get up when the prompt appears.

Use **Saved matchups** on the desk to pin the opening, roll a new seed or copy the setup. Use **Impact replay** to review the actual hit. **F2** hides the overlay. [Nine example shots](ultra.md#try-a-sequence) cover kicks, slams, grip, punches and wear.

[Breakneck](breakneck.md) adds a running move set, an airborne set and charged specials. After a clean hand combination, Grab from the tie requests the wrestler's chain throw. A front Kick starts a knee. In Change Levels the neutral standing kick seeks the missing zone. Direct calls still override assistance. For repeatable input checks see [validation](evidence/0.39.0-validation.md).

**Combat review and implementation plan · 13 December 2026**

[Wild Card controls and release notes](../README.md#wild-card--0350--rules-34)

The plan now includes a live alternative to a fixed Quick match. Wild Card changes the opponent, the arena and the objective. The shared rules record the objective in the replay, resolve scores after both players move, and preserve the ordinary finishes. The rival selects a discipline at the bell and can change entry choices as the score changes. The dedicated Fly input, catch counter and senton use the same match clock and collision rules in Open Gym and in play. Earlier timing evidence applies to First Bell only.

[Play guide](../README.md) · [Measurements and reproduction](evidence/0.32.0-validation.md) · [Previous repair plan](combat-repair-plan.md) · [Operations](operations.md)

## Roughhouse follow-up · 0.33.0

[Open Gym](https://frwf2.ja1.io/?gym=slam) uses the same command parser, body positions, action selection and impacts as local play. It supplies both seats and skips match history. Switching to practice leaves the partner still or guarding as specified by the sequence. The 32 selections include the eight directional slams, four style comparisons, mat attacks, airborne catches and two rapid input sequences.

The four new commands travel from keyboard, touch or controller to the local or room queue. The early recovery window now covers 16 ticks of stun. Headbutt startup is capped at eight ticks. A booked front release waits 23 ticks instead of 32. The opponent can still reverse on grip ages 5 through 21. A neutral command skips the previous two techniques when alternatives exist. Ordinary hand, foot and blocked contacts no longer hold local simulation for another rendered frame.

The gait blends through acceleration, a direction change and a stop. The boots roll, the shoulders counter the hips, and the receiver of a drag leans into the pull. The new throws share the lift clock across both rigs and release toward the mat with accelerating descent. Stitched kneepads, wrap relief, boot cuffs, padded corners, hardware, four live apron panels and audience camera glints are generated in-engine. These changes use the existing character meshes and procedural animation. The next art pass still needs higher fidelity faces, fitted hair collision, paired motion capture and human assessment of reach, weight and readability.

The production bundle was built for deployment. The earlier test measurements below apply to 0.32.0 only. No new test run was requested for this pass.

## Ringside follow-up · 0.32.1

[The move strip](../README.md) exposes four named actions at a time. Enter a jump, grip, knockdown, mount, parry or sprint to change the offer. A press commits one ordinary command. A number bound to a primary action keeps that assignment. The combo hint uses confirmed hits against the current target and yields to defensive cues and already queued taps.

This build adds a discipline-specific guard, a separate return for the head and shoulders, regional weight shifts, protective movements after a fall and jaw reactions on the mat. Auto camera follows select strikes. A single draw call lays down varied marks on the flexing deck. Headbutts, rotating kicks and mounted bursts use different trajectories. The presentation uses existing event data. Rules stay on 31. The 0.32.0 evidence predates these changes. The 0.32.1 pass shipped without a new test run at the owner's request.

## What has to work in the first minute

The first press should move a wrestler. The player should know whether the blow landed, why a move failed, what the rival might do next and how to answer. A long exchange should look like two athletes responding to one another. Test it with sound muted first. If the pose alone cannot tell a block from a clean hit, fix the pose.

Start **Quick match**. Stand still. The opponent waits at the bell. Tap **Punch, Punch, Kick**. The CPU can defend. Try it again with a pause after the second punch. Next try **Jump → Grab**, then turn a knockdown into **Guard + Punch → release Guard → Punch, Kick, Punch**. The rival can ruin that plan at the takeoff, on the lift, on the ground or between beats. These are ordinary inputs. There is no special meter required for the catch.

### Direct controls and player reports

| What a player reported | What changed | How to challenge it |
| --- | --- | --- |
| “Ten kicks, one registers” | The old client kept six edges. The match took one attack plus four queued strikes. Several lessons used a shorter queue with a 32-tick expiry. Now the client and room can receive ten strike edges. A standing string holds the current attack plus nine waiting strikes. A compact kick on a repeat against guard or open air costs less stamina than a large swing. | [Ten kicks](https://frwf2.ja1.io/?mode=training&drill=ten) counts ten separate blocks. Press once and wait, then try ten releases in rapid succession. Watch the button count and the queue separately. Interrupt halfway with Guard. |
| “I have yet to see a headbutt” | Hardline previously required Guard + Grab. It now has its own on-screen button, remappable H and D-pad Up. | [Hardline](https://frwf2.ja1.io/?mode=training&drill=hardline) begins in range. Back away and miss. Try the same command against a guard. |
| Different names feel like the same fighter | Four existing disciplines now have a manual choice for the first local seat. It changes neutral hand, boot and throw candidates. Safety, spacing, direct commands and named recipes win. | Set the same pair and try Punch, Kick, Punch in each style. Compare the contact lines, height changes and finish. Choose Wrestler’s mix to restore the original blend. |
| Folded recovery and tangled cover | The recovery pushes up sooner on the bracing arm and swings the knee outside. The defender pushes against the outside of the shoulder during a cover. The landing accounts for skipped render samples. | Compare a short and tall wrestler in both positions. Scrub a missed frame at impact. The observed joint checks cannot rule out all mesh or hair intersections. |

A tap is a request to perform a move. Contact still requires a reachable target. Leaving a standing exchange cancels any remaining strikes so a rival falling under the ropes never automatically triggers a ground attack. Use a fresh input during the fall to continue.

## Repository review

Scope is the [base revision](https://github.com/mbarbine/plathorm-FRWF-2/tree/d1a428f7b584645a2741faa5253c44ddc3086dda), version 0.31.0, rules 30. Checked object identities across the complete tracked tree, traced module imports, inspected the player and authority paths, exercised runtime behavior and reviewed the rendered rigs. Asset inventories establish provenance and availability. Individual images, every stored video frame, all historical branches and every possible move pairing have not received manual art review.

| Area at baseline | What the review found | Consequence for the upgrade |
| --- | --- | --- |
| 150 files under src, two HTML entry points | Main play, exhibition, the show worker and the edge authority share combat code. The import scan reached all source and edge modules apart from three stylesheets loaded separately. | Keep combat decisions on the simulation tick. Camera, particles and audio consume events. |
| Keyboard, controller and touch | Six captured presses and an authority queue already existed. Slow recovery, a default 0.85× clock, pose blending and extra picture holds could all delay an apparently accepted input. A desktop match could begin before the player was ready. | Time the whole path. Preserve remaps and explicit slower speeds. |
| Move selection and collision | A neutral tap could select a long motion. The earlier recipe fixture reset resources between hits. Two new compact moves initially scored visibly short on a large versus small pairing. | Test from the bell without replenishment. Score at the actual limb reach. Keep a miss and a guard consequential. |
| Ground and paired work | Three drops, pouncing, dragging and pulling under the ropes already existed. During the first 24 ticks of a fall, the mat option was closed. On a mount, later taps could disappear. | Reserve one legal ground intention. Give each mounted tap one beat. Keep rolls and bridges live. |
| Assets and graphics | 183 public files including 44 GLBs. The active 23-fighter mapping uses 19 distinct model paths and 23 skin paths. The character manifest records no motion capture. Distant signs and foreground controls competed with the action. | Improve separation and contact with the current rigs. Budget new heads, hands, hair, fabric and paired performances for close shots. |
| CPU, show and Fight Lab | Seeded booking, repetition scoring, a separate viewer, a continuous channel and a scheduled lab already exist. A pool containing hundreds of IDs can still produce a repetitive neutral game. | Measure actual choices and defenses under pressure. Keep the replay seed and audit every policy candidate. |
| Six edge modules, two workflows and delivery | A simulation change reaches rooms, rematches, replays, the channel and creator builds. A merge to main can deploy. | Bump rules only for new matches. Clear unspent controls on disconnect. Check release identity after any authorized rollout. |
| 58 test files, 22 tools, docs, preservation and root configuration | Strong deterministic checks and narrower human evidence. The original game is a separate pinned submodule. | Preserve the archive. Add human tasks, device measurements and failed-seed reports to the existing checks. |

## What the branch implements

| Change | How to use it | Where to inspect |
| --- | --- | --- |
| First exchange | Quick match opens at 1.10 m with the clock waiting. Regular Start keeps the chosen card and normal spacing. New local speed defaults to 1×. | [Match loop](../src/main.js), [input](../src/input.js), [simulation](../src/simulation.js) |
| Faster hands and feet | A neutral tap in reach favors an affordable short motion. Land a pair to unlock a wider choice. Firm direction still makes a deliberate call. Block or evade to interrupt. | [Move data](../src/first-bell.js), [selection](../src/fight-sense.js), [recovery](../src/exchange.js) |
| Four families of motion | Firefly flicks from guard, Skipping Stone dips and crosses, Sparrow Cut lifts the free hip and Wrong Foot changes the shoulder rhythm. The 16 variants reuse existing foundations with separate timing, curves and reactions. | [Motion](../src/strike-base.js), [free swing](../src/swing.js), [reaction](../src/response.js) |
| Flying catch | Jump, then tap Grab in the first 29 jump ticks. Neutral gives Blue Ridge Cutter. Toward gives Quarry Drop. With the rival on your right, up gives Mill Wheel and down gives Switchblade Toss. Sides reverse when facing left. | [Air path](../src/breakaway.js), [pose](../src/flight-pose.js), [two-hand reach](../src/contact.js) |
| Ground continuation | In a two-person match, an early legal attack or grab during the fall can wait up to 26 ticks. Dodge, run, wake-up, target change or lost range can stop it. Range, floor, obstacles, energy and eligibility are checked again. | [Mat logic](../src/mat-exchange.js), [room cleanup](../edge/worker.js) |
| Mount rush | Enter with Guard + Punch. Release Guard. Queue up to three taps during the pounce. Punch goes high, Kick calls a body hook. Alternate all three for Thunder Roll or Rib Rattler. A single tap earns only one attempt. | [Mat motion](../src/mat-pose.js), [packet sampling](../src/broadcast.js) |
| Visible consequences | Swept spray begins at the posed contact. The heavy drops converge on the stored canvas print. Wear builds by side, affecting cheek shape, cuts and trails. Wrist, ankle, head and torso proximity darken the other athlete during contact. Head recoil settles after the first snap. A clean final mounted change of level gets a stronger reaction and second sound. | [Surface](../src/athlete.js), [face and hair](../src/closeup.js), [ringside](../src/ringside.js), [audio](../src/sound.js) |
| Learn and diagnose | Training camp → Ten kicks, Hardline headbutt, Flying catch or Mount rush. The older On the mat drill still teaches single beats. Frame stats display input queue time and the sampled time to submission of a moving pose for direct local strikes. | [Drills](../src/league.js), [acceptance tests](../tests/first-bell.test.js), [browser test](../tests/browser/first-bell.spec.js) |

A jumping grab spends 16 stamina beyond the jump cost, commits to a line and can miss. A clean link begins a paired lift with zero damage until landing. The defender can block before contact, dodge across the line or press Grab at lift ages 5–12. Mounted attacks spend four stamina per high strike or five per body hook. Blocking cancels the uncommitted sequence. Hold Guard and tap Grab in the next 15 ticks to bridge. A roll during the pounce and a break between blows still work. The blood setting controls facial marks and red spray. Reduced motion suppresses moving spray and camera jolts.

## The next production passes

Each row describes work still to do. The targets below are proposed acceptance criteria. Retain a failed clip, card seed, build, fighter IDs, options, tick range, commands and device details for each defect.

| Order and owner | Work and dependencies | Acceptance test |
| --- | --- | --- |
| 1 · Gameplay and user research | Run the first-minute test below on the same machines against rules 30 and 31. Trace press, sample, accept, launch, first moving pose, contact, audio and return to control. Identify the hard Gil opening, the short Shovel Hook and premature knockdowns before adjusting damage. | At least 10 of 12 first-time players land an intentional hit in ten seconds. At least 9 can explain a miss and defend on the next exchange. Publish failures by device. |
| 2 · Combat engineering | Add moving targets to the roster fixtures. Exercise diagonal input, circling, a stopped retreat, a corner, each rope and a damaged leg. Record hand, boot, planted sole and swept target geometry every tick. Model true hurt surfaces for head, ribs, hips and calves. | Zero damage through a retreat or solid obstacle in the scripted negatives. No limb scaling. At least 95% of clean strike surfaces within 30 mm at first contact in the captured test set. Preserve the legacy replay hashes. |
| 3 · Wrestling and counterplay | Connect the paired branches below. Build reversible entry, weight transfer, counter and exit for each. Add an on-screen guide tied to legal ticks with the player's bindings. | Both seats can initiate, defeat and reverse each branch. A charged counter on the boundary wins once. No soft lock, duplicate hit or chained attack after release, interruption or disconnect. |
| 4 · Performance capture and characters | Start with one short and one tall original adult athlete. Acquire cleared reference and synchronized two-person capture. Record graded force, fatigue, open-hand bracing, fingertip curl and asymmetric falls. Author facial muscle shapes, hair clumps, cloth contact and independent boots. Retarget by limb length and check contact after retargeting. | Review a matched real reference and gameplay shot at normal speed and quarter speed from three angles. Publish blind ratings. Under a loaded foot, drift below 20 mm across the planted interval. No head or shoulder passing through a solid deck. |
| 5 · Arena, audience and sound | Replace visible repeating spectator silhouettes and poster walls with tiered groups, independent reactions, hands and signs. Fit lens, light ratios and exposure to reference for all five venues. Record separate cloth, glove, breath, rope, canvas, rail and room responses. | A silent reviewer identifies high, body, leg, block, miss and slam in at least 90% of randomized clips. No cue depends on blood, sound or shake. Two clean contacts produce two sounds. Check peak crowd and low-motion modes. |
| 6 · CPU and spectator channel | Give rivals imperfect observations, recognizable preferences, stamina plans and exploitable habits. Score repetitions by actual contact, setup and ending family. Compare challenger policies on held-out seeds, log losses and preserve a known good strategy. | Run at least 1,000 seeded bouts and a 24-hour viewer soak. No frozen pair or empty channel. Log repeats and deficits by fighter, venue and format. A viewer replay reproduces the same finish after reconnect. No automatic change to ranked rules. |
| 7 · Client, network and release | Profile the paired scene on desktop, integrated graphics, iPhone and Android. Run two real clients with jitter, packet gaps and a controller unplug. Separate render quality from simulation time. Check static asset hashes, mixed-version clients, Worker rules and rollback. | Target p95 frame time under 20 ms on the reference desktop and 33 ms on the reference phone. Record the actual hardware. Zero stale actions after disconnect and no friendly targeting. Validate client and Worker revision together before opening rooms. |

### Three exchanges worth building next

**The False Finish.** A wrestler goes for a cover, the defender turns a shoulder at two and the attacker chooses whether to post a hand, chase the wrist or back off. A hurried second cover can be rolled through. The camera holds both shoulders and the referee’s palm through the count. The front row rises on two. A near fall produces an audible intake of breath before the response.

**The Rope Switch.** A player sells a running strike, brakes on the rope and can spring back, slip outside or turn a chasing grab into a counter. Rope deflection changes the return path. The opponent sees the planted boot before committing. A missed catch leaves both athletes recovering on different sides. Author a distinct recovery for a crowded corner.

**The Last Lift.** A damaged leg changes the lift before the release. The attacker can set the other wrestler down, rotate into a lower throw or risk a slower overhead finish. The defender can shift weight during the gather. A missed footing turns the landing into a scramble with both players choosing the next position. The audience responds to the saved balance before the impact.

### Human review protocol

Use 12 new players, four each on keyboard, controller and touch, plus four returning players. Alternate build order. Give the objective without the inputs on the first attempt. Record time to a deliberate hit, a defended exchange, a successful recovery, a grounded continuation and an intentional finish. Count wrong contextual actions and ask what the player expected the button to do. Repeat once after the matching drill. Have both players swap seats, including one reduced-motion and blood-disabled round. Capture opt-in video with an external high-speed camera for physical input-to-display latency. Browser submission time excludes the device and display.

For the visual target, compare short anonymized matching-camera clips of licensed live performances and the game. Separate realism, readability, responsiveness and desire to play again. Log which frame exposed the illusion and why. One flattering still or a high simulation pass rate cannot establish photorealism or fun.

### Release decision

Use automated acceptance for the initial testing release. Reserve any claim of human playability or realism for the human review above. Run the [acceptance checklist](evidence/0.32.0-validation.md) and [release procedure](operations.md). On a release, pair the client and room authority, confirm the deployed commit and rules, then test a fresh session and an existing recording. If results diverge, restore the last verified client and Worker together and preserve new-version tapes for a compatible build.

### Live Wire follow-through

Rules 35 brings the ordinary Punch, Kick and Grab buttons into the next exchange. The authority owns advances, contact strength, rope load, return timing and style endings. A new card stores its opening in match options. The camera and pre-bell idle movement run on the client. See [playable openings and controls](../README.md#live-wire--0360--rules-35).

The evidence above is specific to the initial First Bell build. Later releases used production packaging and deployment verification at the owner's request. Human review and visual evaluation remain open.

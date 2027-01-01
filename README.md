# Front Royal Wrestling Federation · Ringfall II

## Project Renaissance · engineering candidate

The [Renaissance guide](docs/renaissance/README.md) covers the current combat and room checks, GPU Arena and Film Studio, paired synthetic Motion Lab, offline learning and the private evidence desk. See the [execution ledger](docs/renaissance/EXECUTION-LEDGER.md) for exact source and qualification status. Michael retains deployment control.

## Current state — December 29, 2026

- **Production is the owner's own deploy.** Production version `e29baa62` at 100% (deployment `cafdd238`, December 29, 2026, 17:59:47Z) was deployed by Michael himself; Michael deploys FRWF2 himself, through his own route. Its source correspondence to `ea6db56d` is inferred from timing in the estate deployment-currency record, not byte-proven. Package 0.5.3 / rules 39.
- **`/motion` is fixed live.** `/motion` now redirects to the Motion Lab (route commits `b534ab9f` and `3ec0d1a0` are in the production source's ancestry); the Motion Lab's real address is `/motion-lab`. An estate record verified the fix live on production versions `0aff5080` / `f667f6d2` (v0.5.3). This supersedes the earlier record of `/motion` as a dead address.
- **Main has advanced past production.** Work merged to main after that deploy — including the Final Polish line and the December 29–30 evidence and verification commits (gameplay-evidence authority-tick work, A01 journal continuity and settlement, Render Lab cleanup retention, and highlight-capture finalization fixes, per their commit messages) — is on main only and is not live until Michael deploys it.
- **Combat status, stated plainly.** The in-game combat loop is integrated. There is no `?combat=1` game mode (that flag gates only `tools/move-atlas.html`), Change 3 is absent, and browser-level gameplay verification remains open. These are open items, not completed work.
- **Health.** The estate error audit of December 29, 2026 found FRWF2 clean: 0 error-level events in 24 hours.
- FRWF2 sits outside the estate sequencing gate's deploy mechanics (the owner's own deploy route above); it is a game project, not a Vanagon service.


## Current program — full-scope engineering

Package 0.5.3, rules 39. On December 26 Michael authorized the entire development roadmap, including Cloudflare infrastructure and experimental AI evaluation. The original stabilization milestone remains independently gated. [Current state](docs/CURRENT-STATE.md) · [Cloudflare headroom and nested audit](docs/CLOUDFLARE-HEADROOM.md) · [Player-informed AI refinement and scheduling](docs/AI-REFINEMENT-AND-SCHEDULING.md) · [Qualification](docs/TESTING.md). The new offline tooling is implemented; the integrated runtime still requires full qualification. Earlier release and feature-freeze notes below are historical; they do not assert the current candidate is qualified.

## Fast match entry and adrenaline

The current source puts **Play now** and **Play with friends** first, with the full roster, modes and setup available under **Customize match**. The King and Queen selection cards use the owner's supplied photographs. [Fast play and adrenaline](docs/FAST-PLAY-AND-ADRENALINE.md) describes the routes, compatibility and tuning.

New matches can award one wrestler a seeded adrenaline boost when their health is at most 25%, fatigue is at least 75%, and an opponent has at least 50% health. The default is 10 seconds of fatigue immunity, once across the match. Tune or disable it under **Controls → Adrenaline boost · match rules**. [The batch receipt](docs/evidence/fast-play-adrenaline-2026-12-24.md) distinguishes source verification from deployment and the remaining stabilization gates.

## Worldwide combat research and future customization

[Global combat research atlas](docs/research/combat-atlas/README.md) · [Searchable offline viewer](docs/research/combat-atlas/index.html) · [668-candidate move index](docs/research/combat-atlas/index.csv) · [Semantic gap ledger](docs/research/combat-atlas/semantic-review.csv) · [53 style research packs and 12 fictional fighter archetypes](docs/research/combat-atlas/style-packs.json) · [Extensible moves, characters and arenas](docs/COMBAT-EXTENSIBILITY.md).

![Research atlas sample: one candidate across 40 arena and body-pair scenarios](docs/research/combat-atlas/preview.svg)

The repository contains 26,720 individually identified schematic stick-figure scenario panels across 67 SVG sheets, 19 combat categories, 8 arena representations and 5 ordered body pairings. These are research references, not technique-specific authored motion or actual gameplay. The comparison against 539 existing registry entries distinguishes nine exact name references, 318 related-family candidates and 341 unresolved semantic gaps. No unapproved moves or customization mechanics were added to the live runtime. Open the [paired motion viewer](docs/research/combat-atlas/motion.html) from a full checkout to compare 100 fitted command runs with the archive. The [route audit](docs/research/combat-atlas/route-audit.csv) keeps tested comparisons separate from the 32 disputed catalog entries.

[Adaptive move packs, character sizing and custom arena architecture](docs/ADAPTIVE-COMBAT-CONTENT.md). Design only; existing feature freeze remains binding.

## The expanded FRWF2 vision: cinematic combat simulation platform

FRWF2 is the flagship of a proposed reusable combat simulation technology: original human performance capture, photoreal interactive fighting, living arenas and open worlds, deep melee and aerial traversal, fair AI, authoritative multiplayer and an optional virtual AR experience. The goal is to exceed the best comparable melee experiences, including GTA VI, in independently measured combat quality—not an assertion of present superiority.

[Expanded platform charter](docs/COMBAT-SIMULATION-PLATFORM.md) · [Cinematic quality bar](docs/CINEMATIC-QUALITY-BAR.md) · [Complete fighting-category strategy](docs/COMBAT-REPERTOIRE-STRATEGY.md) · [Living world and aerial/climbing](docs/LIVING-WORLD-AND-TRAVERSAL.md) · [Spatial AR](docs/SPATIAL-AR-ARCHITECTURE.md) · [Eight supplemental architecture PNGs](docs/architecture/platform/README.md).

![Proposed portable combat simulation architecture](docs/architecture/platform/png/A0-combat-platform.png)

![Proposed cinematic realism acceptance architecture](docs/architecture/platform/png/A1-cinematic-realism.png)

Existing 0.5.1 feature freeze remains binding. The SDK and AR are gated platform proposals beyond the core flagship; the conditional six-month 1.0 target is not a guarantee of all future capabilities.

## Future-state engineering atlas

[Full gameplay and technology recommendations](docs/FUTURE-STATE-RECOMMENDATIONS.md) · [21-phase PNG architecture atlas](docs/architecture/README.md) · [Offline interactive gallery](docs/architecture/index.html) · [Regeneration and integrity tools](tools/README.md).

![Proposed responsive combat and authority architecture](docs/architecture/png/01-combat-input.png)

![Proposed 3D rendering and performance architecture](docs/architecture/png/04-rendering-3d.png)

These are future-state recommendations, not shipped capabilities. The gallery, machine-readable specification, deterministic PNG generator and SHA-256 manifest demonstrate the artifact-driven engineering workflow. The current feature freeze remains binding.

## Current development: feature freeze and 1.0

**Existing gameplay first.** [Documentation hub](docs/README.md) · [Current status / gaps](docs/CURRENT-STATE.md) · [26-week execution roadmap](docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md) · [Architecture](docs/ARCHITECTURE.md) · [Cloudflare diagrams](docs/CLOUDFLARE-ARCHITECTURE.md) · [Playwright and acceptance](docs/TESTING.md) · [Move coverage](docs/GAMEPLAY-COVERAGE.md) · [FRWF mocap and photography](docs/FRWF-CAPTURE-PRODUCTION.md) · [Visual review](docs/VISUAL-REVIEW.md) · [Contributing](CONTRIBUTING.md).

![Existing Ringfall II match desk](docs/media/match-desk.jpg)

Open the [per-move review library](docs/evidence/quality.html) from a full checkout. Current package 0.5.3 / rules 39; the existing 0.5.1 stabilization scope remains binding; this is not verified live deployment or 1.0 visual quality. New features deferred until existing gameplay is qualified and owner approves. Earlier versioned guide is retained below.

**Unleashed development:** [current changes, gates and remaining work](docs/UNLEASHED-IMPLEMENTATION.md).

[Play Ringfall II](https://frwf2.ja1.io/) · [Compare the inverted lift](https://plathorm-frwf-2.phear.workers.dev/motion-lab?example=lift) · [Motion science and screenshots](docs/evidence/motion-science/README.md) · [Play the Motion Lab](https://frwf2.ja1.io/motion-lab) · [Watch the continuous show](https://frwf2.ja1.io/exhibition.html) · [Screenshot repair and execution plan](docs/combat-repair-plan.md) · [Check the live build](https://frwf2.ja1.io/api/release)

## Contact Repair · 0.5.1 · rules 39

[Current controls](docs/controls.md) · [Film room and Surge](#film-room-and-surge) · [Validation and remaining limits](docs/evidence/0.5.1-validation.md)

[Start a royal match](https://frwf2.ja1.io/?quick=royal) with the fictional King and Queen of England. Centre the stick and press **K** or tap **Kick** at the bell. With assist on, the wrestler runs into range. The opponent can still block or clash. These links open the live build. [Check its version](https://frwf2.ja1.io/api/release) before comparing it with this release.

**Keyboard defaults** are J Punch, K Kick, L Grab, I Guard, E Action, Space Jump/Pin, H Headbutt, U Fly and Y Throw. Existing custom assignments keep their actions. Touch has six primary buttons and extra moves under More. In a grip, Punch and Kick stay strikes. Use Action or Throw to release. Only the named release window changes Punch and Kick to Sling and Drive.

**Kick interrupted** means a faster strike caught you before contact. Guard and counter on the next opening. Each press has its own receipt. Repeated attacks keep separate start times in online play. A receipt can tell you that an attack started. The combat event tells you whether it landed. This revision also adjusts guards, lifts, covers and the way limbs respond to impact.

## Film room and Surge

- **Opening strike.** In local Rush or Royal singles, the assist works for a neutral Punch, Kick, Smack or Kung kick at the opening bell. Tap Punch or Kick during the entrance to go straight to the move. Keyboard and controller presses also carry through. Steering, Guard or explicit Run keeps footwork manual. Once the clock starts, use [Run + Action](docs/ultra.md#play-surge) for Surge.
- **Get back up.** [Watch Chad recover](https://frwf2.ja1.io/?film=recovery&frame=129&angle=side). Step back once for the last crawling pose. Step forward to see the planted hand release as he brings his feet under him. During a match, steer while down and press Action to get up.
- **Trade punches.** [See both punches connect](https://frwf2.ja1.io/?film=trade&frame=9&angle=reverse). Choose **Impact** to return to the contact tick from any angle. Auto playback eases into and out of slow motion.
- **Frame links.** [Inspect the airborne kick from behind at frame 46](https://frwf2.ja1.io/?film=surge&frame=46&angle=reverse). Choose **Copy frame link** to pause a built-in shot and share its tick and camera. If clipboard access is blocked, copy the selected URL. Local graphics settings still apply. Personal replays stay local.
- **Contact.** [Open Blood flow at frame 74](https://frwf2.ja1.io/?film=wear&frame=74&angle=side) with blood and motion enabled. Step back to the hits at ticks 35 and 61, then return to 74. Check the overlapping drops and spectator reactions. Seeking stays silent. Auto, Side, Reverse and High frame both heads for standing facial strikes. Tight favours the contact point.
- **Sound.** Use the speaker in the match or open More on compact screens. [Impact volume](docs/ultra.md#tune-the-presentation) sets hits and their reflections from 0% to 160%, starting at 110%. Music and crowd levels stay independent.
- **Audience and hair.** Watch for the front row flinching at a crash and rival sections reacting differently to an escape. Long locks, ribbons and their shadows bend around two approximate body shapes and spread at the deck. Limbs and props can still intersect the hair.

Both corners can use the full roster. The [Block Party guide](docs/ultra.md) covers local tuning, the original nine of eleven shots and [saving a matchup](docs/ultra.md#save-an-opening).

## Compatibility and remaining work

The [source review](docs/branch-review.md) tracks main through [`75a5a692`](https://github.com/mbarbine/plathorm-FRWF-2/commit/75a5a69279adc0535ffa30df0b7cf814a897bfd6) alongside the rules 39 repair. Public rules 30–38 keep their own simulation, packet and rendering code. The rules 38 archive reproduces [Block Party `05cb6b72`](https://github.com/mbarbine/plathorm-FRWF-2/commit/05cb6b72ca224acf25be5a36b9a68ca2b68337c7). [Breakneck](docs/breakneck.md) used the same rules number with different behavior. See the [historical reports](docs/evidence/0.5.0-source-attribution.md) for the scope of earlier results.

The [repair plan](docs/combat-repair-plan.md) tracks eleven defect screenshots, 54 findings, ten phases and six visual references. Physical GPU testing and human review of contact, faces, materials, lighting and audience movement remain open. Voiceover is outside this release.

## Earlier published controls and release context

The following versioned sections preserve earlier releases. The [current rules 39 guide](docs/controls.md) governs the candidate when an older tie, shortcut or release instruction differs.

## Full Contact · 0.38.0 · rules 37

[Play Chad vs Mondo backstage](https://frwf2.ja1.io/?wild=levels&cam=live) · [Practice ten kicks](https://frwf2.ja1.io/?mode=training&drill=ten)

In **Change Levels**, close the gap and release the stick. Tap **Kick**, **K** or **B**. The button shows the next target. Neutral kicks look for a missing leg, body or head hit in that order. A block or dodge still stops the score. Twelve hits can lose to three if those three land at different levels.

| Situation | Control | Result |
| --- | --- | --- |
| Standing, walking | Down + Kick, Right + Kick, Up + Kick | Calf, body, high kick |
| Short on stamina | Kick | A cheaper kick when affordable. Below six stamina, recover first. |
| Front tie | Punch or Kick | One hand strike or knee per press, up to five |
| Finish the tie | Grab or Slam | Throw or directional slam |
| Committed Slam | Punch or Kick | Sling or Drive |
| Rival down | Kick or Guard + Kick | Leg drop or head plunge |

Chad wears his white vest and uses a feathered facial projection from his roster photo. Mondo wears his green mask, folded striped wrap and mushroom tie-dye shirt. These are fitted changes to the existing bodies. Custom creations keep their own gear.

This section records the published Full Contact controls. The candidate keeps its level-kick targeting and gear; the current defaults above also provide explicit Action/Throw/Slam release controls and per-press receipts.

## Breakfall · 0.37.0 · rules 36

[Start in close](https://frwf2.ja1.io/?quick=pocket&cam=live) · [Sling](https://frwf2.ja1.io/?gym=sling&cam=live) · [Drive into senton](https://frwf2.ja1.io/?gym=drive&cam=live) · [Escape and counter](https://frwf2.ja1.io/?gym=breakfall&cam=live)

**In singles, press N in reach, then choose how to release.** The direction held at N chooses the base slam. During the grip or the first 46% of the lift, the first neutral Punch or Kick sets its release. The same buttons work on a controller and on screen.

| Choice | Effect |
| --- | --- |
| N alone | Keep the ordinary throw and its existing counters. |
| N then J / A | Sling adds up to 0.48 m of reach and a sideways swing. A successful landing gains 9 extra hype. |
| N then K / B | Drive lands closer with a stronger impact. Tap U during the last quarter second to request a senton. |
| Defending | Match the highlighted Punch or Kick before the timer expires. The first choice counts. Escape to your feet and counter while the rival is still off balance. |

The optional releases apply to the eight directional slams and other supported front throws. Separate carry, rear-grip, signature and aerial-catch sequences keep their own rules. The defender can still challenge the initial grip. A successful Breakfall cancels impact, damage, knockdown, landing credit and any queued ground follow-up. The opponent recovers in 30 ticks and the defender in 10. The CPU makes a seeded, independent guess. A missed attack or a blocked approach can interrupt a sequence.

## Live Wire · 0.36.0 · rules 35

[Start at the ropes](https://frwf2.ja1.io/?quick=rail&cam=live) · [Fight out of trouble](https://frwf2.ja1.io/?quick=back&cam=live) · [Start a step apart](https://frwf2.ja1.io/?quick=space&cam=live) · [Rope reversal in Open Gym](https://frwf2.ja1.io/?gym=livewire)

Quick match changes the distance and starting position on each new card. The two rope links put you in FRWF Arena. The live camera link temporarily selects Auto. Fixed camera preferences and reduced motion are still available.

* Tap Punch or Kick from a step outside range for a committed flying attack. A sidestep can make it miss. Approach or back away to change the distance.
* Land three clean neutral hits up close. Existing recipes take priority. The other endings depend on your style and stamina. Try [Capoeira's K K K](https://frwf2.ja1.io/?gym=turbine) or [Prison brawl's J K J](https://frwf2.ja1.io/?gym=blackout).
* In singles, drive a rival into the ropes. Cover the return or try to grab them first. If your own back hits the ropes, press J or K during compression to launch back, or brace with Guard.
* Enter J K L to queue a Grab behind a punch and kick. In a string of repeated punches or kicks, H, V, B, U, M or N replaces two or more identical waiting punches or kicks. A single waiting strike and mixed strings keep their order. Guard still cancels the string.
* The Auto camera drops toward the exchange. Look for the step that catches a hard hit, the shift in the trailing boot at speed, the ringside boards, elbow pads and individual nameplates.

## Wild Card · 0.35.0 · rules 34

[Play Wild Card](https://frwf2.ja1.io/?wild=1) · [Skywheel](https://frwf2.ja1.io/?gym=skywheel) · [Cathedral Heel](https://frwf2.ja1.io/?gym=cathedral) · [Catch a flying rival](https://frwf2.ja1.io/?gym=net) · [Blue Ridge Senton](https://frwf2.ja1.io/?gym=senton)

**Wild Card** keeps your chosen wrestler, gear, difficulty and style. The next card changes the venue and win condition and avoids your last three opponents when there are enough unlocked rivals. Quick match also rolls a rival style, from a kick specialist to a grappler. Choose **Next Wild Card** from Pause or the result screen.

The first player to meet the objective wins. Regular finishes still count. Air Show requires three aerial hits. Throwdown requires two different throws. Change Levels requires clean head, body and leg strikes. Showtime requires six different moves. Hard Landing requires four knockdowns. Blocks and misses earn no hit credit. A simultaneous tie goes to the next point.

**Fly** uses U, the on-screen Fly button or controller Start. Hold a direction at the instant you tap. Neutral chooses from affordable moves and avoids the last two where possible.

| Direction | Move |
| --- | --- |
| Up | Skywheel, a spinning heel kick |
| Down | Low Orbit, a sweeping kick |
| Left | Overcast Elbow |
| Right | Split Decision, a two-boot dropkick |
| Either upper diagonal | Cathedral Heel, a somersault kick |
| Either lower diagonal | Butterfly, a sideways kick |
| Beside a fallen rival | Blue Ridge Senton |

**Air catch** requires a timed parry. Tap Guard just before an eligible aerial connects, then press Slam within 16 ticks. Neutral gives Crater Drop, Up gives Eagle Arch and Left gives Riptide. The catch still needs stamina and a clear route. Open Gym lets you watch the counter, change speed, then take over against the same launch.

## Riot Act · 0.34.0 · rules 33

[Play Riot Act](https://frwf2.ja1.io/?gym=riot) · [Cutter into head plunge](https://frwf2.ja1.io/?gym=fallout) · [Powerbomb from the floor](https://frwf2.ja1.io/?gym=pickup)

**Try L → B → H → V → Down + N.** Grab first. In the tie, chain a collar slap, a headbutt and a rising knee into Crater Drop. Every beat requires a press. A block can stop the sequence, and the opponent can escape the grip. The final quarter second of a throw accepts a fresh follow-up. Guard cancels it.

| Position | V | B | N | M | H |
| --- | --- | --- | --- | --- | --- |
| Standing | Kung kick | Smack | Slam | Drag | Headbutt |
| Front grip | Switch knee | Collar slap | Slam | Steer drag | Collar-lock headbutt |
| Rear control | Nelson slam | German suplex | Olympic slam | — | — |
| Rising jump | Air kick | Air strike | Flying catch | — | — |
| Opponent down | Leg drop | Mount | Lift into powerbomb | Hair drag or apron pull | Head plunge |
| Mounted | Body | Head | — | — | — |
| Carry | Running powerslam | Powerbomb | Press slam | Side toss | Driver |

The named buttons change with the position. The mounted sequence B → V → B hits head, body, head. A new grounded pickup needs a nearby target and 12 stamina. During the carry you can steer, change the throw or cancel the booked release with Dodge. The rider can escape before release. Riot Act introduced 35 Open Gym sequences; the current catalogue contains 50, including Fly, rope reversals and Breakfall.

## Roughhouse · 0.33.0 · rules 32

[Drag into Crater Drop](https://frwf2.ja1.io/?gym=slam) · [Smack into kung kick](https://frwf2.ja1.io/?gym=switchback) · [Hardline headbutt](https://frwf2.ja1.io/?gym=hardline) · [Ten kicks](https://frwf2.ja1.io/?gym=ten) · [Cutter to mount](https://frwf2.ja1.io/?gym=thunder)

Start a Quick match. The first press starts the action. On a phone use the named buttons. A custom keyboard binding keeps priority. On the controller press the bumper before the direction and release it after the move.

| Move | Keyboard | Controller | What to try |
| --- | --- | --- | --- |
| Kung kick | V | RB + D-pad Up | Hold Up for Crane Snap, Right for Jade Piston, Left for Halo Crescent or Down for Vine Sweep |
| Smack | B | RB + D-pad Left | Chain into V or H while in reach |
| Slam | N | RB + D-pad Down | One tap books the grip and release. The opponent can counter |
| Drag | M | RB + D-pad Right | Steer a standing tie, then tap N. At the mat use M near the head or from outside at the apron |
| Headbutt | H | D-pad Up | Open from close range |

Use the stick, arrows or WASD with N to choose a throw. Centering the stick varies the release while avoiding the last two throws.

| ↖ Full Circuit | ↑ Eagle Arch | ↗ Freight Elevator |
| --- | --- | --- |
| ← Turntable | N · vary | → Riptide |
| ↙ Overpass | ↓ Crater Drop | ↘ Falls Cutter |

**Open Gym** runs 32 input sequences against a partner using the game clock. Choose Watch, cycle 1×, 0.5× or 0.25×, then press Your turn to repeat the setup. An attack during a demo also restarts it under your control. Reset restages the pair. Gym results do not count toward your record. Outside the gym, stamina, misses, counters and knockdowns still limit a string.

## Context shortcuts

**Start a Quick match and press 2 for a wheel kick.** The move strip changes with your position. On a phone tap **More**. On a controller the first three shortcuts use D-pad Left, Down and Right. Up remains Headbutt. Remapped number keys retain their bindings. Each shortcut sends one normal input, so timing, stamina, counters and distance still matter.

| Situation | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- |
| Standing | Uppercut | Wheel kick | Jumping knee | Sweep |
| Holding Guard | Chop | Heel drop | Spinning back kick | Inside reap |
| Airborne, early in a jump | Blue Ridge Cutter | Mill Wheel | Switchblade Toss | Quarry Drop |
| Fresh front grip | Inside strike | Knee | Lift | Throw |
| Front grip with Guard | Arm drag | Takedown | Lift | Release hold |
| Opponent down and in reach | Elbow drop | Leg drop | Head plunge | Mount |
| Mounted | Head shot | Body hook | Cancel pending taps | — |

**Try a chain.** Jump, then tap 1. When the opponent lands and the strip switches to the mat, press 4. Tap 1, 2, 1 for Thunder Roll or 2, 1, 2 for Rib Rattler. Blocking, escape and reversal can break the sequence. On your feet, watch the highlighted Punch or Kick after a confirmed hit. Keep the stick centered to follow the named combo.

**Retained presentation.** Each discipline now has its own guard, shoulder movement and free-hand animation. Hits travel through the head, torso or supporting leg, followed by a protective motion and recovery. Auto camera tracks high and low strikes, heavy exchanges get a rim light, and the canvas carries twelve different patterns. Reduced motion disables camera accents and supported controller rumble. Turn off blood to hide marks. The linked measurements cover First Bell, before this presentation update.

## First Bell exchanges retained

[Ten kicks](https://frwf2.ja1.io/?mode=training&drill=ten) · [Hardline headbutt](https://frwf2.ja1.io/?mode=training&drill=hardline) · [Flying catch](https://frwf2.ja1.io/?mode=training&drill=skycatch) · [Mount rush](https://frwf2.ja1.io/?mode=training&drill=thunder)

Choose **Your fighting style** for a local singles, brawl, tag or battle royal. Compare **Punch, Kick, Punch** on Kung fu, Capoeira, Jiu-jitsu and Prison brawl with the same wrestler. This changes the neutral strike and throw selection. Leave it on **Wrestler’s mix** for the original fighter preferences. A deliberate direction or a confirmed combo can override the choice.

**Press H, D-pad Up or Headbutt** when standing in reach. Guard + Grab still works. Tap Kick ten times in the Ten kicks drill. The number on a button shows recent presses. The coach shows queued strikes. The drill counts the partner’s actual blocks. In a fight a counter, loss of stamina, knockdown, new target or Guard can stop the chain. A held key never generates automatic blows.

**Quick match now opens in reach.** The clock waits for you. Tap **J, J, K** on the keyboard, **A, A, B** on a controller or **Punch, Punch, Kick** on screen. Leave the stick centered for assistance. Use a firm direction for a called strike. Use Guard to abandon a standing sequence. Normal Start keeps the full walk-in.

| Try this | Keyboard | Pad | What happens |
| --- | --- | --- | --- |
| Hardline headbutt | H | D-pad Up | A close standing hit. Can be blocked and can miss. |
| Flying catch | Space, then L | RT, then X | Jump then Grab. Hold toward for Quarry Drop, go across for Mill Wheel or Switchblade Toss, or release direction for Blue Ridge Cutter. |
| Stop the catch | I, Q or L | RB, LB or X | Guard before contact, Dodge across the line or tap Grab early in the lift. |
| Attack a fall | J, K or I + K | A, B or RB + B | Elbow drop, leg drop or head plunge. Tap during a fall to queue a landing in a two-person match. |
| Mount rush | I + J, release I | RB + A, release RB | Tap Punch, Kick, Punch for Thunder Roll or Kick, Punch, Kick for Rib Rattler. A block clears future taps. |
| Escape on the mat | I + L after blocking | RB + X after blocking | Bridge out. An early Dodge can also spoil the pounce. |

Try **Flying catch** and **Mount rush** in Training camp. Turn on frame stats to see the time from a direct or buffered local strike press to submission of its first moving pose. This omits controller polling before capture, GPU completion and display scanout. The default pace is now 1×. Existing saved speeds are respected.

[Combat review and production plan](docs/first-bell.md) · [Measured results and limitations](docs/evidence/0.32.0-validation.md)

## Core fighting controls

**Follow Through** gives you one more step when a rival retreats. Open [Follow through](https://frwf2.ja1.io/?mode=training&drill=pursuit). Tap **Action**, release it, then tap again when **Pursue** appears. Use **E** on a keyboard or **Y** on a standard controller. The practice partner backs away and the wind-up slows briefly. One tap falls short in this drill.

In a match, stand close with at least 75 hype. The second tap costs four extra stamina and commits you to the original line. Save it if your opponent stands still. When defending, watch the timer on Guard. A sidestep, guard, dodge or reversal can spoil the finish. When answering a block or a miss, a neutral strike now favors a move that can arrive before the opening closes.

**Assisted fighting.** Leave the stick neutral when pressing Punch or Kick for a legal choice based on range, available space and the visible exchange. Crossfire commits a short step; a light angle nudges the choice and a firm direction calls your own move. Running, jumping and booked combinations retain their controls. Aftershock rewards three clean standing hits that change level each time, with no more than 1.25 seconds between hits; a miss, block or counter ends the run. The third contact adds recoil and six hype, or ten in Brawl. Each press remains defendable.

**Watch for gold.** After a plain block or an opponent’s missed strike, release Guard and answer quickly. Land a standing strike within 26 ticks (about 0.43 seconds) to earn a Riposte. It adds recoil and four hype, seven in Brawl. The step commits when you attack. Your opponent can still move clear. A well-timed parry or weave keeps its own return.

**Take the mount.** Open [On the mat](https://frwf2.ja1.io/?mode=training&drill=mat) and press Guard + Punch. After the pounce, choose Punch for the head or Kick for a body hook. Press once per beat. Defending in a match, block a landing or strike, keep Guard held and tap Grab within a quarter second to bridge out. Keep nine stamina in reserve.

Inside a grip, Punch or Kick selects a short strike; neutral inputs can use guard and stamina to choose its form. Action or Throw releases. Brawl opponents pursue more late ground exchanges. These Aftershock features from 0.28 remain in the repair.

**Try this in ordinary singles.** Close the distance and tap Punch five times. Watch each accepted attack and the remaining P marks. Repeat while recovering, then inside a secured grip. Punch remains a hand strike; Kick remains a knee or leg attack. Action or Throw commits to the release. A miss costs recovery. Guard can stop a standing sequence, and an opponent can interrupt it. A press receipt distinguishes a queued attack from a refusal or cancellation; accepted presses do not guarantee hits.

## Start with one exchange

1. Try [Air time](https://frwf2.ja1.io/?mode=training&drill=airborne). Jump, tap Punch while airborne, then try Jump followed by Kick. Steer across your opponent for a turning attack.
2. In [Inside three](https://frwf2.ja1.io/?mode=training&drill=inside), Grab, then press Punch or Kick. After three clean contacts, use Action or Throw for the chain finish. Training uses the live control grammar.
3. In [Beat the count](https://frwf2.ja1.io/?mode=training&drill=breakout), release and tap again to fill the escape meter. A tap on green adds progress. Holding a button supplies one press.
4. Open **Controls → Paced escapes**. In [Break the clutch](https://frwf2.ja1.io/?mode=training&drill=clutch), tap when the prompt changes to **Tap now**. Release before trying again. A green beat can earn an extra step.
5. Return to the desk for **Quick match** or **Play daily**. In a match your opponent can move out of range, turn a block into a counter or roll out of a landing. The drills simplify selected choices and timing.

## Controls

These are candidate 0.5.1 defaults. Full device qualification remains pending; see the [current control contract](docs/controls.md).

| Intent | Default keyboard | Standard controller | Touch |
| --- | --- | --- | --- |
| Move and run | WASD or arrows, hold Shift | Left stick, hold L3 | Drag stick to the edge to run |
| Punch / Kick / Grab | J / K / L | A / B / X | Punch / Kick / Grab |
| Guard or modify | Hold I | Hold RB | Hold Guard, use a second thumb or slide to the attack |
| Action | E | Y | Action, changes with position |
| Jump / Pin | Space | RT | Jump / Pin |
| Headbutt / explicit Throw | H / Y | D-pad Up; RB + X for a standing headbutt; Action throws from a grip | More → Headbutt / Throw |
| Fly | U | Start | More → Fly |
| Dodge / Corner | Q / R | LB / LT | More → Dodge / Corner |
| Lift or set down gear / Taunt | F / T | R3 / View | More → Gear / Taunt |
| Pause a local bout | Esc | On-screen pause | Pause |

Open **Move list** at the desk for combinations and **Controls** for settings. Controls below refer to action names so they also work after rebinding.

### Strike, run and defend

- **Tap without steering** for a contextual hand or leg attack. Distance, movement, guard, fatigue, previous hits and the wrestler’s style influence the selection. A new press requests each link. Deliberate direction, special positions and confirmed combinations can take priority. At a settled opening, left or right plus Punch calls a hook. [Practice timing](https://frwf2.ja1.io/?mode=training&drill=timing).
- **Run toward the opponent** before pressing Punch for a line, uppercut or forearm. Kick can produce a knee, dropkick or sweep. Grab can drive through a target. Guard brakes the run. [Running practice](https://frwf2.ja1.io/?mode=training&drill=runway) teaches the basic entries.
- **Jump during a run** for a press if a target stays in range. Press Punch or Kick before the automatic launch at tick 16 to change it to a Meteor Punch or Jetstream Boot. From an ordinary jump, try Guard or lateral input for a Comet Hook or Orbit Kick.
- **Block early** by holding Guard. Tap it just before impact for a [parry](https://frwf2.ja1.io/?mode=training&drill=parry). Reply with Punch, Kick or Grab. A clean airborne parry rewards stamina and hype. Try [Dodge across the attack](https://frwf2.ja1.io/?mode=training&drill=weave) to open a different return.

In a live match, start Guard while steering across an incoming strike for a timed sidestep. You need stamina and room. Time Guard while steering down or away for a low check. Repeated passive blocks cost balance and can leave you open.

### Wrestle for control

| Situation | What to do |
| --- | --- |
| Front tie | Grab at close range. Steer to turn both wrestlers. Punch strikes inside; Kick drives a knee. Action or Throw releases; Guard + Action or Throw trips, with an arm drag when steering across the opponent. Grab releases your own tie. The defender can hold Guard to slow travel. |
| Defending a tie | Tap repeatedly to get out. Guard + Grab can reverse a fresh grip with enough stamina. After blocking an inside strike, Grab breaks the tie for the next 16 ticks. Guard + Grab can take rear control. |
| Rear control | [Switch behind](https://frwf2.ja1.io/?mode=training&drill=switch) with Dodge. Punch and Kick remain inside strikes. Throw uses a German suplex on a neutral or retreating stick, a full nelson slam toward the opponent, or an Olympic slam across them. Guard + Action starts an eligible clutch; press Action on its pressure beats. |
| Carry | Use Lift in a grip or near a downed opponent. Steer, then choose a [release](docs/release-history.md#fight-out-of-the-carry--0170). As defender, [press Grab on green](https://frwf2.ja1.io/?mode=training&drill=escape) to slip or Guard + Grab to take the back with enough stamina. |
| Corner and ropes | In a tie, aim Corner at a post or Run + Grab toward the ropes. Follow pad contact with Punch or Kick for a splash. Near the ropes, point outward and press Action to exit, inward to return. |
| On the post | At a free corner, release the stick and press Action to climb. Punch for an elbow, Kick for a missile kick, Jump for a crossbody or Grab for a frog splash. Add Guard for a flip or steer across for a twist. Action steps down. |
| Facing a downed rival | [Punch drops an elbow, Kick a leg, Guard + Kick a head plunge](https://frwf2.ja1.io/?mode=training&drill=mat). Guard + Punch mounts. Choose Punch or Kick separately on each beat. Grab near the head to drag or [from outside beside the boots](https://frwf2.ja1.io/?mode=training&drill=apron) for an apron pull. |
| Pick up from the mat | In an eligible two-person match, use Guard + Grab at the head with at least 23 stamina. The rival can break the drag before you stand them up. From rear control try Guard + Action. |
| Save a wrestler | In a four-wrestler match, move close and tap Action or Grab before a ground attack lands or between mounted hits. In tag, the defender must be on your team. |
| On your back | Roll early where allowed, guard a landing or Grab between mounted strikes. Guard + Grab just after a mounted block bridges out. After 26 ticks on the mat, Punch or Kick can launch a rising uppercut or scissor against a nearby standing rival. Low health, obstacles and an active count can close the option. |
| Cover | Action or Jump beside a legal downed rival starts the pin. Jump can mount where covering is unavailable. A count, the table, ring position or a teammate can change the prompt. |

**Escaping through the meter** takes fresh taps of Punch, Kick, Grab, Action, Jump or Dodge. Rapid taps can earn a step every three ticks at 60 Hz. In Paced escapes the first tap earns one step. Wait at least six ticks between presses to earn two at a time. Holding the button still counts only once. Green beats help in clutches and pins. Damage, stamina, balance, falls and the opposing matchup affect the target. An exhausted wrestler can be unable to escape. Standard singles, including online singles, protect the opening 30 seconds. Other formats have their own finish rules. The older precision lessons, carry escape and Brawl standing count use their own cues. A fresh standing Grab in live play holds an early release until 23 simulation ticks after acquisition begins (about 0.38 seconds at 60 Hz). As defender, tap immediately. A last qualifying tap wins a simultaneous release. As owner, watch the countdown, choose a different release or switch behind. Inside strikes have their own clock.

### Signatures and the grounds

Build 75 hype for a signature. Use Action at close range or from an eligible grip. Throw keeps a normal release when a signature is ready. Confirm strikes, enter a close grip and use Action or Throw for a chain release. Three clean inside contacts earn the inside finish. Use Gear to lift an opponent and steer toward an intact table for the [table drill](https://frwf2.ja1.io/?mode=training&drill=wreckage). Keep space to complete the landing.

### Chairs and bins

Action or Gear starts a short pickup near loose gear. Contact can interrupt the reach. Punch sweeps. Guard + Punch swings overhead. Kick or Throw keeps it in hand through a windup, then releases a ballistic projectile. Deliberate stick input sets the aim; neutral input uses the acquired opponent line. Objects can miss, be blocked, hit scenery and settle on the floor. Gear drops the item. Guard + Gear places it for a later landing. Both release the item without attacking. These are bounded game trajectories and swept collision tests, not a general rigid-body world.

### Contact and reactions

Compact guards, joint limits, measured lift support and explicit floor posts improve measured support and selected comparable poses. Released limbs use a fixed-step articulated response with gravity, segment lengths, floor contact and friction. Gameplay still uses authoritative, authored fall and landing states: this is a hybrid response, not unrestricted active ragdoll. Face/hair and dense cover occlusion remain, and the late-release trunk still follows an authored horizontal path. Existing character meshes, faces and hair limit close-up realism. No voiceover is included.

| Showground gate | House spot |
| --- | --- |
| Backyard Fight Pit | Link two strikes into the booked wrestler’s chain slam |
| Backstage Fight Club | Put the opponent through the table |
| FRWF Underground | Connect with loose gear |
| Turkey Dome | Land a top-rope attack |
| FRWF Arena | Land a turnbuckle rush |

## Score, rematch and return

The live and final scoreboards show **hits landed**, **falls taken** and **successful blocks** per wrestler. A parry counts as a block. Another impact while already down does not add a fall. In Iron Man and best-of-three, the match score counts falls **won** separately. Rewinding the show displays each wrestler’s earlier totals. After local singles choose **Timeline** to review the turning points and **Same seed** to retry the original setup. **Rematch** draws a new seed. A beaten CPU can change its opening based on the way you played.

The daily card rotates at UTC midnight. Earn a star for reaching the hit target, one for the block target and one for winning. Best results accumulate across attempts that day. All three earn one crown. Consecutive clears extend your streak. Progress is local to the browser. The daily booking reuses its seed so you can retry the same challenge. Meet the optional Encore goal to earn a cosmetic mark for the day. It changes no stats or stars.

- **Singles** includes one fall, best-of-three, a sprint and two- or five-minute Iron Man. **Brawl** replaces pins with a standing ten-count. Press Action on three different highlighted beats for a comeback.
- **Tornado Tag** lets a partner press Action near a tie for a tandem or near a pin to save a teammate. **Battle royal** includes over-the-rope eliminations and apron saves in the two equipped rings.
- **Midnight Gauntlet** carries damage across four opponents. The [showground](https://frwf2.ja1.io/?mode=ground) tracks five house spots separately from wins. Collect all five to open the Federation Cup. The Training Hall returns you to the concourse.
- **Wrestler studio** lets you choose a rig, movement, build and gear. At the desk, ABACABB unlocks the Young variants and Up Up Down Down Left Right Left Right B A unlocks Mike McMahan.
- **Watch** follows the shared show. Pause, seek, change speed, copy a moment or take local control. A local fallback keeps booking when the shared service is unavailable. [How the schedule works](docs/liveness-upgrade.md).

## Online wrestling and shared creations

- **Private rooms on main** support two to six people, including the host. Choose **Play with friends → Room size**, select the wrestlers if desired and share the same guest link with everyone. The match opens when all seats are filled. Use the same updated game build on every device. The new sizes require a compatible client and Worker. [Browser timing and physical phone checks remain open](ROADMAP.md#local-results-and-remaining-checks).
- **Two players** wrestle one on one. **Three or five players** enter a battle royal. **Four or six players** wrestle in teams of two or three. Everyone fights at once. The host leads red and guests alternate blue and red in join order. A teammate can save a pin or assist a grapple.
- **Rematches** require a vote from every player within 90 seconds of a normal result. Private room sizes do not change ranked singles.
- **A lost connection** pauses play. The tab automatically tries to reclaim its seat within 12 seconds. Keep the tab open. Leaving ends a singles or team match by forfeit and a battle royal as a no contest. Switching tabs preserves the seat. Reloading loses its temporary ticket.
- **Stale held controls** expire at the authority after one second without a fresh packet. A hidden or unfocused game sends an explicit release. A restarted live room reports interruption instead of silently recreating a match; it does not manufacture a ranked winner. A saved completed result remains valid. Admission budgets bound room creation and active room lifetime.
- **[Ranked singles](https://frwf2.ja1.io/?mode=ranked)** is a beta queue for two live players using original roster stats in the Dome. Both must join within 30 seconds. Each browser profile starts at 1,000 Elo with K = 24. Only the room reports the decision. The [public top ten](https://frwf2.ja1.io/api/ladder) shows badges, wrestlers and records. Clearing site data loses access to that identity. No verified player accounts or prizes are involved.
- **Shared designs** appear in the studio. Search published creations by name or build and import them to your roster. The first publisher of a new design can withdraw and restore its public listing from the same browser. Earlier designs have no retroactive ownership claim. Withdrawn designs remain on devices that imported them. Reporting hides a design locally and queues it for review. Reports require human review.

## Run locally

Use Node 26.15.1 (see `.nvmrc`) with npm 12.2.3 for CI parity. The minimum Node version is 22.19. See the [acceptance workflow](.github/workflows/verify.yml) for the CI environment. The renderer needs WebGL 2.

```sh
# Repository root
npm ci
npm run dev
```

Open the Vite URL for local play. Use `npm run dev:edge` for the Worker, invitations, creator catalog and WebSockets. Open the Wrangler URL in separate sessions for each seat. The local environment omits production AI and scheduled triggers.

## Deploy the full game

Run acceptance tests locally against the intended revision. The owner-directed December 24 deployment policy uses `./cloudflare-deploy.sh --fast` (or `npm run deploy:cloudflare`) for Cloudflare: install locked dependencies, build the game/show/PWA, validate the complete static output, publish and confirm the release: `--fast` verifies the live release metadata and every entry module via the workers.dev origin, while the default mode verifies the Worker ID and the served bytes on the custom domain. `--fast` runs no acceptance suites. The default `./cloudflare-deploy.sh` retains its full local checks; `--skip-tests` remains compatible. Add `--dry-run` to build and bundle without publishing.

Authentication uses Wrangler’s stored login or a scoped `CLOUDFLARE_API_TOKEN` supplied by the environment. The script pins the existing account, rejects a conflicting `CLOUDFLARE_ACCOUNT_ID` and removes credentials from install/build steps. The [deployment receipt](docs/TESTING.md#fast-deployment-and-cloudflare-challenges) distinguishes a verified Worker from an unverified custom domain. A merge to main independently triggers Cloudflare Workers Builds; its production deploy command must be configured in Cloudflare as `./cloudflare-deploy.sh --fast`. An npm alias or Wrangler configuration does not change that external setting. Choose one publication route per release and retain exact local acceptance results separately from the deployment receipt. See [operations](docs/operations.md#production-deployment) for configuration and observed build status.

Read the [release and recovery procedure](docs/operations.md) for checks, credentials, archive verification and rollback. [0.5.1 evidence](docs/evidence/0.5.1-validation.md) separates current results, incomplete qualification and publication. [First Bell’s 0.32.0 evidence](docs/evidence/0.32.0-validation.md) remains its original release record. [Incoming Contact Repair’s exact 0.31.0 evidence](docs/evidence/0.31.0-validation.md), [Follow Through’s 0.30.0 evidence](docs/evidence/0.30.0-validation.md) and [Crossfire’s 0.29.0 evidence](docs/evidence/0.29.0-validation.md) remain separate upstream release records.

## Project guide

| To understand | Start here |
| --- | --- |
| What shipped, what remains and which decisions are open | [Roadmap](ROADMAP.md) and [complete repair and upgrade plan](docs/combat-repair-plan.md) |
| Where recent work landed | [Branch and pull request review](docs/branch-review.md) |
| How controls, poses, the show and Fight Lab interact | [Runtime guide](docs/liveness-upgrade.md) |
| CPU decisions before the grip change | [Reproducible bout study](docs/evidence/0.25.0-cpu.md) |
| Older controls, recordings and tuning decisions | [Release history](docs/release-history.md) |
| Selected clips from prior builds | [Rope return](https://frwf2.ja1.io/highlights/rope-return.mp4) · [Contact](https://frwf2.ja1.io/highlights/contact.mp4) · [Table](https://frwf2.ja1.io/highlights/wreckage.mp4) · [Turnbuckle](https://frwf2.ja1.io/highlights/turnbuckle.mp4) · [Tag](https://frwf2.ja1.io/highlights/tornado-tag.mp4) |

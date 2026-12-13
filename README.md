# Front Royal Wrestling Federation · Ringfall II

Book a one-on-one match, a standing ten-count Brawl, a four-wrestler battle royal or a two-on-two Tornado Tag match. Midnight Gauntlet sends your wrestler through four bookings with persistent damage and a choice of corners. Walk the showground to find five venue-specific opponents, fight a five-stop title circuit, or invite a second player to your card. Earn five house spots to unlock the Federation Cup, a two-out-of-three-falls main event with a rotating champion.

[Play Ringfall II on Cloudflare](https://frwf2.ja1.io) · [Watch the One-Two Boot, grip reversal and rope return](https://frwf2.ja1.io/highlights/rope-return.mp4) · [Practice the table powerbomb](https://frwf2.ja1.io/?mode=training&drill=wreckage) · [Watch the backstage carry and impact replay](https://frwf2.ja1.io/highlights/wreckage.mp4) · [Watch Tornado Tag’s tandem powerbomb and pin save](https://frwf2.ja1.io/highlights/tornado-tag.mp4) · [Watch the live exchange and close-up hook replay](https://frwf2.ja1.io/highlights/contact.mp4) · [Watch the two turnbuckle outcomes](https://frwf2.ja1.io/highlights/turnbuckle.mp4) · [Release roadmap](ROADMAP.md) · [Watch the Dome Powerbomb and cover](docs/media/dome-powerbomb.mp4) · [Watch ten seconds of a seeded CPU exhibition](docs/media/exhibition.mp4) · [Open the match desk capture](docs/media/match-desk.jpg)

![Chad and Dale in the new 3D arena](docs/media/exhibition.jpg)

## Breakaway · 0.25.0 · rules 24

[Try Air time](https://frwf2.ja1.io/?mode=training&drill=airborne) or [Beat the count](https://frwf2.ja1.io/?mode=training&drill=breakout). Both are short lessons for the existing match controls. The hold timing lessons keep their precision windows.

| Situation | Input | Result |
| --- | --- | --- |
| Standing | Tap Punch or Kick repeatedly | Each press weighs distance, posture, previous contact, fatigue, guard, ring position and fighter style. A firm direction calls your move. |
| Jumping | Space then J or K, RT then A or B, or Jump then Punch or Kick | Cross or switch kick. Add sideways input or Guard for a hook or rotating kick. |
| Running | Punch, Kick, Grab or Jump | Punch chooses a line, uppercut or forearm. Kick chooses a knee, dropkick or low sweep. Grab drives. Jump launches a press in range. Punch or Kick in the first 16 ticks changes the flight. |
| Corner | Action at the post, then attack | Add Guard for a flip or steer across for a corkscrew. Land a twisting dive for extra hype, with a longer penalty on a missed standing dive. |
| Recovering | Punch or Kick near a standing rival | After the initial landing, spring up with an uppercut or scissor sweep. Action still rolls away. |
| Defending | Tap Guard just before impact | A clean airborne parry restores stamina and rewards hype. Tap Punch, Kick or Grab to reply. |
| Grip, clutch or pin | Repeatedly tap Punch, Kick, Grab, Dodge, Jump or Action | Fill the escape meter. Green gives a bonus on a hold or count. Guard plus Grab can still reverse the initial tie. After an inside block, Grab breaks it. |

In standard singles, the existing 30-second opening reserve prevents an instant finish. After that window, even a fresh defender must fight out. The authority takes at most one escape tap every three ticks and freezes the target as the hold starts. Power, technique, health, stamina, balance and accumulated falls all matter. Zero health or a combination of critical health and exhaustion, low balance or repeated falls can lock the meter once the opening reserve expires. A held key creates no repeat input. Older replays retain their original count and reversal rules.

## Inside three · 0.24.0 · rules 23

[Play the new drill](https://frwf2.ja1.io/?mode=training&drill=inside) or choose **Play daily** on the match desk. Each UTC day brings a new singles booking. Pick your wrestler and chase the hit target, block target and win. Your best effort for each star survives retries on this device. Earn all three for a gold star on your local HUD. Consecutive clears build a streak. Replays, room matches and alternate finishes do not award crowns.

| Moment | Keyboard | Standard controller | Touch |
| --- | --- | --- | --- |
| Close after a confirmed hit | L | X | Grab |
| Turn the tie or resist | Move or hold I | Stick or hold RB | Steer or Guard |
| Strike in a front tie | Hold I and tap J or K | Hold RB and tap A or B | Slide from Guard to Punch or Kick |
| Extend to three | Tap on contact, steer to change the arc | Repeat or alternate under RB | Use a new slide for each hit |
| Finish after three | Release I, tap J or K | Release RB, tap A or B | Punch or Kick |
| Turn a blocked strike around | I + L | RB + X | Slide from Guard to Counter |

The defender has 16 ticks after a block to escape with Grab or reverse with Guard + Grab. A failed link cannot turn into an unintended throw. All eight new arcs use fighter style, facing, steering and the previous move. Rules 22 and earlier retain their original combat choices.

The scoreboard shows landed hits, falls **taken** and successful blocks per wrestler, including parries. A second landing on someone already down does not count as another fall. Match points in Iron Man and best-of-three remain separate. Spectators can rewind to see the totals at an earlier moment.

### Deploy the full game

Use Node 22.13 or newer. Set `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_API_TOKEN` for this Worker and domain through your shell or CI secret store. No interactive login or saved Wrangler session is required. Run `./cloudflare-deploy.sh` from the checkout. It installs locked dependencies, verifies the artwork and archive, runs the engine, fight card and local room checks, builds both entries and publishes the root Worker configuration with static assets. Browser coverage runs separately in CI.

Use `./cloudflare-deploy.sh --skip-tests` to skip those checks while keeping the install, build, asset check, deployment and production confirmation. Use `./cloudflare-deploy.sh --dry-run` for a local bundle without credentials. An upload can succeed while confirmation fails. In that case check the printed version against [the release endpoint](https://frwf2.ja1.io/api/release) before retrying. Pushes to main still deploy through Cloudflare Workers Builds.

## Ringside · 0.23.0 · rules 22

[Watch Chad and Holly](https://frwf2.ja1.io/exhibition.html?a=chad&b=holly_claw&venue=dome&rules=22&seed=43) · [Watch Vex and Steve backstage](https://frwf2.ja1.io/exhibition.html?a=vex&b=steve&venue=backstage&rules=22&seed=43) · [Watch Gil and Dale underground](https://frwf2.ja1.io/exhibition.html?a=gil&b=dale&venue=underground&rules=22&seed=43)

Each wrestler has a different mix of kung fu, capoeira, jiu-jitsu and prison brawling. These influence the stance, choice of strikes, grip, throw and second beat in ordinary matches. Steve favors kung fu, Vex favors capoeira, Thomas favors jiu-jitsu and Wrecking Ball favors a brawl. Your existing controls still apply.

| Intent | Keyboard | Standard pad | What the engine reads |
| --- | --- | --- | --- |
| Punch | J | A | Distance, approach and cover. A clear sprint can produce a clothesline, a flying uppercut or a diving forearm. |
| Kick | K | B | Opening, stamina and leg reach. Guard plus a direction calls a specific strike. |
| Grab | L | X | Approach and relative position. In a front tie, use Punch, Kick or Grab for a release. |
| Guard | Hold I | Hold RB | Block or modify the next command. |
| Action | E | Y | Match state, available cover, ring edge, opponent and nearby gear. |
| Jump / Pin | Space | RT | A legal pin, a defensive beat or a jump, depending on the situation. |

Tap with the stick near center to let the wrestler choose. Make a deliberate direction call to override the weighted choice. Another press after a clean hit can change level or reverse the turn. A hit never starts a second strike by itself. Dodge sits under **More** on touch, or use Q / LB.

The simulation records the direction, guard and run state with the press. It checks room to land, reach, surface and fatigue before ranking alternatives. A fixed match seed and identical inputs reproduce the same selection. Practice drills and old recordings keep their own rules.

The referee follows the exchange, checks on downed wrestlers, recoils, warns and signals. A pin count takes priority. The crowd reacts in sections. Five venue light rigs, contact shadows, rope deflection, sliding objects, overlapping sprays and surface-dependent rebounds make the result visible from the spectator camera.

[Release evidence and legacy asset decisions](docs/evidence/0.23.0-validation.md)

## Close combat · 0.22.0 · rules 21

This release follows 0.21.0 and focuses on the connection between a deliberate button press, the move that starts, visible contact and the next recovery. The [0.22.0 validation record](docs/evidence/0.22.0-validation.md) records measured results and release gates; the release PR and matching workflow runs record publication.

The same six primary controls appear on desktop, phone and tablet. Their positions stay fixed, with a fixed primary title above the current move, such as **Punch · Elbow**, **Punch · Mount** or **Grab · Drag**. Desktop players can click the buttons and drag the movement stick; keyboard hints follow remapped action keys. Touch controls retain two independent contacts, so one thumb can hold Guard while the other attacks. Jump is always on the primary pad. **More** holds Dodge, Gear, Corner, Taunt and Run.

| Primary | Keyboard | Standard gamepad | Context |
| --- | --- | --- | --- |
| Punch | J | A | Hand or forearm strike; elbow drop or mounted punch at the appropriate ground position |
| Kick | K | B | Leg strike; leg drop or a guarded head plunge beside a downed torso |
| Grab | L | X | Tie-up, throw, escape, hair drag or apron extraction |
| Guard | Hold I | Hold RB | Block or modify the other press; release or cancel clears the hold |
| Action | E | Y | Cover, kick-out, lift, gear, ring entry/exit or finish when that context is eligible |
| Jump / Pin | Space | RT | Jump or dive; pin an eligible grounded rival; answer your kick-out or standing-count beat |

Action still covers a legal opponent, so existing E/Y tutorials remain valid. Jump adds a pin shortcut rather than replacing that command. In Brawl, or where a cover is unavailable, Jump keeps its existing ground option. The authority resolves the context for human commands on every device. Range, stamina, defenses and recovery still decide whether it can start.

Rapid presses retain their order and the direction, Guard and Run state from the moment of the press. Rules 21 moves startup acceptance into the match authority and gives an accepted recovery follow-up enough time to execute. Brief feedback distinguishes a started move, a queued press, recovery, a missed opening and an overfull burst. Controller edges are polled during a rendering pause, including a short Guard tap; polling does not play out unseen combat. A held attack does not repeat itself. Guard and defensive actions can clear pending offense.

Neutral Punch and Kick choose from appropriate authored moves using distance, momentum, stamina and recent strikes. A Punch cannot silently finish as a kick. Explicit directions and Guard retain their move choices. While running, Punch can choose a **Clothesline**, **Flying Uppercut** or **Diving Forearm**; the existing running drill keeps its clothesline lesson. The gait uses a continuous distance-based phase with stride and support time scaled to speed and wrestler height.

Close ties now give the two wrestlers different jobs: control the neck and upper arm, peel the wrist, and brace the opposite shoulder. The top-rope elbow fits its landing to the receiver, and carried trunks ease past the carrier's head. Confirmed impacts drive bounded secondary settling after lariat and knee descents while grips and throws retain their controlled paths. Standing wrestlers clear intact unowned props on their floor, controlled pairs move together, and a downed body has a head-to-boot rope footprint. Fabric tears are smaller, the original collar artwork receives a bounded cleanup, and blood keeps its impact side while its wet sheen subsides. Blood and reduced-motion settings remain available. These changes use fitted authored motion; final full-speed and physical-device review remains part of acceptance.

## Keep the show running · 0.21.0

[Watch the continuous show](https://frwf2.ja1.io/exhibition.html) · [Practice ground combat](https://frwf2.ja1.io/?mode=training&drill=mat) · [Practice the apron pull](https://frwf2.ja1.io/?mode=training&drill=apron) · [Upgrade execution plan](docs/liveness-upgrade.md)

Beside a downed opponent, **Punch** jumps into an elbow drop, **Kick** drops a leg, and **Guard + Kick** commits to a head plunge. **Guard + Punch** or **Jump** mounts the opponent; tap Punch on the separate beats to keep striking. **Grab** near their head starts a hair drag. From ringside, Grab beside their boots pulls them beneath the ropes. Defend with an early Dodge or Action roll, hold Guard against the impact, and use Grab during a drag or between mounted punches to escape. Training camp includes **On the mat** and **Under the ropes**.

The spectator screen now books successive CPU matches automatically. Its shared federation broadcast follows the same scheduled seed across viewers; a local show takes over if the service is unavailable. Recent pairings rest for 24 bookings, wrestlers rest for two bouts, and venues change. Complete simulated candidates compete on engagement, move variety and recent outcome patterns. Winners still follow the actual match simulation. Pause, slow motion, seek, replay and manual Next give the viewer local control. Link preserves the exact seed, rules, strategy and tick.

Cloudflare schedules the current and next card once for the federation. A separate six-hour Fight Lab compares bounded CPU strategies on the same eight matchups, with four training cases and two independent two-case holdouts. Promotion requires improvements without quality regressions. A failing or degraded incumbent rolls back to the original strategy. The policy affects spectator bookings; it does not modify human inputs, ranked rules, damage or code. Inspect [Fight Lab](https://frwf2.ja1.io/api/fight-lab) and the outcome-free [broadcast schedule](https://frwf2.ja1.io/api/show).

Running attacks now carry the final stride through contact: clotheslines, jumping knees and spears use fitted visible-surface clearance. Turning kicks plant and pivot their support foot, and collar ties ease into hand contact with both boots planted. The **Running attacks** drill teaches the three running entries.

Paired ground motion now includes commitment, contact, guarded and missed landings, grip release and recovery. Facial reactions, sweat detail, blood marks, mounted impact spray, canvas stains and arena haze respond to match events. Blood and reduced-motion settings remain available; performance mode disables the additional haze and fill light. These are presentation and interaction improvements, not a claim of motion-capture fidelity or measured physical-device performance.

## Step outside · 0.20.0

In Training, select **Step outside**. Face your partner across the ring. As the cue turns green, hold Up or Down and tap Dodge (Q on keyboard, LB on pad). On touch, push the stick across the incoming strike and tap Dodge. The direction follows the line between the wrestlers, so adjust after a throw.

After the miss, release the stick and tap Punch for a cross, Kick for a sweep or Grab for an arm drag. You can queue the answer while stepping. Steering changes the strike just as it does after a parry. Land two counters to finish. A neutral Dodge still backs away. Low kicks cannot earn this counter.

## Standing strikes · 0.19.0

[Practice Hands and feet](https://frwf2.ja1.io/?mode=training&drill=alternate) · [Watch Chad and Dale in the Dome](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=dome&seed=19117&rules=18&tick=26)

Start the drill with either Punch or Kick. Land four alternating hits. A repeat still lands and shows its timing, but only switching between hands and feet advances the count. A block or miss keeps the same goal. The partner walks back into range when both wrestlers are ready. Tap the speed control to cycle through full, half and three-quarter speed. This also works in Strike timing. Both drills start at full speed and leave your match setting alone.

In an ordinary exchange the lead boot moves before the trailing foot, the torso turns around the hips and the trailing foot catches up. A kick turns the supporting boot and folds the striking leg before it lands. The hand or foot releases from the contact point as the defender recoils. Running moves, spins and airborne attacks keep their own motion. Existing matches still use rules 18.

In the linked match, step through the blocked jab at tick 53, the answering jab at 74, the uppercut at 334, the missed high kick at 395 and the calf kick at 489. Try the Ringside camera for a clear look at the feet.

## Table camera · 0.18.1

[Watch Chad and Dale in Underground](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=underground&seed=60148&rules=18&tick=46). Follow the referee along the rail as the two wrestlers approach the table. Auto chooses a clear angle at the lift and holds it through the table break. This presentation patch uses the same rules and replay links as 0.18.0.

## At the bell · 0.18.0

[Play a match](https://frwf2.ja1.io/) · [Watch the carry reversal in the yard](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=yard&seed=60149&rules=18&tick=890) · [Watch a table break in FRWF Underground](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=underground&seed=60148&rules=18&tick=46)

Watch your opponent’s feet. A wrestler may rush, step across your path, circle wide, approach behind a guard, hesitate or invite you forward. Their style, venue and your movement shape the approach. You can interrupt it immediately. A CPU opponent now gives a landing at least 24 ticks before trying to lift you from the mat. Tap **Get up** (E / Y) with a direction to start a roll. That stops the automatic pickup. A player can still choose to lift.

After a parry, the phone buttons now follow your thumb as soon as you move the stick. Hold up and tap **High** for a crescent kick, or let the stick return to center and tap **Sweep**. [Try both in the counter drill](https://frwf2.ja1.io/?mode=training&drill=parry).

On Auto, the camera now moves across the shoulder line so you can see the carry. The yard replay shows a switch behind at tick 952, a suplex at 1030 and an overhead press at 1159. Turn on reduced motion or select a fixed camera to stay with a steady view.

## Fight out of the carry · 0.17.0

[Practice the escape](https://frwf2.ja1.io/?mode=training&drill=escape) · [Aim for the table](https://frwf2.ja1.io/?mode=training&drill=wreckage) · [Watch Chad vs. Dale in the yard](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=yard&seed=7200&rules=17&tick=140)

Grab, then Lift (F / R3). On touch, Lift appears on the front action pad during an ordinary tie-up. For a chain or a charged finish, use More → Gear to keep the finish available. Steer with the stick. You can call a release during the lift, replace it with another button or use Dodge to clear it before the release starts. Slide from Guard to a button on touch for the second column of moves.

| Button | Release | With Guard |
| --- | --- | --- |
| Punch | Powerbomb straight ahead | Overhead press for distance |
| Kick | Running powerslam | Stalling jackhammer |
| Grab | Side toss | Olympic slam past the shoulder |
| Action | Short rolling driver | Suplex behind you |

For a lateral throw, aim across your wrestler’s facing direction as you press. A neutral throw opens toward the center. Only a straight powerbomb, running powerslam or press can carry a rival over the ropes.

**If you get lifted**, watch for green. Press Grab (L / X) or tap Slip to get free. Use Guard + Grab or slide from Guard to Slip to take rear control for 16 stamina. With less stamina you still escape. Try Punch from behind to turn that escape into a suplex. The escape drill slows the lift for practice.

In the linked replay, step through the reversal at tick 197, the powerbomb at 608, the driver at 1371, the side toss at 1823 and the slip at 4114. You can seek back after those moments play.

## Breaking the carry loop · 0.16.1

**[Watch The Wrecking Ball vs. G.I. Jil](https://frwf2.ja1.io/exhibition.html?a=wrecking_ball&b=gil&venue=yard&seed=83213&rules=16&tick=1190)**. The CPU now distinguishes a ringside pickup from a deliberate lift. You can still call a carry yourself. Compare [the original match](https://frwf2.ja1.io/exhibition.html?a=wrecking_ball&b=gil&venue=yard&seed=83213&rules=15&tick=1190) from the same point. The new version keeps the powerbomb available through a tie-up.

## Steer the counter · 0.16.0

**[Practice directional counters](https://frwf2.ja1.io/?mode=training&drill=parry)**. Tap Guard as the cue turns green. Choose a direction and strike before the opening closes. Grab still starts a reversible arm drag. On a phone, use the left stick while the right thumb picks a reply.

| Direction when you press | Punch | Kick |
| --- | --- | --- |
| Center | Slip cross | Hook sweep |
| Up | Corkscrew uppercut | Reverse crescent |
| Left or right | Check hook | Step-in boot |
| Down | Shovel hook | Hook sweep |

The quick cross buys time. The crescent needs a longer opening and can be blocked if you wait. Low stamina falls back to the center reply when you can afford it. The move cue follows the stick. Try the same opening twice with **Change the finish** and **Retry from here**.

[Watch Sonny Sixxshot and Rob Rage in the Dome](https://frwf2.ja1.io/exhibition.html?a=sonny&b=nova&venue=dome&seed=83030&rules=15&tick=240). Pause and step to the parry at frame 301, then to the high kick at frame 331.

## A clearer view of counters · 0.15.1

[Watch Hupman and Dale Damage in the yard](https://frwf2.ja1.io/exhibition.html?a=vex&b=dale&venue=yard&seed=4077895996&rules=14&tick=3490). Use **Auto** and step through frame 3576 for the parry, then 3608 for the sweep. The automatic camera turns as the wrestlers approach on a diagonal and holds its side through a close crossover. Reduced motion and manual views are unchanged.

## Change the finish · 0.15.0

**[Practice a parry](https://frwf2.ja1.io/?mode=training&drill=parry).** Start the drill and watch the partner load up. Tap Guard on green. The double slap opens a short counter window. You can release Guard or keep it down as you answer.

| Reply | Keyboard | Controller | What to look for |
| --- | --- | --- | --- |
| Cross | I, then J | RB, then A | A fast return to the head. Close the distance first. |
| Sweep | I, then K | RB, then B | A wider arc to the shin that costs the opponent balance. |
| Arm drag | I, then L | RB, then X | Turn into a throw. The other player can still reverse with Grab. |

On a phone, tap Guard, then Punch, Kick or Grab. The three buttons light up in place. A held guard blocks normally after the opening eight ticks. Low kicks, running collisions, headbutts, knees and finishers bypass the parry. The partner slows down in this drill. Competitive matches keep their own clock.

**Change the finish** on the featured card puts you in the left corner with the original clock, fatigue, damage and arena state. Check the score, then press **Take control**. After an eligible local standard singles bout you can do the same with your own inputs. **Retry from here** restores the same opening. These attempts leave your record and original replay intact. **Rematch** starts a full bout.

Fight Lab now reports parries and landed counters per bout, changes in who landed the last hit, and distinct move families. Run `npm run test:rematches` to compare rules 12, 13 and 14 using the same 80 matchups.

## Fight Lab and second strikes · 0.14.0

**Take the challenge** on the match desk to play the left corner against a hard CPU. **Watch exchange** opens the busiest sequence in the same seeded CPU matchup. The bell starts a fresh fight when you play.

After a clean first hit, centre the stick and hold Guard for the second strike. With touch, drag from Guard to the attack and release. You can queue the second press during recovery. A direction still calls your chosen shot.

| First hit | Punch | Kick | Guard + Punch | Guard + Kick |
| --- | --- | --- | --- | --- |
| Punch | Cross | Step-in Boot | Check Hook | Switch Cut |
| Kick | Shovel Hook | Round Kick | Corkscrew Uppercut | Pendulum Kick |

The CPU changes its approach with fatigue, pressure and the opponent’s habits. It remembers recent contact and throw families. Replay rules 13 preserve the new decisions. Existing rules 1–12 still play their original simulation.

[Open the Fight Lab report](https://frwf2.ja1.io/api/fight-lab) or use `npm run test:rematches` to compare the same 80 bouts against rules 12.

## Phone replays · 0.13.2

The replay now fits the phone screen even with long names in Highlights. On narrow phones, the top row handles playback and camera angle. The second row holds close-ups, sound, replay and the next match. Pause and use −1 or +1 to inspect the exact frame of a landing.

## Table clearance across the roster · 0.13.1

The piledriver and jackhammer now account for each wrestler’s head shape and hair as they pass the edge of the table. The far shoulder takes over as the crown clears the wood. The contact checks run both moves with all 23 receivers. Use the Yard replay below to inspect the change.

## The three-count · 0.13.0

[Watch the table break](https://frwf2.ja1.io/exhibition.html?a=holly_claw&b=mondo&venue=yard&seed=174506&rules=12&tick=3350) or [skip to both covers](https://frwf2.ja1.io/exhibition.html?a=holly_claw&b=mondo&venue=yard&seed=174506&rules=12&tick=4601). Both links play the same CPU match. For a close look, pause and step from tick 3436 to 3451. Watch the receiver clear the timber, the frame fold and the shoulders settle. The automatic camera keeps the boots in the shot through an inverted lift.

**Making the cover.** Use Action beside a downed opponent. Look for the near knee to fold, the free heel to stay low and the referee to drop beside the shoulders. Once the hold settles, the referee counts. You don't need to press again. An early cover can cost your opponent stamina even if they escape.

**Kicking out.** Press **E**, **Y** on a controller or **Kick out** on a phone when the marker crosses green. The prompt follows your remapped key. At 35 HP or below, hit two separate windows. Repeated presses in one window only score once. The counter shows the referee's count. The text below the bar tells you how many beats you still need.

This is a presentation and input feedback release. Rules 12, the match clock, damage, break events and saved results stay compatible. Reduced motion skips the automatic camera changes.

## Fighting around a table · 0.12.0

In the Yard, Backstage and Underground, run diagonally into the long side of a table to slide along its edge. Your opponent can circle either end. A standing punch or grab through an intact top cannot connect. In a ring venue, the same obstacle sits at ringside.

Try [the table drill](https://frwf2.ja1.io/?mode=training&drill=wreckage). **Grab**, then **Lift** to shoulder your opponent. Steer toward the table. When the landing preview says **Table**, tap **Punch** to release. The board splits during the descent, the frame folds and the wrestler hits the floor. The broken table opens up a new path.

The Yard now has two levels of standing room and a rail behind the fence. Recordings from rules 11 or earlier keep their original collision behavior. For an explanation of the contact checks and the remaining prop work, see the [roadmap](ROADMAP.md#solid-tables--0120--rules-12).

## The crowd gets involved · 0.11.0

In a standing exchange, move the stick diagonally and tap Kick. Hold Guard for the second column of attacks. On touch, keep your movement thumb on the diagonal and slide the other thumb from Guard onto Kick, then lift. On keyboard use **K** and **I + K**. On a controller use **B** and **RB + B**.

| Stick | Kick | Guard + Kick |
| --- | --- | --- |
| Up-left | Crescent | Reverse crescent |
| Up-right | Axe kick | Falling heel |
| Down-left | Sweep | Inside reap |
| Down-right | Shin kick | Inside shin tap |

Watch the defender’s legs. A clean low strike loads one leg and shortens the next few steps. Repeated hits on that side increase the effect. It fades within 3.75 game seconds of the last hit. A checked kick stops on the raised shin. A kick out of range leaves the defender free to answer. Try this in [strike practice](https://frwf2.ja1.io/?mode=training&drill=timing).

Sweat collects as wrestlers tire. Repeated clean blows to one side of the head leave a bruise, a wet eye and eventually an open cut. Blood can stain the collar and canvas. Body impacts and hard landings fray gear over a dark lining. Under **Controls**, switch off **Blood and facial marks** to hide marks, spray color and stains. Sweat and fabric damage remain. **Reduce motion and disable flashes** also turns off spectator flashes and automatic impact cuts.

Fans follow exchanges, wave signs and take pictures. A supporter in orange sometimes slips into a local standard singles bout at FRWF Arena or Turkey Dome. If the fan reaches the trailing wrestler, they add up to 12 Hype. The other wrestler can face the approaching fan and hold Guard to send them over the ropes. A punch or kick that connects first can drop the fan. A single swing can only land once. Online rooms, training, team matches and special formats keep spectators outside.

### Watch three unscripted run-ins

These links start just before each fan enters. Choose **Link** on the timeline to copy the current moment. **Replay seed** returns to the opening bell. Use **Pause** and the single-tick controls to see the contact and recovery.

- [Dale sends the fan over the ropes](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=dome&rules=11&seed=4&tick=1676)
- [Chad catches a fan with an uppercut](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=dome&rules=11&seed=23&tick=1560)
- [A supporter reaches Chad](https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&venue=dome&rules=11&seed=10&tick=1415)

### Design goals and next work

Every strike should show where the limb went, what stopped it and which wrestler can move next. The crowd may change the stakes during a local exhibition. A room’s result must always come from the players and the shared simulation. The [roadmap](ROADMAP.md) lists release requirements and the next animation, mobile and tabletop checks. Previous release notes below describe their own versions.

## Call your shot · 0.10.0

Press **Up + Punch** for an uppercut, even while sprinting or finishing a string. Left and right aim hooks. Down-left and down-right choose a shovel hook and an overhand. For kicks, try up-left for a crescent, up-right for an axe kick, down-left for a sweep or down-right for a shin kick. Release the stick for the wrestler’s regular combinations.

**Grab** at close range. With a front hold and a centred stick, hold Guard and tap Punch for a short hook or Kick for a knee. Queue Action during the strike for a throw. The opponent can block the strike with Guard or reverse the grip with Guard + Grab early. There is one inside strike per tie-up. A sprinting kick still launches a running knee unless you aim up.

In Auto camera, a big lift cuts in after the counter window and widens for the landing. Pick a fixed camera or reduced motion for a steady view. [Watch a seeded match with two close calls](https://frwf2.ja1.io/exhibition.html?a=justin&b=holly_claw&venue=dome&seed=173711&rules=10).

## See the strike · 0.9.0

Try [strike timing](https://frwf2.ja1.io/?mode=training&drill=timing). Throw a left hook from a step too far away, then walk in and try it again. In a local match you can tap Punch, Punch, Kick in quick succession for a jab, cross and boot with Chad. The second and third moves still need range, timing and stamina. Hold Guard to defend.

- A miss carries the arm or boot through open space. The defender stays put.
- A block stops at the defending hand or shin with a short blue double arc and a muffled sound. Guard can cost stamina and chip health.
- A clean hit produces a warm glint where the two bodies meet. Watch the head turn, the chest fold or a foot catch the wrestler’s weight. Heavy contact briefly slows local play.

Reduced motion disables the contact lights, spray and momentary slowdown. The room server always runs at the same tick rate.

## Contact and recovery · 0.8.3

A missed render frame no longer strands a queued button press in a local match. The game can start the move while the display catches up.

Guard + Grab now accounts for the opponent’s stance on a headbutt, including separation as the defender recoils.

Wrestlers now adjust their hips to the opponent’s height on reach-limited strikes. Running clotheslines extend on the first step, and the Shining Wizard targets the head. The patch keeps the same inputs, damage and match results as 0.8.0.

[Try the timing drill](https://frwf2.ja1.io/?mode=training&drill=timing) or [watch Mondo vs. Rob Rage](https://frwf2.ja1.io/exhibition.html?a=mondo&b=nova&venue=dome&seed=173748&rules=9). Pause the exhibition and step through the first punch. Watch the wrist, the opponent’s head or chest and the health meter. A clean hit moves the target. A block loads the guard and draws stamina. A miss carries the attacker forward without moving the defender. The pale strip in a health bar shows recent damage.

**Chain strikes** by centering the stick and tapping a second button as the first strike lands. Punch → Punch gives Railroad Cross, Punch → Kick gives Step-in Boot, Kick → Punch gives Riverside Shovel Hook and Kick → Kick gives Ridgeline Round Kick. Finish two clean punches with Kick for the One-Two Boot. Hold Guard to cancel a queued follow-up. With 75 hype, Action starts a signature lift. The damage comes on landing. From the top rope, Grab commits to a Skyline Frog Splash. A roll can leave you landing on bare canvas.

**Standard singles** give both wrestlers 30 game seconds of opening reserve. During the Safe countdown a cover can cost stamina, a hold can do damage and a knockdown can force a rally. A pin or submission also needs the defender at 50 HP or below. Time your escape to conserve stamina. Wait too long and the automatic shoulder lift after two costs 12 stamina and 9 balance. When the reserve runs out, stay alert for the full three-count. The limit is five game minutes. Training and special rules keep their own victory conditions.

**Watch the action** with Cam → Ringside or use Auto for a wider view on climbs and a matched shot through landing. Reduced motion skips the impact camera, cuts and brief speed changes. Online bouts always use the room clock.

## Five-minute Iron Man · 0.7.1

[Book five minutes](https://frwf2.ja1.io/?format=ironman-5) in singles or [host a private match](https://frwf2.ja1.io/?mode=online&format=ironman-5). Each pin, knockout or submission scores one fall. A short score break covers the return to center. Wrestlers start the next fall with fresh stamina and health. The crowd, damaged scenery, visible wear and the CPU's read on your habits carry over. A tie at the final bell is a draw. The clock includes the score breaks. At the default 0.85× pace five game minutes take about 5 minutes 53 seconds. Select 1× for real time.

Choose five-minute Iron Man to play the full clock even after a fall. On a phone the score sits below the clock. Desktop shows each wrestler's falls under their meters.

## Fight night · 0.7.0

[Watch a full bout with two switches, rope work and a knockout](https://frwf2.ja1.io/exhibition.html?seed=42&rules=8) or [practice defense](https://frwf2.ja1.io/?mode=training&drill=guard).

**Phone** — Move or tap a combat button to start a local match. Drag the stick to walk and push to its rim to sprint. Release to stop. Hold Guard to block, or slide from Guard to Grab to headbutt. Tap Counter during a tie-up to escape. The gold button changes with the action. Tap Get up after a fall and steer to roll away. Tap Cover beside a downed opponent or Kick out on the highlighted beat. More opens extra moves, camera and pace. Rooms start on the server clock.

**Keyboard and pad** — Hold I or RB to guard, Q or LB to dodge. Press E or Y during a fall to queue recovery, with a direction to roll. Without input your wrestler rises automatically. A standing Guard + Grab calls a headbutt. Up + Punch calls an uppercut. Up + Kick calls a high kick. Run and choose Punch, Kick or Grab for a clothesline, knee or spear. At the corner use Action then Punch for the diving elbow. At ringside, Grab catches a nearby opponent's feet at the same apron edge. Guard or Dodge to escape. Punch, Punch, Kick links on confirmed hits. Tap through recovery to buffer one follow-up. Guard cancels that buffer.

**Broadcast** — Cycle Cam during a bout or exhibition. C is a shortcut unless remapped. Auto cuts to a second angle on major throws. Apron, Hard cam, Corner and Crane keep a consistent orientation. Reduced motion skips automatic cuts. Local matches start at 0.85× with 0.7× and 1× also available. Practice drills and rooms retain their 60 Hz clock. One fall allows five game minutes. A timed reversal takes control of a hold. In a standard bout, a fresh wrestler with enough stamina can also break one tie-up by tapping Punch or Kick during the counter window.

## Ringside · 0.6.3

[Watch Bill and UFO Mark in the arena](https://frwf2.ja1.io/exhibition.html?seed=87) or use **Watch a match** on the desk for a new seed. The URL preserves the roster, venue and seed. **New matchup** changes the wrestlers and venue. **Replay seed** reruns the card. Rematches outside training draw a new seed.

Use **Highlights** to revisit exchanges as the bout unfolds. Drag the timeline or step one tick at a time with **−1** and **+1**. Cycle playback between 1×, 0.5× and 0.25×. **Close-up** isolates the posed wrestler under studio lights. Cycle through both faces and back to ringside. **Sound off** turns on match audio. The blood preference also applies to close-ups.

On supported devices the optional tabletop view requests a WebXR session only when selected. Tap the orange marker on a level surface to start.

* **Run into the ropes** with Shift and a direction, or hold L3 while moving. The return carries you back across the mat. Steer laterally, press Guard to brake or Punch for a clothesline.
* **Leave or return** with Action (E or Y) near the apron. At a corner, hold outward to leave. Neutral Action climbs. A nearby pin or signature can take priority.
* **Fake out** with Taunt then Punch, 9–28 ticks into the taunt. Add a horizontal direction for a hook or Guard for a body shot. You sacrifice the taunt reward and spend four extra stamina. The opponent can still evade or block.
* **Change a front grip** into a Circuit Trip with Guard + Action. Add left or right for the Prism Arm Drag. Both can be reversed early with Grab. Rear control still leads to the clutch.
* **Cover** a downed opponent with Action. After a corner splash, wait for **ACTION NOW · Cover the opponent** and press once. The cover takes priority over climbing or exiting. The approach and leg hook precede the three-count. Escape with Action during the marked beat. At 35 health or less you need two different beats.

Run `npm test` for simulation, mesh and contact checks including 96 rematches of one pairing, plus 252 seeded bouts. Run `npm run test:rooms` for the local Worker and `npm run test:browser` for real browser input. The three suites check different failure modes. See [the roadmap](ROADMAP.md) for measurement limits and reference material.

For the extended one-fall benchmark run `node tools/roster-sweep.mjs > bouts.csv`. It plays each ordered pairing in every venue and rotates difficulty across the card. Every row includes the seed, game seconds, winner, finish, opening sequence and event counts. Hard rows link to that matchup in the spectator player. The sweep counts the first five eligible exchanges as an opening and measures variety by event labels. Those labels do not count distinct animations. Browser wall time and physical-device performance need separate measurement.

### Strike timing and contact · 0.6.2

[Try Strike timing](https://frwf2.ja1.io/?mode=training&drill=timing). For the clearest height difference, book Chelsea against Atlas. Walk in until the clock shows about **1.1 m**. Press **Left + Punch** or **Right + Punch** and release. The drill names the punch, shows whether it landed and counts the simulation ticks from the command to contact. Land three punches for a median and a miss count. A hook from ready normally takes 12 ticks, or 200 ms of game time. A punch queued during recovery includes its wait.

The direction, Guard and Run are captured when a button is pressed. Keyboard and touch releases between frames keep the original combination. Gamepad presses use the stick and modifiers at the first poll that sees the button. In **Controls**, enable **Show frame time and input queue** to see the latest delay between a browser event or gamepad poll and the input sample. Hardware latency, network transit and display time are outside that measurement.

At close range a taller wrestler lowers their stance. Wrestlers with a strong forward lean keep more space between heads by bending their knees. The attacker steps in, turns the leading shoulder and closes the fist. A blocked hook meets the opposite guard. Walking boots settle at the touchdown point even when a render skips that tick. Signature poses, hand release and hip support use the same clock. At the edge of reach, the shoulder now follows an opponent circling or backing away. The extra weight shift is visual. Dodging and spacing still decide whether the hook lands under rules 6.

## Fight Night · 0.5

**Start with [Switch behind](https://frwf2.ja1.io/?mode=training&drill=switch).** Choose two wrestlers. **Watch a rear suplex** runs the exchange on their actual rigs. Return from the impact replay and choose **Try the switch** to take over. The demo leaves your own last replay intact.

1. Tap **Grab** (L) to tie up and **Dodge** (Q) to pivot. Wait for **Rear control**. Pick **Punch** (J) for a German suplex, **Kick** (K) for a full nelson slam or **Grab** (L) for an Olympic slam. Punch clears this lesson. You can press the release up to eight simulation ticks early. A reversal cancels that choice.
2. In [Win the hold](https://frwf2.ja1.io/?mode=training&drill=pressure), repeat the pivot. Hold **Guard** and tap **Action** (I + E) to start the Riverbend clutch. Tap Action once on each bright beat. Full pressure earns the submission. This route is available in a two-wrestler match inside the playing area, except Brawl.
3. In [Beat the hold](https://frwf2.ja1.io/?mode=training&drill=iron), play defense. Tap Grab on the bright beats to drain pressure. Survive six beats or drain the meter to escape. During a tie-up, use Guard + Grab on the counter cue to take control. The first reversal costs eight stamina and the second costs fourteen. A third counter breaks the grip.
4. Try [Rivalry season](https://frwf2.ja1.io/?mode=season). Choose a two-point match or risk a harder stipulation for three. A regular loss costs one point. Earn six to face your hottest rival in a best-of-three title match. Losing that match leaves two points. The season saves separate rivalry records and remembers a portion of your guard, grip and strike habits between meetings. Champions can defend the belt.
5. For a timed challenge, choose **Iron Man**. Fight for two minutes and bank as many falls as possible. Every fall restarts the action. Equal scores at the bell are a draw.

**Controls** includes action-key remapping, performance and detail presets, frame timing, optional entrances, captions and reduced motion. Keyboard directions, Guard and Run stay fixed. The guide lists the default keys. A season entrance can be skipped. Reduced motion skips entrances and automatic replay cuts. Spoken commentary has been removed; combat sound remains tied to actual contact.

## Play

Use Node.js 24 LTS and npm. A standard checkout includes the models, textures, posters, portraits and audio used by the game. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Open the local URL and choose **Quick match**. The match desk lets you change wrestlers, venue, difficulty and mode. **Training camp → Clinch to cover** practices the grip, throw and pin sequence. To run the complete game with invitation links and WebSockets, start `npm run dev:edge` and open the Wrangler URL in two or four browser sessions. The host chooses the card and copies the guest invite. See the room rules below. Local mode works without a Cloudflare account.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Move and run | WASD or arrows, hold Shift | Left stick, L3 |
| Punch and kick | J and K | A and B |
| Start grapple, then select throw | L, then J, K or L | X, then A, B or X |
| Front grip trip or arm drag | I + E, add A or D for drag | RB + Y, add left or right for drag |
| Lift opponent, pick up or set down loose gear | F | R3 |
| Choose a carry release | J, K, L or E, hold I for alternatives | A, B, X or Y, hold RB for alternatives |
| Slip free or take the back on green | L or I + L | X or RB + X |
| Choose a showground route | L or tap a map marker | X |
| Whip to the turnbuckle from a tie-up | R | LT |
| Guard, reverse a fresh grip | Hold I, tap L during the reversal window | Hold RB, tap X |
| Context action, cover, timed kick-out, signature | E | Y |
| Jump, pin or defensive count beat | Space | RT |
| Dodge and taunt | Q and T | LB and View |
| Pause local play | Esc or pause button | On-screen pause |

A move has anticipation, contact and recovery phases. You can step out of its path. Repeated attacks consume stamina. A successful offense builds hype, which enables a signature at 75. Press Action or Jump / Pin beside an eligible grounded opponent to cover. A defender can use either on the highlighted kick-out beat. At the ropes, moving outward with Action exits the ring. Moving inward with Action returns. Neutral Action at a corner climbs the turnbuckle. Punch, Kick or Jump selects a different dive. A throw onto the table breaks it.

The 23 stable roster entries include three Young variants and Mike McMahan. Enter ABACABB or the Konami sequence at the match desk to unlock them. The last completed local session is replayable from its input recording. Records, unlocks, sound settings and the last replay are stored on the device.

## The federation grounds

![Arriving at the Turkey Dome booking desk in the running game](public/highlights/showground.jpg)

[Enter the showground](https://frwf2.ja1.io/?mode=ground). Walk or run to a marked entrance. Tap the map or press Grab to track a booking. The arrow at your feet points toward that gate. Oaks and layered ridgelines surround the concourse. A host stands at each entrance, and the venue call gives the opponent, stipulation and objective. Press Action to sign in. The last gate and tour record belong to the selected wrestler on this device.

| Booking | Landmark | House spot |
| --- | --- | --- |
| Backyard Fight Pit | Canopy and timber fence | Link two strikes into the booked wrestler’s chain slam |
| Backstage Fight Club | Loading bay, steel roof and road case | Send the opponent through the table |
| FRWF Underground | Barricaded club entrance | Connect with loose gear |
| Turkey Dome | Gabled barn and stacked hay bales | Land a top-rope attack |
| FRWF Arena | Domed roof and marquee lamps | Land a turnbuckle rush |

Walk to the **Training Hall** to enter a drill from one of three mats. Completing it lights that mat for the selected wrestler. Return from practice to the same concourse.

A venue win and a house spot are independent. Even a losing wrestler can bring home the spot. Earn all five to open the Federation Cup at the separate marquee. Winning rotates the opponent for the next challenge and adds a cup to that wrestler’s record.

## Inside the ring

- **Call a shot.** Hold a direction and tap Punch or Kick. Right and left punches select the corresponding hook. Hold Guard to access a second set. In rules 21, a neutral press selects a suitable authored move from range, momentum, stamina and recent choices; older recordings retain their original chain order. Open **Move list** at the match desk for both strike and grapple controls.
- **Link clean hits.** Punch, punch, kick earns One-Two Boot when all three connect within the combo window. Fourteen restored FRWF recipes have different finishers. Ordinary kicks spend balance, leading from a check to a stagger or a fall.
- **Turn a grip around.** Tap Grab during the reversal window to escape. Hold Guard and tap Grab to reverse control. From a ring tie-up, hold Run and tap Grab to send the opponent to the ropes. The returning wrestler can time a strike. Long throws from a grip have a brief late counter. A shoulder carry has its own escape window before release.
- **Ringside Wreckage.** In a tie-up or beside a downed opponent, press Lift / Gear (F or R3) and steer. Use the carry table above to select range and direction. An outward powerbomb near the ropes can reach the announce table. The defender can press Grab on the escape cue.
- **Loose gear.** Pick up the folding chair or galvanized bin with Lift / Gear. Punch swings it, Kick throws it, and Lift / Gear sets it down. Intact tables, pallets, barricades, speaker stacks, work lights and ring steps react to body landings. A clean fall elsewhere leaves a surface mark. Breaking a work light dims its side of the arena.
- **Take flight.** At a corner, neutral Action climbs. From the perch choose Punch for the elbow, Kick for the missile kick, or Jump for the crossbody. A missed dive leaves the attacker open. Two confirmed strikes followed by a close grapple and Punch or Kick enter that wrestler’s chain finisher.
- **Tour the five venues.** Each showground entrance lists a house challenge. Earn it during the booked bout and return to the map for a gold marker. A house spot and a venue win are recorded independently for each wrestler.
- **Tornado Tag.** Select both partners. The first pin or knockout wins for the team. When your teammate has an opponent tied up, get close and press Action for a tandem powerbomb. If a teammate is covered, get close and press Action to break the count. A time decision uses combined team health.
- **Midnight Gauntlet.** Four opponents, one saved run per wrestler. Between wins, tape up for health or play to the crowd for hype. After the opener that choice books a backstage Brawl or a Dome sprint. A defeat ends the run. A fourth win earns a crown.
- **Over the top.** In a ring-equipped battle royal, use Corner in a tie-up to send the opponent over the ropes. The defender can press Action on the apron cue for a rope save. Eliminations leave the other competitors in play.
- **Contact and wear.** A clean head hit, body shot, low strike and guarded hit each have a different physical response. The striking limb and shoulder transfer weight at contact, and larger wrestlers absorb more of the displacement. Sweat develops over the bout. Optional facial marks accumulate on the side struck.
- **Work a corner.** From a secured tie-up, press Corner (R or LT) and aim for a turnbuckle. Press Punch or Kick after pad contact for a splash. A defender who dodges on the cue slips clear and the attacker hits the pads. A clean splash opens a cover. Both roles have training drills. The crowd reacts to changing control and big moments, and repeated strikes draw a smaller response.
- **Book the rules.** Choose one fall, two out of three, a 60-second sprint or a two- or five-minute Iron Man match. Brawl disables pins and the time limit. At zero health a standing ten-count begins. The defender can earn one comeback by pressing Action on three different highlighted beats.
- **Build a wrestler.** Open the studio, choose the source rig, movement style, balanced build and two gear colors. Publish to select the wrestler and get a share link. The shared catalog runs on the Worker. Title runs, venue victories and full input recordings stay on the device.
- **Replay the impact.** Use Impact replay at pause or result to see a real recorded exchange from ringside. The controls menu includes blood and automatic replay settings. CPU opponents adapt to observed tactics during a bout.

## Online wrestling and shared creations

- **[Online Tag](https://frwf2.ja1.io/?mode=online-tag)** needs four players. Share the same guest link with three friends. They join as the other captain, your partner, then the other captain’s partner. All four wrestle at once. In private singles and tag, everyone must vote for a rematch within 90 seconds of a normal result.
- **Connection rules.** A lost socket during play pauses the match. The tab automatically attempts to reclaim its seat within a 12-second server window. Keep the tab open. Leaving or navigating away forfeits the match for that side. Switching tabs preserves the seat. Reloading loses its temporary ticket.
- **[Ranked singles](https://frwf2.ja1.io/?mode=ranked)** is a beta queue for two live players using original roster stats in the Dome. Both must join within 30 seconds. Each browser profile starts at 1,000 Elo with K = 24. Only the room reports the decision. The [public top ten](https://frwf2.ja1.io/api/ladder) shows badges, wrestlers and records. Clearing site data loses access to that identity. No verified player accounts or prizes are involved.
- **Wrestler studio.** Search published creations by name or build and import them to your roster. The first publisher of a new design can withdraw and restore its public listing from the same browser. Earlier designs have no retroactive ownership claim. Withdrawn designs remain on devices that imported them. Reporting hides a design locally and queues it for review. Reports require human review.

## Source and preservation

The new simulation, input loop, renderer, showground, replay and room implementation live in this repository. The roster, signatures, strike and kick chains, move timings, stats, original artwork and selected character-fitting functions come from FRWF. Imported data retains its source IDs.

The **heritage** submodule pins the complete private original at `7b11c651b4d881f51f0581bfc4b0b412e327d2b7`. It includes authoring files, variants, historical captures, licenses and the earlier playable implementation. Archive access requires permission to the source repository. The full inventory reconstructs its exact Git tree ID. The independently bundled runtime art has a second manifest verified against its original Git blob IDs. Artwork outside that runtime set is retained through the source pin.

```sh
npm run verify:art
npm run verify:archive
git submodule update --init --checkout heritage
npm run verify:archive -- --bytes
```

The ten new static GLBs can be rebuilt from the supplied Archive 2 ZIP. With Python, NumPy 2.3.5 and Pillow 13.0.0 installed, run `python tools/pack-venue-kit.py "/path/to/Archive 2.zip" --check` to reproduce every shipping digest without writing files. Omit `--check` to regenerate them. The source models retain their own materials. In-game movement, damage and debris use authoritative match state.

To regenerate authored match data from that checkout, run `node tools/import-catalog.mjs`. Original notices accompany the pinned material. The historical posters have their original provenance in `public/archive/manifest.json`. Sound attribution lives in `public/audio/provenance.json`. Keep per-asset rights with the sources.

## Architecture and acceptance

- `src/simulation.js` advances a deterministic 60 Hz model. Local matches, input replays and the authoritative room use the same rules. Rules 21 shares human context selection and startup/recovery acceptance through `src/context-command.js` and `src/command-queue.js`; room ingress retains a bounded FIFO of complete press snapshots.
- `src/actors.js` fits the original meshes and builds a runtime bone hierarchy. The renderer draws action poses, hit reactions, holds, throws and falls from simulation state. Two-bone leg and arm solvers plant support feet and aim the hands at the opposing rig during a tie-up. Eleven choreography variants build on four load and landing patterns. Timed limb contact, individualized guard and gait profiles, and an interpolated camera keep animation independent of the simulation.
- `src/arena.js`, `src/scenery.js` and `src/showground.js` stage the venues, archival crowd and props. The roster loads on selection.
- `edge/worker.js` serves the game and assigns two or four seats and issues reconnect tickets for the match. Each player sends controls. The room owns damage, outcomes and the clock.
- `wrangler.jsonc` configures an isolated Worker with static assets and five SQLite-backed Durable Object classes for rooms, the public wrestler registry, cached corner advice, the ranked ladder and Fight Lab. The Workers AI binding is production-only. Cloudflare Workers Builds checks out `main`, runs `npm run build`, and deploys the Worker and assets together. The original-game archive can be checked out explicitly for preservation work.

```sh
npm test
npm run test:rooms
npx playwright install chromium
npm run test:browser
npm run check:edge
npm run test:live
```

**Corner coach** opens from Move list or the results screen. After a match, the corner chooses a focus from the outcome and your hits, blocks and falls. The local game serves the authored playbook. In production, Workers AI selects an approved coaching cue. The game supplies every move and button instruction from its playbook. The federation shares notes for seven days. Choose **Practice this drill** for a confirmed One-Two Boot, an Irish whip to the ropes, a standing-count comeback, a switch, a submission, an escape or one of the original drills.

Venue plates are generated from the supplied originals at 640 and 1280 pixels. AVIF-capable browsers select AVIF, with a WebP fallback at both sizes. Fingerprinted variants and application bundles are immutable, HTML revalidates, and room and creator responses are uncached. The alternate [workers.dev endpoint](https://plathorm-frwf-2.phear.workers.dev) serves the same live federation.

Production uses GitHub-connected Workers Builds for this repository. To verify a rollout, match the commit shown in Cloudflare Deployments with the green GitHub acceptance run, then open the [live release record](https://frwf2.ja1.io/api/release). It returns the package and rules versions, Worker version ID and creation time without caching. Exercise the practice booking and a two-seat invitation at the custom hostname. For a regression, restore the last verified Worker version and its assets through deployment history, then check the release record and a fresh room. The current release retains previous replay rules and adds no destructive Durable Object migration.

The **Live federation** workflow checks the custom domain on pushes to main. It waits for Workers Builds to roll out, verifies the package version, simulation rules and Worker metadata, loads the current match desk and JavaScript, and reads the public ladder and catalog. Next it checks the corner coach and creates one isolated private tag room. Four sockets join, one reconnects, then a forfeit closes the booking. Chromium watches the production demonstration and plays the drill with L, Q and J. Screens from this run stay in the ringfall-production workflow artifact for 14 days. This check leaves the public queue and creator listings alone. The separate npm run test:live command only reads public data. The package version alone cannot distinguish two builds of the same release. Verify the Workers Builds commit and Worker version ID as well.

The remaining animation, network and playtesting gates are tracked in [ROADMAP.md](ROADMAP.md). The release uses procedural posing on preserved rigs and photograph-derived materials. Device frame-time percentiles, blind roster recognition, wider-area network testing and final likeness review remain open.

### Build evidence

Run `FRWF_FULL_CARD=1 node --test tests/exchange.test.js` for 250 seeded matches against five player input patterns, plus targeted contact and escape checks. Run `node tools/roster-sweep.mjs > bouts.csv` for both orders of every distinct matchup in every venue. The report includes game time, finish, first five selected events, counters, low strikes, inside attacks, bleeding and fan outcomes, plus a replay link for hard bouts. The game clock is independent of render rate and local pace.

The release suite covers standing strikes and partial balance loss, initiative reversals, rope returns, five venue bookings, sharing, three room protocols, input replay, Brawl, multi-fall scoring and the actual browser controls. The Game acceptance workflow checks the archived assets, simulation and isolated Worker, with the Chromium flows distributed across three isolated runners. The simulated card in npm test runs 36 seeded matches in each of seven formats and checks for stalls and non-finite fighter state. It reports simulated seconds and uncompressed sample bytes. Use npm run check:edge separately for a Wrangler dry run. The release art manifest covers 132 original runtime files plus 24 selected assets in `public/kit`. The preservation inventory verifies 6,936 original entries.

The new rope-return film captures a continuous simulation controlled by two scripted seats. Its hooks, confirmed combo, reversed grip, rope contact and return strike come from ordinary input. The Dome Powerbomb clip shows 111 consecutive rendered frames at 30 fps from approach through cover. The original exhibition movie shows 200 consecutive frames of a seeded simulation sampled at 20 frames per second. It documents animation and camera behavior. It is an offline capture, so hardware frame-rate and network-latency measurements remain open.

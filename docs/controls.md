# Contact Repair 0.5.1 · controls

## Fast entry and adrenaline

Choose **Play now** for a normal local singles match with the displayed pair, or **Play with friends** to create a two/four-player private room or paste a room invitation. **Customize match**, **Practice**, **More ways to play**, and **Install & play offline** expand the complete existing options. Shared matchup and direct setup links open the relevant section automatically.

**Controls → Adrenaline boost · match rules** tunes the new-match policy. Defaults: health at or below 25%, fatigue at or above 75%, opposing health at or above 50%, a seeded 0–2-second eligible wait and 10 seconds of fatigue immunity. Opponent fatigue does not matter. Only one wrestler receives the boost across the match; the visible badge counts it down. Original fatigue returns afterward, and damage/knockdowns still apply. [Full rules, scope and recording behavior](FAST-PLAY-AND-ADRENALINE.md).

**Current feature-freeze control contract:** [Gameplay coverage](GAMEPLAY-COVERAGE.md), [actual browser/device acceptance](TESTING.md). Existing mappings retained. Local assisted Grab-to-Throw and native Grab-to-release must be labeled according to actual context. The current guide is not a new device qualification.

**Rules 39. Physical device testing remains open.** This guide follows the current input map and authority contract. The [validation record](evidence/0.5.1-validation.md) separates tested scenarios from remaining work. Published replays and old invitations retain their own rules; the [Ultra](ultra.md), [Breakneck](breakneck.md) and older release guides describe their original releases.

## Environmental chains

In a fresh match, approach the paired touring cases, lighting tower, intact loading ramp, table, pallet, rail, stack, step unit or striped wall, cage or oak with empty hands. Leave the ring first in either Dome. [Routes and checks](evidence/free-climb.md) · [Mesh routes](evidence/mesh-physics.md)

In all five venues, climb the two touring cases or the lighting tower. In the Yard, walk across the two case lids and choose **Hop Pallet**. At ringside in Turkey Dome, jump from the tower to the rail. A checked defender can break the rail and bring both wrestlers down. [New routes and physics](evidence/paired-physics.md)

In the Yard, choose **Hop Ramp** or **Hop Pallet** on the table. Punch still launches the elbow. Use the stick to walk along the slope and around the cutout. The loading ramp also appears backstage and underground. At ringside, approach a clear edge of the steps and walk across the treads.

| Goal | Input |
| --- | --- |
| Get up | **R / LT** or **Climb**. A single press climbs automatically for 10 stamina. |
| Control a climb | Up climbs, down reverses, left and right traverse the face. After steering, release to hang. Hold Guard to pause. On top, steer within the usable surface. Run speeds up the ascent or walk. |
| Jump across | Aim and tap **Space / RT**, or tap a named **Hop**. Once high enough, you can leave mid-climb. A hop costs 9 stamina. From the top you can also jump into clear floor space. The destination is fixed at takeoff. |
| Contest a ledge | Aim at the occupied support. A check can knock a rival off or collapse the surface. To defend, move away or hold **I / RB / Guard** on top at least five ticks before contact with 8 stamina. From the ground, use Grab to interrupt a nearby climb. |
| Dive | Centre the stick and Jump for a crossbody. Punch, Kick and Grab launch an elbow, diving kick and splash. A confirmed hit after a transfer earns extra hype. |
| Return to the floor | **E / Action** or **Climb down**. The automatic return starts after four seconds at rest or fifteen seconds on a single support. |

A standing hit into the rails can set up a grab on the rebound.

A clean object swing opens **Shove**. A clean shove opens **Swing**. Either can lead to **Throw**. Use a fresh press during recovery. The other wrestler can block, evade or interrupt. In a rear chair setup, Dodge early or use **Guard + Grab** when **Counter drive** appears. [Venue map, timing and tests](evidence/environmental-chains.md)

## Reviewing a combination

In Controls, enable **Show frame time, input queue and press to pose**. In a local match, tap Punch five times. **Last taps** shows up to five presses from the last five seconds in order. A move name means that move started. A guard or miss can still prevent damage. Stopped presses include a reason when available. Room inputs stay unconfirmed without a local decision.

**Press to pose** measures from capture to submission of the first moving strike pose. A buffered follow-up includes the time spent waiting for the prior move. After five samples, p95 summarizes the most recent 60 samples at most. Display latency is outside this measurement. The readout refreshes on a measured strike, after 30 frames or on the first frame to bring the interval to at least half a second. It uses up to 180 frame times for the frame statistics.

## Five finishing combinations in Open Rules Exhibition

From the match desk, choose **Open Rules Exhibition**. These routes finish with existing authored moves. They are available in that local rules-39 mode; ordinary Quick Match, training drills, rooms and archived recordings keep their existing recipe books.

| Finisher | Punch/Kick recipe | Default keyboard sequence |
|---|---|---|
| Lightning Hook Kick | P–K–P–K–K | J, K, J, K, K |
| Skyline Leaping Roundhouse | P–P–P–K–K | J, J, J, K, K |
| Rolling Thunder Boot | P–P–K–K–K | J, J, K, K, K |
| High Arc Roundhouse | P–P–P–P–K–K | J, J, J, J, K, K |
| Railway Clothesline | P–K–P–P–P | J, K, J, J, J |

Use separate presses, with Guard and Run released and the stick neutral at each finishing choice. Earlier strikes must actually connect against the same eligible opponent, and the confirmed prefix must remain inside its continuation window. Rolling Thunder first earns **Double Piston** at P–P–K–K; an unconfirmed button string cannot skip that step. Custom key bindings take precedence.

Every component strike spends its own stamina. The final choice still checks reach, reserve and target state. A block, miss or incoming interruption can break the sequence; the table does not guarantee a hit or an automatic follow-up. After recovery, use a fresh press. [Native route checks and remaining visual qualification](evidence/evidence-enhancements-2026-12-23.md).


## Catching your breath

In a new local singles, gauntlet, tag or battle royal match, release Guard and Run to recover stamina. The thin meter under health shows your reserve as a percentage of your wrestler’s own maximum. Each meter exposes the wrestler’s name and percentage to screen readers.

| What you do | Stamina per second |
| --- | ---: |
| Stand still | +18 |
| Walk at full pace | +13 |
| Lie still after landing | +10 |
| Hold Guard | −2.2 |
| Run | −3 |

On new local cards, resting earns up to three extra points per second below eight stamina. The bonus tapers to zero at eight. Raising Guard takes at least four points. Once raised, you can hold it down to one. Keep holding through exhaustion and Guard returns at four without another parry attempt. If you see **Guard down**, the button can still be held while your wrestler is unable to block. Stand still or walk until **Guard up** returns.

A light stick tilt recovers more than a full walk. Up to 30% stick travel counts as walking even with the Run trigger held during free movement. Staying down lets you rest but leaves you open to a cover or ground attack. Crawling spends stamina. Starting a rise, a hold or an attack ends the rest. You cannot earn the cost of a move on the tick you press it.

When you back away and punch, keep holding the direction to check an advancing opponent with a shorter step. After a block or miss, release Guard and tap Punch or Kick promptly. A neutral press favors a strike that can reach the opponent before recovery. You still need the distance and timing to connect. Training, online play and older recordings keep their recorded rules.

## Striking after a dodge

During the last six ticks (100 ms) of a backward dodge or a missed standing Grab, tap Punch or Kick once without Guard or Run. The strike starts when recovery ends if the original opponent is still upright and available on the same floor. You still have to be in range to hit. Guard or Run cancels a waiting strike. A second tap during this window cannot queue another strike. A timed lateral weave keeps its own return controls. The coach shows **Queue Punch or Kick** during the opening, then names the waiting strike. A queued strike still needs enough stamina to start.

## Quick steering

With air momentum enabled on a new local card, steer against your travel as your boots meet the floor to shorten the slide. The landing keeps its original timing. Steering with the jump or across it leaves the forward slide unchanged.

Under rules 39, a quick left-stick flick observed between simulation ticks can still move the fighter for one tick. Hold L3 during the flick to request a run. The flick expires after 95 ms. A held direction, Guard or a queued attack takes priority. Releasing a stick that already moved the fighter adds no extra step.

## Six primary controls

| Intent | Default keyboard | Standard controller | Phone/tablet |
| --- | --- | --- | --- |
| Move / Run | WASD or arrows / hold Shift | Left stick / hold L3 | Drag the stick; its rim requests Run |
| Punch | J | A | Punch |
| Kick | K | B | Kick |
| Grab | L | X | Grab |
| Guard | Hold I | Hold RB | Hold Guard and tap an attack with a second finger, or slide from Guard and release on a primary attack or named choice |
| Action | E | Y | Action, named for the available context |
| Jump / Pin | Space | RT | Jump / Pin, named for the available context |

When a rival beats the wind-up, **Kick interrupted** or **Punch interrupted** appears during hit stun. The feed still names the hit you took. A simultaneous exchange and a blocked strike have their own outcomes.

A distinct press requests a distinct attempt. A held attack is one edge. A queued attempt can be interrupted, canceled, rejected or expire; it is not a guaranteed hit. The input direction and modifiers belong to the moment of the press. The authority owns starts, cost, reach, defense and impact. The picture must show a separate extension and recovery for each started attack, including successive uses of the same move. Missing a contact and losing a press are different failures.

The intended ordinary exchange is: approach, tap Punch five times, see each accepted hand attack or its explicit terminal outcome, then recover or defend. Repeat against a guard, a retreat, inside a tie, during recovery and from both seats. The headless tests cover selected cases; physical phone/tablet/controller timing and the complete normal-input browser matrix remain pending.

### Reading a defense

Hold **Guard**, **I** or **RB** for sustained cover. A quick tap of the on-screen button or **I** requests ten ticks of cover on current rules. The controller keeps its single press for timing and chords. Repeated taps do not renew the timed catch during its cooldown. A follow-up attack uses the modifiers held when you press it.

Look beside each wrestler's name. **Guard up** means the wrestler has raised a defense. A green response identifies a block, parry or evasion. **Guard broken** means the defense gave way. The Guard button lights up when your standing cover is active. You can still take chip damage. A committed attack, low stamina or hit stun can prevent cover.

### Riverbend clutch and Claw choke

The row of standing attacks clears during the hold. The button under the meter follows your role and lights up when a press can count.

- **Break hold** uses Grab. In a live struggle, tap repeatedly and release between taps. A well-timed press in green earns a bonus. In the **Beat the hold** timing drill, tap once in each green window.
- **Tighten hold** uses Action. Tap once in green to apply pressure. The button waits for the next beat after a successful input.

### After a knockdown

The pad follows the wrestler you control. Standing attacks, Jump, Headbutt and the More tray disappear on the floor. The standing player keeps the existing ground attack menu.

- **Get up** uses Action. The game remembers an early press through the fall. Steer with Action to choose your direction or tap **Roll + rise** for a clear route away from the opponent. Hold **Guard on rise** to cover as you get back to your feet.
- **Crawl** appears on the stick when movement is available. Steer without pressing an action. The training drills keep their scripted positioning.
- **Rise punch** and **Scissor kick** use Punch and Kick. After the initial fall, look for an upright opponent on the same floor. Rise punch reaches up to 1.44 metres and costs 12 stamina. Scissor kick opens below 1.56 metres and costs 11. An opponent who moves away can still make the attack miss. Starting a normal get-up closes those attacks. The original numbered and direct shortcuts still work.
- **Roll clear** is a Dodge against an incoming dive with enough room. Against a drop, tap **Roll away** early or hold **Block**. During a drag or mount, look for the timed grip break, escape, kick off, bridge or reversal. During a cover, wait for the escape controls to appear, then tap to fight the pin. The pad returns to normal when you regain your footing.

### Climb and attack from above

- Walk into a turnbuckle and tap the gold **Climb corner** shortcut. Use **Exit ring** separately. If Cover is available, the climb shortcut can still select the post.
- In new local matches you can stay on the turnbuckle until you choose to leave or an opponent knocks or pulls you off. At the top, look for gold **Ringside** choices when the opponent is outside and in range. Punch launches an elbow, Kick a dive kick, Jump a crossbody and Grab a splash. Release the stick for the standard dive. Hold Guard for available flips. The opponent can still move or defend. **Action** climbs down.
- Approach a marked wall, cage or tree from its accessible face, or step up to an intact supported object with empty hands and at least ten stamina. Look for **Climb** followed by the support name. When the primary Action button also reads **Climb**, it takes the same route. Occupied or broken supports cannot be mounted this way.

## Additional calls

| Intent | Default keyboard | Controller / touch access |
| --- | --- | --- |
| Headbutt | H | D-pad Up; Headbutt in the extra controls |
| Fly | U | Start; Fly in the extra controls |
| Explicit Throw | Y | Action or named Throw in a grip; Throw in More |
| Kung kick / Smack | V / B | RB + D-pad Up / Left; named extra controls |
| Slam / Drag | N / M | RB + D-pad Down / Right; named extra controls |
| Dodge / Corner | Q / R | LB / LT; More |
| Lift or set down gear / Taunt | F / T | R3 / View; More |
| Named calls | 1–4 | D-pad Left, Down and Right select the first three; tap the move strip |

### Automatic contextual choices

Current-rule matches show the relevant move strip with **More closed**, including on touch screens and short desktop windows. Its buttons send the existing native commands. Holding Guard changes the relevant object, carry, grip or aerial choices; keep holding the primary Guard control to defend.

You can slide from **Guard** onto a named choice such as **Set chair**, **Irish whip** or **Flip elbow** and release to select it once. The choice keeps the action shown on the button. Releasing a canceled touch does not select an attack.

With a button focused, **Space** or **Enter** activates that button. Focused **Guard** toggles a separate hold: activate it again to release. This also supports assistive click activation. Leaving the active game or losing window focus clears that hold. The ordinary **I** key and touch holds remain independent. Away from a button, Space keeps its Jump binding or your custom assignment.

| Situation | Visible choices and limits |
|---|---|
| Beside a loose chair or bin | **Pick up chair/bin** appears only within pickup range, on the same surface, while the object is available. A downed opponent within lifting range takes Gear priority; step away from that opponent to collect the prop. If movement could leave pickup range, change the nearest prop or bring a falling opponent into lifting range, a brief cue asks you to settle your footing. |
| Holding a chair or bin | **Sweep**, **Overhead**, **Throw**, and **Drop**. Hold Guard for **Set**. Punch sweeps and Guard + Punch swings overhead. Drop and Set release the item without attacking or spending stamina. Punch and Kick also name their object actions. |
| Carrying an opponent | Four named releases; hold Guard for the alternate four. The cue identifies the aimed landing surface. Releases that cannot finish before the hold runs out of stamina are disabled with a low-reserve explanation. A queued release exposes **Cancel release** while cancellation remains legal. Steering changes the actual landing, and contact determines the result. |
| Guarding in a settled front grip inside a ring | **Irish whip**, **Corner whip**, **Slam**, **Release hold**. Battle royale uses **Over ropes** for the corner command. Guard + Action retains the takedown; the usual inside strikes and throws remain in the unguarded bank. |
| At an eligible ring edge or corner | **Exit ring**, **Return to ring**, and **Climb corner**. Running and rebound attack contexts keep priority. A cover, occupied hold or committed transition can prevent traversal. Beside a downed opponent, the explicit inward Climb choice can coexist with primary **Cover**; primary Punch/Kick retain ground attacks. Open Rules' advanced ground bank remains available, with climbing in its guarded bank. |
| Climbing or perched on a corner | The affordable in-range **Elbow**, **Kick**, **Crossbody** and **Splash** choices, including when a held prop survives the climb. Hold Guard for the native flip variants; equivalent splash inputs do not create duplicate buttons. On fresh local cards, a ring-post perch has no expiry: remain there until choosing a dive or **Climb down**, or until an opponent forces an exit. Primary Action remains **Climb down**, with no stamina cost. Climb down to recover stamina. Other scenery climbs retain their separate rules. |
| Challenging a perched opponent | **Pull off ropes** appears when a neutral Grab can reach the climber and you have the required stamina reserve. A committed reach warns the climber, who keeps the eligible dive and climb-down choices. Moving, diving, interruption or a changed target can still defeat the reach. |
| Hanging from the apron | **Pull back in** appears only during the existing recovery window. A late press cannot rescue a completed fall. |
| Beside a downed opponent in reach | Punch selects **Elbow drop**, Kick selects **Leg drop**, Guard + Kick selects **Head plunge** and Guard + Punch selects **Mount**. In local Open Rules, the unguarded move strip offers available directional Slam attacks, including **Stomp**. |
| Defending a ground exchange | Legal **Roll away**, **Slip free**, **Break grip**, **Kick off**, **Bridge out**, or mount escape/reversal choices appear for their actual window, stamina and clearance. |

A button is checked again when pressed. If the opponent, ownership, action instance, timing or affordability changed since it was drawn, that stale shortcut is refused rather than rebound to a different move. A legal attempt still permits a block, dodge, miss or interruption. Archived-rule recordings retain their original control behavior.

Directional primary controls keep their own target selection. A neutral pickup shortcut and a directionally aimed Action can therefore have different legal targets. The displayed labels and stamina checks account for that difference, including Guard and running drain on the next native tick. In a crowd, a shortcut cannot silently switch to another opponent between its display and the press.

Existing deliberate key bindings retain their actions. Extra commands use an unbound fallback key; they do not overwrite a custom primary binding. **U is Fly and Y is explicit Throw in a fresh profile.** Guard modifies a move while also providing defense in eligible states. A menu button and an attack button must not share one physical press after focus changes.

## What the same buttons mean in context

| Situation | Required behavior |
| --- | --- |
| Standing in reach | Punch selects a hand strike; Kick a leg strike. Headbutt is explicit. Direction can call a deliberate variant; neutral assistance uses range, motion, fatigue, history and affordable choices. |
| Running at a standing rival | Punch, Kick and Grab select eligible running entries. Named Smack, Kung, Headbutt and Fly retain the twenty Breakneck running/air routes. Their committed flight line can miss; assistance does not guarantee contact. |
| Ordinary front or rear tie | Punch/Kick remain inside hand/knee work. Action, Throw or Slam owns an explicit release. Grab releases your own ordinary tie. A context label must explain an unavailable choice. |
| Committed eligible Slam | The separate Sling/Drive window accepts Punch/Kick as an explicit release choice. The defender sees the called lane only when it becomes public and can answer within its window. This named window is distinct from an ordinary clinch. |
| Airborne | An early Punch/Kick changes the attack; Grab can request an eligible catch. Stamina, timing, spacing and counterplay still apply. |
| Opponent falling or down | A fresh legal input may request an elbow, leg drop, mount, drag, lift or cover. A spent standing string must not become an unrelated ground attack. |
| Under a cover or held down | The UI exposes the legal escape, roll, kick-off, guard or bridge context. A closed window must not pretend a blow started. |
| Near ropes or a post | Action can exit, re-enter, climb or step down when eligible. Corner/Grab commands use the intended post or rope direction; they must not teleport through scenery. |
| Beside a portable object | Action/gear handling acquires an eligible object with a visible interruptible gather. Held gear, set-down and release use their own stages. Contact and damage follow actual authority events. |

At a crowded boundary, deliberate direction and action category take priority over a surprising flourish. Context assistance should choose a useful legal variant from the player's intent and visible state; it must not read hidden enemy inputs or turn a Punch into a throw without the explicit release context. The Bayesian reads are bounded authored filters, not a guarantee that every chaotic input has been correctly inferred.

## Open Mat Practice and local Open Rules

Beside a downed opponent, hold **Guard** and tap **Punch** to pounce. In Open Rules, up to three Punch or Kick taps during the approach carry over in order. A block, escape, dismount or loss of control clears the rest. A fresh attack or hold on a ready beat replaces the waiting taps. In Practice, wait for the coach to offer the mounted choices.

| Mounted choice | Default key | Stamina | Ticks to contact | Recovery ticks |
| --- | --- | ---: | ---: | ---: |
| Head shot | J or 1 | 4 | 6 | 7 |
| Body hook | K or 2 | 5 | 6 | 7 |
| Smack | B | 5 | 6 | 7 |
| Elbow | N or 3 | 8 | 10 | 11 |
| Headbutt | H or 4 | 9 | 12 | 12 |

At 60 ticks per second, a Punch takes 100 ms to reach contact. The shortcuts reappear after recovery if you can still pay for them. Grab (L) starts a hold for 9 stamina. Tap Grab again to release it or Dodge (Q) to dismount. An uninterrupted hold applies pressure every 18 ticks. Upkeep costs 1 stamina every 45 mount ticks, or 3 during a hold. A strike paid for with the last stamina still finishes unless interrupted.

**Under the mount**, hold Guard to block for 4 stamina. With 6 stamina, use Grab without Guard, Dodge, Action or **Kick off** to escape between strikes, during a hold or with more than four ticks left before contact. After blocking a mounted follow-up, **Bridge** on Kick or Guard + Grab reverses the mount for 9 stamina on ticks 3–10 after the block.

## Retained local presentation and rematch tools

**Run + Action assist:** in eligible local singles, hold Run and use Action from its runway distance. Steering, Jump and a later attack choice select among the retained Surge routes. Guard or pulling away can cancel the run. The assist remains optional in tuning and is separate from room, replay and training input. Its commands are recorded as ordinary actions.

**Film room** has eleven scenes. Try [recovery](https://frwf2.ja1.io/?film=recovery&frame=129&angle=side) or [the exchange](https://frwf2.ja1.io/?film=trade&frame=9&angle=reverse). Press **Impact** to return to the recorded event without changing angles. Select a shot, pause, step one simulation tick, scrub, switch Side/Reverse/High/Tight, or play at a chosen speed. Check the actual approach, contact, load, release, fall and return to control. Clean overlays and a still-frame seek help review geometry; they do not replace normal-speed play.

**Local tuning:** six consecutive Fire/Ice activations open the local panel. Camera, exposure, detail, hair, crowd, blood and playback preferences do not grant server privileges. Existing local hand-speed and impact settings can alter perceived pace; record them in a bug report. Online authority and training timing keep their own clocks. Blood-off, reduced motion and performance settings must take priority over optional effects.

**Saved matchups:** replay an opening with its seed and designs, or choose a new seed. A shared link exposes the names and designs in its fragment to its recipient. Reusing a seed repeats the opening, not the player's later choices or a guaranteed winner.

## Ringside captions

Turn on **Controls → Ringside captions** for short calls after major events, including throws, reversals, escapes and adrenaline. The line appears below the clock on desktop and touch screens. A hit or block keeps its own result line. Calls leave room for the grip and pin meters and disappear during Training, menus and highlight playback. Turning them off leaves combat results and coaching in place.

## Recovering the arena display

If **Arena graphics unavailable** appears before a new booking starts, choose **Retry in Performance mode** to try the same booking on a new canvas. In a room, the game keeps the same connection and uses the latest available frame. An imported recording still uses the existing playback entry.

If the display disappears, leave the **Restoring arena graphics** dialog open to wait for the browser. The game releases held controls. Local play waits, including a saved replay. **The room clock continues online.**

In an active current-rules match you can also choose **Retry in Performance mode**. The game checks a new canvas before switching, keeps a manual pause in place and preserves your graphics choice for the next booking. If the new canvas cannot draw, close other graphics-heavy apps and try again. **Match desk** leaves the match. Historical playback, highlights and free exploration keep the existing automatic recovery and exit controls.

## Report a broken exchange

Record the package/rules identity, matchup, venue, seed/opening, seat, input order, direction/modifiers, device/browser and relevant tuning. For replay defects include the shot, camera and tick. Distinguish input captured, attempt started, hit/blocked/missed and visual motion. Keep failed cases; do not count every button highlight as a moving attack.

Current qualification must cover keyboard, mouse activation, multi-touch, orientation change, controller edges, remapping, focus loss, browser switching, reconnect, room stalls and release/cancel boundaries. A passed headless case or Chromium emulation is narrower than a physical phone/tablet result. No voiceover work is part of this control pass.

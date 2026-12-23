# FRWF2 acceptance and user testing guide

Prepared for Michael Barbine, December 22, 2026. Reference source: `692afc48988cbd96139c389920be06b891aec1f9`, package 0.5.1, rules 39. This is the test specification, not a record that these tests have passed. The eventual test invitation must identify the exact candidate and deployed build.

## What I must finish before asking you to test

I expect the game to perform the action you deliberately requested, show the whole movement, make contact where the result says it made contact, give the other wrestler the appropriate response, and return control cleanly. A successful event counter with a frozen, sliding or disconnected body fails that expectation.

Every F00–F10 batch must have an engineering disposition of **accepted, pending user testing** before the full user pass starts. That means its implementation, integration, applicable automated checks, actual browser journeys and agent visual review are complete on the candidate; no known blocking defect or missing engineering evidence is passed to you as exploratory work. The handoff must contain the candidate identity, exact evidence links, remaining user decisions, and this guide. A test that was unavailable is **not run**, not accepted. An older screenshot or a different graphics preset cannot certify the current candidate.

Keep three separate fields: **engineering acceptance**, **user result**, and **release approval**. Your full pass is the second field. F10's engineering package can be ready for that pass while final release authorization remains withheld. This wording must not silently close the existing physical-device, human-review or production gates. The current batch definitions and broader release requirements are in the [execution roadmap](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md).

## Candidate, settings and evidence

Before each session record candidate SHA/build, URL, rules, device, OS, browser, controller, viewport/orientation, graphics preset, effective render dimensions, sound/blood/reduced-motion settings, wrestler IDs, venue, mode, opening/seed when available, and controlled seat. Preserve the opening or recording supplied with each regression case.

Use **Controls → Graphics → High detail** for the visual baseline, at **1×**. Record your actual normal configuration as a second baseline if it differs. Keep resolution, animation diversity, effects, crowd and geometry unchanged between performance comparisons. Existing software-browser tests often select Performance; those results do not establish this quality-preserving baseline. Measure with capture off, then repeat separately with video for visual evidence. Slow playback is for inspecting a failure after the normal-speed run.

Unless a case says otherwise: choose **Your wrestler: Chad**, **Opponent: Dale**, **Venue: FRWF Arena**, neutral stick, fresh stamina, and keep **More closed**. In Training camp, choose the named drill and press **Start drill**. For customized ordinary play, choose **One on one** and press **Enter the ring**. **Quick match** uses its own normal singles setup in FRWF Arena; it does not test an advanced venue selection. These paths and drills come from the [live menu](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/index.html) and [venue/drill registry](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/src/league.js).

For each repetition record **pass**, **fail**, or **not run**. Count visible attempts separately from hits, blocks, misses and interruptions. A legal miss is not a lost input. A rejected supposedly eligible press requires investigation. Do not repeatedly press until a result appears and then count the case as passed.

### Actual default controls

| Intent | Keyboard | Standard controller | Touch |
|---|---|---|---|
| Move / run | WASD or arrows / hold Shift | Left stick / hold L3 | Stick / outer rim |
| Punch / kick / grab | J / K / L | A / B / X | Named primary buttons |
| Guard / action | I / E | RB / Y | Guard / contextual Action |
| Jump or pin / dodge | Space / Q | RT / LB | Contextual Jump/Pin / named Dodge |
| Headbutt / slam | H / N | D-pad Up / RB + D-pad Down | Named contextual or extra choice |
| Corner / lift or gear | R / F | LT / R3 | Climb or named gear choice |
| Explicit throw | Y | Named throw; RB + View/Share on rules 39 | Named Throw |

Custom bindings take precedence. Controller labels above use the standard gamepad mapping, not an invented PlayStation-label translation. Directions are relative to the current view and target; do not assume holding D always approaches after rotating the exchange. Current mappings, contextual rules and costs are documented in [Controls](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/docs/controls.md); the explicit controller throw chord is in [input.js](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/src/input.js).

## Test cases

### U01 — Loading, first input and sustained play (F00, F01, F09)

Open the homepage in a fresh tab, wait five seconds, choose Chad/Dale, then **Quick match**. Repeat once immediately after landing and once from a warm homepage. Record landing-to-ready and click-to-first-controllable-frame times. The homepage must remain usable while preparation runs; loading must not spill into a frozen first exchange or missing character/arena assets.

After entering, perform four blocks of eight single presses: **K, J, K, J, K, J, K, J** in each block. That is **4 × 8 = 32 presses**, initially about 250 ms apart. If knocked down, use the displayed recovery actions and resume the standing sequence after recovery. Every block must leave the clock and both wrestlers advancing. Record the exact last input if movement stops while audio continues. This delivery stress case does not require every rapid press to land.

Engineering must already have a 10-minute active-combat run and 30-minute repeated-rematch run at unchanged quality, with independent frame, render, input and simulation progress. A 30-second browser test is insufficient. Target: 60 Hz authority and eligible ordinary press-to-start p95 ≤100 ms; buffered recovery, render submission and physical display latency are separate measurements. During your pass, repeat the original five-second problem and one sustained session; you should not be the first person to discover a known freeze. See the [testing contract](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/docs/TESTING.md).

### U02 — Ten presses produce ten visible attempts (F02)

Enter **Training camp → Strike timing**. Retreat until the range is over 3.2 m so hits cannot end the three-punch drill. With neutral direction and sufficient stamina, press **J** once, let the arm extend and return to a ready stance, and repeat until there are ten presses. Repeat with ten **K** presses. Then enter **Ten kicks** and perform ten deliberate kicks against its guarded opponent.

I expect ten distinguishable attacks from ten eligible presses: preparation, actual hand/foot travel, follow-through and recovery. Eligibility requires a ready or legal continuation state, sufficient stamina, no interrupting opponent contact, and the intended target/context remaining valid. Holding a button is one edge, not ten. No arm frozen in its previous strike, skipped kick, hidden automatic extra hit, or ten counter increments over fewer animations. In the out-of-range run, no opponent damage. In the guard drill, count ten blocked contacts only while those conditions hold. Preserve any interruption or refusal as its own observed result, restore the setup, and rerun the ten-eligible-press trial; do not relabel it a lost input or hide it by pressing repeatedly. Agent verification repeats for both seats and links each press to its own action instance and outcome; your visual count must agree.

### U03 — Requested mixed combinations (F03)

Use **One on one**, maintain reach, and run each sequence three times from a fresh ready stance. First use deliberate recovery timing; repeat with each next press during the legal continuation window. Then repeat against a guarding or retreating opponent.

| Sequence | Keyboard sequence | Visible expectation |
|---|---|---|
| Run–Kick–Run | Hold direction + Shift, tap K, continue deliberate running input after recovery | Running kick, balanced landing/recovery, renewed travel |
| Punch–Kick–Punch–Kick | J, K, J, K | Four ordered hand/leg attempts |
| Punch–Kick–Headbutt–Kick | J, K, H, K | Four attempts, third visibly led by the head |
| Punch–Punch–Punch–Kick–Punch–Kick | J, J, J, K, J, K | Six distinct attempts in that order |

No later Kick may silently erase an earlier valid Punch. No unrelated slam, jump or ground attack may inherit a spent standing press. A block, range miss or opponent interruption is legitimate if the action and outcome match. Controls must return immediately at legal recovery, with no twitch, snap-back, magnetic pursuit or circular grapple dance.

### U04 — Fallen player controls and recovery (F02, F05)

From the homepage choose **Practice mat defense**. At each of three knockdowns, inspect the buttons before pressing anything. Repeat after being knocked down in ordinary play and while controlling the other seat in the engineering run.

While prone, I expect **Get up**, **Roll + rise**, **Guard on rise**, and only currently legal ground defense/attack choices. Standing **Punch**, **Kick**, **Jump**, **Headbutt**, **Grab** and **More** must not remain as misleading standing commands. During an incoming drop, **Roll away** and **Block** follow their actual windows; do not display duplicate roll buttons. A closed evade window must not still advertise a successful evade. The standing opponent's ground-offense controls must remain independent.

Press **E** once during the fall, then repeat with a direction + E. The early recovery request must survive the fall and produce one legal get-up. Ground choices persist through the actual floor state and standing choices return when the body is standing, not merely when an internal label changes. The existing [prone-pad journey](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/tests/browser/prone-pad.spec.js) identifies the role-specific UI expectations.

### U05 — Rolling must look like a human roll (F05, F07)

In **Practice mat defense**, use **Roll away** early during an incoming drop; test five legal rolls each direction. Also use **Roll + rise** after a clear knockdown. Review once at 1× and once from a side/reverse angle at reduced playback speed.

The shoulders, pelvis and legs must rotate together through a coherent transfer of support. The body must visibly leave the threatened landing lane, contact the mat through the roll and finish in a plausible floor or rising pose. Reject a flat body translating sideways, floating over the mat, a foot pinned while the torso teleports, a 180-degree pose snap, or damage attributed to an attack that visibly missed. A late roll may fail; it must still show its real result and recovery.

### U06 — Ground offense, mount, defense and reversal (F02, F05)

Use **Training camp → On the mat**. Tap **Elbow drop** once; restart, then **Leg drop** once; restart, hold Guard and choose **Head plunge**. Each has a distinct attacking limb, visible contact, one matching damage event and recovery.

Open **Open Mat Practice**. Hold I and press J once to mount; release I. When the coach offers the ready beat, perform **J, K, 3, 4** separately with recovery: head shot, body hook, elbow and headbutt. Press **L**, observe the hold, press L to release, then **Q** to dismount. An idle mount must not invent strikes.

Choose **Open Mat Practice mode → Defend**. Hold Guard against the incoming mounted strike; release, then press L once at **Escape opening**. Test the legal **Bridge** response after a block. The controlled wrestler and their defensive menu must change together. Repeat with **UFO MARK (`atlas`) on top / ROB RAGE (`nova`) underneath**, then swap using **Load pairing**. No torso compression, detached hands, sinking knees, impossible elbow bending or stale attacking controls on the defender.

### U07 — Get-up attacks have their own reach (F02, F05)

After knockdown, keep the opponent upright on the same surface. Test **Rise punch** with at least 12 stamina and **Scissor kick** with at least 11, before ordinary rising begins. The documented limits differ: Rise punch reaches up to 1.44 m; Scissor kick opens below 1.56 m. Engineering must probe just inside/outside each boundary and retain exact setup coordinates.

The menu must not enable both merely because one reaches. If the opponent retreats after a legal press, the animation may miss but must not damage them at a distance. Starting Get up must retire the ground attack route cleanly.

### U08 — Grips, advertised slams, fatigue and release (F04)

Enter **Training camp → Clinch to cover**, Chad/Dale. Approach to under 1.2 m and press **L** once. With More closed, read the advertised **Slam · [move name]**, then activate it once. Repeat five times, including the opposite player/size direction in engineering evidence.

I expect actual hand/body contact, a loaded stance, coordinated lift or turn, continuous release, one impact, the matching opponent fall and clean separation. The displayed name must match the executed move. No missing Slam button, repeated tapping to discover a hidden chord, circular orbit, instant teleport into a lift or opponent permanently tethered after release.

Repeat an already paid, established grip at the low-reserve boundary in the supplied engineering reproduction. Exhaustion must not charge the grip twice or veto its permitted completion. This is not permission to start every new unaffordable hold. Test **L** to release an ordinary owned tie, **Y** for explicit throw, and defender escape. Targeting must not jump to a third wrestler halfway through a paired action.

### U09 — Clutch and pin controls belong to the correct role (F04, F05)

Run **Break the clutch**: tap and release **Break hold** repeatedly. Run **Beat the hold**: press Grab once in each green window. In **Win the hold**, press L to grab, Q to switch behind, then hold I and press E; release I and tap **Tighten hold** once on green. The trapped player gets Break hold; the owner gets Tighten hold; unrelated standing attacks disappear. A counted press must produce progress, and the button must explain or visibly reflect its next legal window.

Run **Beat the count**. Once covered, use the displayed escape controls with distinct taps, including green-window timing. A completed pin must not be retroactively escaped. Reversal, escape and release must restore the appropriate controls without leaving either wrestler frozen or attached.

### U10 — Guard, missed strikes and reactions (F02, F05)

Use **Read the guard** for sustained cover, then **Parry and return** for three timed counters. Hold I/RB/Guard; check raised arms and **Guard up**. Release: cover and badge must clear. Tap Guard before contact, then Punch or Kick when the return opens. On touch, also hold Guard with one finger and select the attack with another.

The actual defending limb should meet or redirect the attack. A block may allow documented chip; a parry, evade or clear miss must not produce a clean-hit reaction or blood at an untouched body part. When stamina prevents cover, **Guard down** must agree with the pose. Do not let a lit Guard button masquerade as protection during an ineligible committed attack.

### U11 — Low kicks, balance and directional falls (F05, F07)

In **Open Rules Exhibition**, approach standing with Run released. Hold **Down/S and press K** for a calf kick; separately hold **I + Down/S and press K** for a low shin kick. The explicit standing routes are defined in [movebook.js](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/src/movebook.js). Confirm the named move actually started. Run five isolated contacts against a fresh standing defender, resetting between trials, then the same routes against the supplied worn-leg/low-balance setup. Repeat from front and rear and against guard/miss variants. The separate catalog **low_kick** also needs its own verified reproduction; do not assume every neutral K selected it.

A fresh leg hit should visibly disturb the struck support and balance without making every kick an identical full knockdown. Greater accumulated damage may produce a deeper stumble, one/both knees or collapse. Direction must follow the strike and weight transfer; a rear strike cannot default to the same backward fall every time. Check head/chest and low-leg reactions separately. No identical canned fall for every body zone and no collapse on a clear miss. This reproduction card is an engineering deliverable required before acceptance, not homework for you to discover.

### U12 — Chair and bin hands, contact and follow-through (F05, F07, F09)

Use **Training camp → Clinch to cover → Backyard Fight Pit** with Chad/Dale. Walk to a loose chair until **Pick up chair** appears; tap it once. Repeat the complete sequence with a bin.

Inspect the gather and both hands during idle carry, walking, **Sweep**, guarded **Overhead swing**, **Shove** and **Throw**. Test **Drop**, re-pickup, Guard + **Set down**, and re-pickup. The current UI names the held-object thrust **Shove**: H uses the headbutt input route while carrying either prop. Exercise H with the chair and the visible Shove button with the bin; the recorded moves are `env_chair_thrust` and `env_bin_thrust`. This is separate from an ordinary standing headbutt. Perform each attack once against an unguarded target, guard and a clear miss. Review the actual striking edge/side, not merely the object's center. The source route and UI assertion are in the [object input journey](https://github.com/mbarbine/plathorm-FRWF-2/blob/692afc48988cbd96139c389920be06b891aec1f9/tests/browser/object-context-actions.spec.js).

Hands must grip the real handle/rim/frame throughout loading and travel. The object must not float ahead of open hands or pass completely through the opponent before the reaction. One committed contact yields the appropriate reaction and wear; one throw releases ownership and has a visible flight/landing. Drop/Set are not hidden attacks. Cancelled or stale choices must not silently select another prop or opponent.

### U13 — Post climbing, indefinite perch and descent (F06, F07)

In a fresh local FRWF Arena match, walk into a corner and tap **Climb corner** with More closed. Watch hand and boot support throughout ascent. Remain neutral on top for **30 seconds**, then press **E / Climb down**. Repeat at all four corners and in **Turkey Dome**.

The wrestler must remain on the post until you choose to leave or an opponent forces an exit. Thirty seconds alone cannot prove unlimited duration; engineering must also verify absence of a post expiry timer. No automatic leap/descent, floating boot, unsupported hand, self-damage or opponent damage during voluntary descent. Scenery climbs have separate existing time limits; do not confuse those with the ring-post requirement.

### U14 — Aerial choices, ropes and arena boundaries (F06)

From a legal corner perch test **Elbow (J)**, **Dive kick (K)**, **Crossbody (Space)** and **Splash (L)** on separate fresh attempts. Repeat with a moving defender, guard/evade and an out-of-range opponent. The named choices should reflect reach, stamina and ringside position. Takeoff, flight, contact or miss, landing and recovery must be continuous; misses cannot drag the target under the attacker.

From each ring side use **Exit ring**, then **Return to ring**. At the corner, Climb and Exit must remain distinct. Run **Work the ropes**: secure a tie, hold Run and press Grab; follow the rebound with a deliberate strike. Check rope response, support, landing clearance and no walk-through teleport. A contested post must allow the actual **Pull off ropes** response and a genuine defender escape/dive opportunity.

### U15 — Existing scenery and transfer routes (F06, F09)

In Backyard Fight Pit, approach the intact table empty-handed, use **Climb**, then **Hop Pallet**; restart and test **Hop Ramp**. On a supported surface steer, stop, hold Guard, and voluntarily descend. Repeat the existing touring-case and lighting-tower routes in the other venues.

The body must follow the actual ledge and surface, including sloped ramp and cutout. Support changes must not look like teleporting between center points. A hop must land once on the selected destination without inventing an attack. Occupied, broken or inaccessible surfaces should not advertise a usable climb. A contested collapse must bring both bodies and the affected object into a coherent outcome.

### U16 — Visual continuity, cinema, blood and sound (F07, F08)

Review the same strike, low kick, rear throw, compressed grapple, ground roll, prop swing, climb and aerial once at **1×**, then from side/reverse/high angles. Include the exact Holly/Mondo review pairing, its required saved design, and the verified size-extreme pairings supplied with the candidate. Check preparation, first contact, load, release, fall and recovery. No severe snapping, mesh crossing, separated grip, skating feet or camera obstruction that hides the meaningful exchange.

Repeat with **Blood and facial marks** on and off; damage remains the same, while optional visible marks obey the switch. Toggle **Reduce motion and disable flashes**; gameplay stays intact without prohibited flash/shake behavior. Turn **Match sound** on, then mute during a scheduled impact: no delayed sound should escape mute. Hits, guards, misses, surfaces and crowd/referee reactions must match the actual event, without double impact sounds. Test supported physical controller haptics separately. All nine cinematic situations require individual engineering evidence; one attractive replay cannot accept the batch.

### U17 — Devices, focus, layout and saves (F02, F09)

Repeat U02, U04, U08 and U13 on keyboard, a real standard controller, and physical touch. On phone/tablet rotate portrait to landscape during ground, grip and perch states. Controls must stay visible, distinct and reachable without covering the action or losing held-input ownership. After switching away and back, no stuck Guard, Run or ghost attack. Remap one primary binding, reload, then verify it remains assigned and does not also fire an extra command.

Enter every launcher: Quick match, Enter the ring, Learn your first exchange, Open Gym, Open Mat Practice and Open Rules Exhibition. Run every exposed mode, all five venues, custom-roster save/load and reset, season/progression, replay and the existing showground-to-arena route. Online testing uses authorized participants and checks both seats, ordering, reconnect and one authoritative outcome. Local emulation cannot close WAN or physical-device coverage. Preserve the explicit Open Rules Exhibition behavior: it does not save ordinary records or replay.

## Case checklist

Use this checklist only after every engineering batch has reached the global handoff gate. Leave the user-result column blank until the invited pass; a blank cell is not approval.

| Case | Focus | User result / evidence |
|---|---|---|
| U01 | Loading, first input, freeze and sustained play | |
| U02 | Ten eligible presses, ten visible attempts | |
| U03 | Ordered mixed combinations | |
| U04 | Fallen player controls and recovery | |
| U05 | Supported human roll | |
| U06 | Ground offense, mount and reversal | |
| U07 | Distinct get-up attack reach | |
| U08 | Grip, Slam, fatigue and release | |
| U09 | Clutch and pin roles | |
| U10 | Guard, counter and miss reactions | |
| U11 | Low-leg strikes and directional falls | |
| U12 | Chair/bin grip, contact and ownership | |
| U13 | Post ascent, indefinite perch and descent | |
| U14 | Aerial, ropes and ring boundaries | |
| U15 | Scenery supports and transfers | |
| U16 | Motion, cinema, blood, sound and haptics | |
| U17 | Devices, layouts, modes, saves and online | |

## Complete move accounting

The existing **539 IDs** are an engineering obligation, not a claim of 539 visually accepted moves. Before handoff every row needs the verified input/launcher, applicable situation, matchup/size coverage, hit/block/miss/evade applicability, actual pose/contact/reaction/recovery evidence, replay result and exact candidate. An unavailable route or unmapped advertised action blocks its batch. Invalid outcome variants need an explicit reason rather than a fabricated test. Preserve the 128- and 36-move review subsets as traceable coverage; neither subset substitutes for the complete register.

The user pass focuses on the above regression families and a separately identified roster/move sample. It must not quietly become an instruction to discover whether the remaining registry works. Full existing-scope accounting and the relevant source evidence remain available in the handoff.

## How I will follow up

For each failed case I will ask for its ID, exact action and direction, what you expected, what happened on screen, character/venue/device and the failure time. Please keep a clip starting roughly five seconds before the press and ending after recovery; include the visible controls. A still image can show a bad pose, but cannot establish whether ten inputs produced ten movements.

I will then reproduce it against the pinned candidate, classify input capture, legal start, animation, contact, outcome, recovery or presentation separately, reopen the affected batch, and return the original failure plus the corrected same-scenario evidence. An intermittent failure stays open until its condition is understood; one passing retry does not erase it.

The first follow-up, after the global engineering gate and your initial invited session, asks specifically: **Did ten presses show ten attacks? Did prone controls match the body state? Did the roll rotate a supported body? Was Slam available after Grab? Did hands visibly grip the chair/bin? Could you remain on the post? Did guard and opponent reaction match contact? Did the first exchange and sustained play remain smooth at the same quality?** For timing problems, ask whether the delay occurred on a fresh press, while queuing recovery, at first loading, after focus returned, or only after sustained play; record the approximate input spacing and visible last action. Then collect controls and combat ratings with the reason for each deduction. Scores supplement the cases; they do not override a reproducible defect. Before that gate, follow-ups report engineering progress and blockers only and do not ask you to begin the full test pass.

Freeze, lost input, invalid role controls, phantom damage, severe snapping, broken saves or ownership errors stop the affected pass and reopen its batch. User acceptance records your explicit result. Final release requires its separate authorized gate after the full pass and retests.

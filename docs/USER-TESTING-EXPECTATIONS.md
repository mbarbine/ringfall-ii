# FRWF2 acceptance and user testing guide

## Current application checkpoint

Package 0.5.3, rules 39. The December 26 full-scope development approval does not turn this specification into a test invitation or waive the original U01–U20/F00–F10 acceptance requirements. Retain the historical reference source below. At handoff, refresh the candidate-specific guide and actual build/served-asset evidence; append qualified new-feature tests rather than deleting or weakening existing cases. See [current state](CURRENT-STATE.md) and [AI/infrastructure qualification](AI-REFINEMENT-AND-SCHEDULING.md).

Prepared for Michael Barbine, December 22, 2026; revised December 24, 2026. Reference source: `8db1a4735285e61f1b13c84ad4c411278d6f1882`, package 0.5.1, rules 39. This is the test specification, not a record that these tests have passed. The eventual test invitation must identify the exact candidate and deployed build.

The December 23 PWA addendum is U18. Its final candidate SHA and offline build identity must be supplied with the engineering handoff; the earlier reference above does not claim to contain or qualify that addition.

The December 24 fast-entry and adrenaline additions are U19 and U20. Their implementation and exact-source evidence are described in [the scoped guide](FAST-PLAY-AND-ADRENALINE.md) and [batch receipt](evidence/fast-play-adrenaline-2026-12-24.md). They do not qualify the earlier reference or invite a full user pass.

## What I must finish before asking you to test

I expect the game to perform the action you deliberately requested, show the whole movement, make contact where the result says it made contact, give the other wrestler the appropriate response, and return control cleanly. A successful event counter with a frozen, sliding or disconnected body fails that expectation.

Every F00–F10 batch must have an engineering disposition of **accepted, pending user testing** before the full user pass starts. That means its implementation, integration, applicable automated checks, actual browser journeys and agent visual review are complete on the candidate; no known blocking defect or missing engineering evidence is passed to you as exploratory work. The handoff must contain the candidate identity, exact evidence links, remaining user decisions, and this guide. A test that was unavailable is **not run**, not accepted. An older screenshot or a different graphics preset cannot certify the current candidate.

Keep three separate fields: **engineering acceptance**, **user result**, and **release approval**. Your full pass is the second field. F10's engineering package can be ready for that pass while final release authorization remains withheld. This wording must not silently close the existing physical-device, human-review or production gates. The current batch definitions and broader release requirements are in the [execution roadmap](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md).

## Candidate, settings and evidence

Before each session record candidate SHA/build, URL, rules, device, OS, browser, controller, viewport/orientation, graphics preset, effective render dimensions, sound/blood/reduced-motion settings, wrestler IDs, venue, mode, opening/seed when available, and controlled seat. Preserve the opening or recording supplied with each regression case.

Use **Controls → Graphics → High detail** for the visual baseline, at **1×**. Record your actual normal configuration as a second baseline if it differs. Keep resolution, animation diversity, effects, crowd and geometry unchanged between performance comparisons. Existing software-browser tests often select Performance; those results do not establish this quality-preserving baseline. Measure with capture off, then repeat separately with video for visual evidence. Slow playback is for inspecting a failure after the normal-speed run.

Unless a case says otherwise: expand **Customize match**, choose **Your wrestler: Chad**, **Opponent: Dale**, **Venue: FRWF Arena**, neutral stick, fresh stamina, and keep **More closed**. In Training camp, choose the named drill and press **Start drill**. For customized ordinary play, choose **One on one** and press **Enter the ring**. **Play now** (the existing Quick match route) uses normal singles in FRWF Arena; it does not test an advanced venue selection. Expand **Practice** for its named clinic/Gym buttons and **More ways to play** for Wild Card, Open Rules Exhibition, Royal block party and Film room. The [current entry guide](FAST-PLAY-AND-ADRENALINE.md) and [venue/drill registry](../src/league.js) identify these routes.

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

Custom bindings take precedence. Controller labels above use the standard gamepad mapping, not an invented PlayStation-label translation. Directions are relative to the current view and target; do not assume holding D always approaches after rotating the exchange. Current mappings, contextual rules and costs are documented in [Controls](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/docs/controls.md); the explicit controller throw chord is in [input.js](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/input.js).

## Test cases

### U01 — Loading, first input and sustained play (F00, F01, F09)

Open the homepage in a fresh tab, wait five seconds, choose Chad/Dale under **Customize match**, then **Play now**. Repeat once immediately after landing and once from a warm homepage. Record landing-to-ready and click-to-first-controllable-frame times. The homepage must remain usable while preparation runs; loading must not spill into a frozen first exchange or missing character/arena assets.

After entering, perform four blocks of eight single presses: **K, J, K, J, K, J, K, J** in each block. That is **4 × 8 = 32 presses**, initially about 250 ms apart. If knocked down, use the displayed recovery actions and resume the standing sequence after recovery. Every block must leave the clock and both wrestlers advancing. Record the exact last input if movement stops while audio continues. This delivery stress case does not require every rapid press to land.

Engineering must already have a 10-minute active-combat run and 30-minute repeated-rematch run at unchanged quality, with independent frame, render, input and simulation progress. A 30-second browser test is insufficient. Target: 60 Hz authority and eligible ordinary press-to-start p95 ≤100 ms; buffered recovery, render submission and physical display latency are separate measurements. During your pass, repeat the original five-second problem and one sustained session; you should not be the first person to discover a known freeze. See the [testing contract](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/docs/TESTING.md).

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

**Controlled interruption and target changes.** Engineering supplies two rehearsed live-input cards, each for the controlled first and second standing seat: (a) a real incoming hit interrupts an already visible strike while later owned presses remain queued; (b) the target naturally falls while a standing continuation remains queued. The card identifies the public route, partner, exact presses and interruption beat. A passive or permanently guarding training partner cannot demonstrate an incoming hit; the second-seat card uses the supplied two-client room. You should not have to discover the timing or edit match state.

Run each card once. Release the controls at its marked boundary. A genuine hit may interrupt the current movement and cancel its waiting tail; the visible hit/stun and input explanation must agree. A target fall must not convert an old standing press into an unrequested elbow, mount or other ground action. Neither branch earns a false completed combination. Wait for the supplied recovery to leave both wrestlers standing and ready, then press **J once** and release: exactly one fresh Punch attempt must occur, followed by recovery, with no abandoned tail restarting. Engineering retains the original press identities and cancellation reasons; you judge the visible cause, abandoned sequence and fresh response. These boundaries follow the [current combination controls](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/index.html).

### U04 — Fallen player controls and recovery (F02, F05)

From the homepage choose **Practice mat defense**. At each of three knockdowns, inspect the buttons before pressing anything. Repeat after being knocked down in ordinary play and while controlling the other seat in the engineering run.

While prone, I expect **Get up**, **Roll + rise**, **Guard on rise**, and only currently legal ground defense/attack choices. Standing **Punch**, **Kick**, **Jump**, **Headbutt**, **Grab** and **More** must not remain as misleading standing commands. During an incoming drop, **Roll away** and **Block** follow their actual windows; do not display duplicate roll buttons. A closed evade window must not still advertise a successful evade. The standing opponent's ground-offense controls must remain independent.

Press **E** once during the fall, then repeat with a direction + E. The early recovery request must survive the fall and produce one legal get-up. Ground choices persist through the actual floor state and standing choices return when the body is standing, not merely when an internal label changes. The existing [prone-pad journey](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/tests/browser/prone-pad.spec.js) identifies the role-specific UI expectations.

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

**Release, invalidation and reacquisition.** Use three supplied boundary cards, once per controlled seat. First, secure the front tie with L, release the owned tie with a separate L press, release all controls and watch both bodies separate; after recovery, approach and press L once again. Only that new press may establish the new grip. Second, let the prepared opponent escape or otherwise invalidate the held target while a follow-up is waiting. The old grip, Slam choice and queued follow-up must retire; no tether, orbit, automatic grab of a third wrestler or late impact may survive. Re-approach the now-legal target and deliberately reacquire with a fresh L.

Third, use the supplied paid-grip reversal: the defender really blocks an inside strike, then uses **Guard + Grab (I + L)** in its legal window with sufficient reserve. The new owner and both role menus must agree. The former owner's waiting inside attacks must not fire through the reversal. Release controls, allow the new hold's actual release/expiry and recovery, then use one fresh legal action. Engineering supplies the exact live partner actions, both-seat/size cards and resource evidence; none of these cases is established by assigning a new target or pose. The [visible grip grammar](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/index.html) distinguishes release, switch and defender reversal.

### U09 — Clutch and pin controls belong to the correct role (F04, F05)

Run **Break the clutch**: tap and release **Break hold** repeatedly. Run **Beat the hold**: press Grab once in each green window. In **Win the hold**, press L to grab, Q to switch behind, then hold I and press E; release I and tap **Tighten hold** once on green. The trapped player gets Break hold; the owner gets Tighten hold; unrelated standing attacks disappear. A counted press must produce progress, and the button must explain or visibly reflect its next legal window.

Run **Beat the count**. Once covered, use the displayed escape controls with distinct taps, including green-window timing. A completed pin must not be retroactively escaped. Reversal, escape and release must restore the appropriate controls without leaving either wrestler frozen or attached.

### U10 — Guard, missed strikes and reactions (F02, F05)

Use **Read the guard** for sustained cover, then **Parry and return** for three timed counters. Hold I/RB/Guard; check raised arms and **Guard up**. Release: cover and badge must clear. Tap Guard before contact, then Punch or Kick when the return opens. On touch, also hold Guard with one finger and select the attack with another.

The actual defending limb should meet or redirect the attack. A block may allow documented chip; a parry, evade or clear miss must not produce a clean-hit reaction or blood at an untouched body part. When stamina prevents cover, **Guard down** must agree with the pose. Do not let a lit Guard button masquerade as protection during an ineligible committed attack.

### U11 — Low kicks, balance and directional falls (F05, F07)

In **Open Rules Exhibition**, approach standing with Run released. Hold **Down/S and press K** for a calf kick; separately hold **I + Down/S and press K** for a low shin kick. The explicit standing routes are defined in [movebook.js](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/movebook.js). Confirm the named move actually started. Run five isolated contacts against a fresh standing defender, resetting between trials, then the same routes against the supplied worn-leg/low-balance setup. Repeat from front and rear and against guard/miss variants. The separate catalog **low_kick** also needs its own verified reproduction; do not assume every neutral K selected it.

A fresh leg hit should visibly disturb the struck support and balance without making every kick an identical full knockdown. Greater accumulated damage may produce a deeper stumble, one/both knees or collapse. Direction must follow the strike and weight transfer; a rear strike cannot default to the same backward fall every time. Check head/chest and low-leg reactions separately. No identical canned fall for every body zone and no collapse on a clear miss. This reproduction card is an engineering deliverable required before acceptance, not homework for you to discover.

### U12 — Chair and bin hands, contact and follow-through (F05, F07, F09)

Use **Training camp → Clinch to cover → Backyard Fight Pit** with Chad/Dale. Walk to a loose chair until **Pick up chair** appears; tap it once. Repeat the complete sequence with a bin.

Inspect the gather and both hands during idle carry, walking, **Sweep**, guarded **Overhead swing**, **Shove** and **Throw**. Test **Drop**, re-pickup, Guard + **Set down**, and re-pickup. The current UI names the held-object thrust **Shove**: H uses the headbutt input route while carrying either prop. Exercise H with the chair and the visible Shove button with the bin; the recorded moves are `env_chair_thrust` and `env_bin_thrust`. This is separate from an ordinary standing headbutt. Perform each attack once against an unguarded target, guard and a clear miss. Review the actual striking edge/side, not merely the object's center. The source route and UI assertion are in the [object input journey](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/tests/browser/object-context-actions.spec.js).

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

**Nine individual live situations.** Engineering must supply a verified live-input reproduction card for every row below, including its exact setup and the actual camera owner. These are situations, not the nine named Film room pictures. Unless stated otherwise, use **Open Gym → Choose a sequence → Hardline headbutt → Your turn**, Chad/Dale in FRWF Arena, **1×**, **High detail**, **Reduce motion and disable flashes unchecked**, and **Cam · Auto**. Use the visible **Reset** between independent rows. Review each once at normal speed; preserve the full lead-in, contact/outcome and recovery. The card supplies assistance for the timed continuation and nonfatal low-health setup; no live health or state editing is permitted.

| ID / situation | Actual trigger on the supplied card | What must remain visible |
|---|---|---|
| U16-C1 Uppercut | At 0.7–1.1 m, hold W, tap J once, release W; no Run or Guard. Confirm the uppercut really hits. | Rising fist, struck head and recoil stay in view; framing follows the rising contact without hiding recovery. |
| U16-C2 Sweep | Reset; at 0.7–1.1 m, hold A + S, tap K once, release both. Confirm the sweep hits. | Attacking foot, struck support leg and resulting balance/fall are readable together. |
| U16-C3 Miss | Reset; retreat beyond 3.2 m and settle, then W + one J. | A complete visible whiff and recovery, clear separation and no target damage or invented hit reaction. |
| U16-C4 Combination | Reset; neutral direction, I + one J for an explicit jab; release I. After its clean hit, tap K at the supplied legal continuation beat. | Two distinct ordered attacks with stable framing through the link; no extra automatic hit or cut that hides the second limb. |
| U16-C5 Running | **Training camp → Running attacks → Start drill**. From its supplied opening, hold Shift while moving toward Dale, tap K at the legal approach beat, then release movement/Run. | Actual running knee, approach, travel, outcome and landing/recovery remain framed; the camera must not lose the landing lane. |
| U16-C6 Grapple | Reset Hardline; approach under 1.2 m and tap L once; wait for the real tie to be secured. | Both hands, bodies and stance remain readable through acquisition; no orbit or camera move that hides the grip. |
| U16-C7 Slam | Reset; L to secure the tie, then activate the displayed **Slam · [move name]** once. | Load, lift/turn, release and one landing remain continuous. Existing Hoist/flight/landing shots may take ownership; the contact must remain unobstructed. |
| U16-C8 Reversal | Reset; secure the front tie with L, then press Q once to switch behind. | The rear switch and both roles remain readable; the existing grip owner stays identifiable. This covers the reversal-camera switch situation; the defender's separate paid reversal is U08. |
| U16-C9 Near knockout | Engineering reaches a nonfatal low-health state through real isolated hits. At the supplied final beat, use neutral I + one J; the actual hit must leave the opponent above 0 and at or below 15 HP. | The vulnerable wrestler's reaction and both combatants remain visible; control and recovery continue. A knockout before this state is a setup failure, not this case passing. |

A recent event or an existing authored camera can correctly take precedence. I expect clear, event-linked framing, not an artificial zoom on every press or every internal camera branch forced on. Engineering must identify the actual situation and applied owner, and rule out frozen frames or hidden contact. The triggers and owner limits come from [the move selector](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/movebook.js), [practice sequences](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/gym-card.js) and [live framing rules](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/exchange-cinema.js).

### U17 — Devices, focus, layout and saves (F02, F09)

Repeat U02, U04, U08 and U13 on keyboard, a real standard controller, and physical touch. On phone/tablet rotate portrait to landscape during ground, grip and perch states. Controls must stay visible, distinct and reachable without covering the action or losing held-input ownership. After switching away and back, no stuck Guard, Run or ghost attack. Remap one primary binding, reload, then verify it remains assigned and does not also fire an extra command.

**Pause/Resume and focus return — four supplied regression trials.** Use Chad against Dale, FRWF Arena, High detail, normal motion and **1×**, with the default **Punch · J** binding. Test both public routes: **Training camp → Ten kicks → Start drill**, and **Open Gym → Ten kicks → Your turn**. Run the Pause/Resume trial once on each route, then the focus-return trial once on each route.

Engineering must supply the exact candidate-specific live reproduction before your invitation: an assisted sequence or reviewed input driver that sends **five separate J down/up presses**, confirms that all five reached the controlled wrestler, and reaches the interruption while **at least two of those same presses are still queued** and at least one has started. The operator must verify the owned queue at the actual Pause click or focus-loss boundary, then give you control at the visible review point. This must use real input and the public UI, with no injected match state. You should not have to discover a millisecond timing window, repeatedly mash until a queue survives, or inspect internal IDs. If the queue has already drained, engineering must restore the setup; that attempt cannot qualify the regression.

For **Pause/Resume**, release every combat control, confirm the **Paused** overlay, and click **Resume** once. Give no combat input while the already-started movement finishes and the wrestler returns to ready; watch two further seconds of visibly advancing play. An attack that had already begun may finish normally. **None of the queued attacks may begin after Resume**, and Guard or Run must not remain held. Once ready, press **J once**, release it, and observe **exactly one fresh, complete Punch attempt**, its actual contact/guard/miss result, and recovery. No old tail may restart before, during or after that fresh attack. A normal blocked attempt and its legitimate chip damage are allowed; an extra movement or impact without a new requested attack fails.

For **focus return**, engineering must reproduce the same verified queued tail, then have you switch to another tab or window for two seconds with all combat controls released. Return to the game and, if the actual **Paused** overlay is present, click **Resume** once. Apply the same visible expectations: no newly started attack from the abandoned queue, no stuck held control, and exactly one fresh Punch after one new J press from ready. Record whether the game actually paused; returning from an unfocused but still-running window must not be treated as a paused clock.

Our engineering assertion is more exact than the visual check: for explicit Pause/Resume, every owned queued press must receive exactly one **canceled / ownership** terminal receipt on the **first resumed native step (`pausedTick + 1`)**, with no later start for those IDs. After focus loss, the ownership release must be consumed on the first applicable native step, which may occur before the window regains focus. You are judging the visible sequence, not counting simulation ticks. The handoff must contain both forms of evidence; a receipt alone does not prove the body behaved correctly. Report the route, Pause versus focus return, whether an old attack appeared without a new press, and whether the one fresh press produced zero, one or several visible attempts. This case remains a specification until the engineering gate and your explicit result are recorded.

**Mode and persistence checklist.** Engineering supplies named fresh and progressed test profiles, authorized roster/room endpoints, and exact save/replay fixtures before invitation. Each saved setup is identified separately from a live-input run. Complete each assigned row once, record its visible result, then use **Match desk** and reopen/reload to check the stated retained state. The full engineering inventory must already cover every option; an unavailable fixture stays **not run**.

| Mode → actual launch button | Visible result and return expectation |
|---|---|
| One on one → **Enter the ring** | Selected pair, venue and Match rules appear. A real result offers **Rematch**; one activation starts one new bout with that pairing. |
| Brawl → **Start brawl** | The advertised standing ten-count governs the result; returning does not change the selected wrestler or manufacture a pin win. |
| Title circuit → **Fight for the title** | The supplied stage shows the correct opponent/venue. A win offers **Next opponent** or **Defend the title**; a loss offers **Retry this bout**. Stage/title progress survives reload. |
| Midnight Gauntlet → **Enter Midnight Gauntlet** | The supplied run retains carried HP/wear. **Go to your corner** offers its actual recovery choice; the next booking reflects that choice. **Start a new gauntlet** begins a new run only when offered. |
| Battle royale → **Enter the ring** | Four wrestlers enter; eliminations and the sole remaining winner agree with the displayed rules. |
| Tornado Tag → **Start Tornado Tag** | **Your partner** and **Opposing partner** match the chosen roster; all four are legal and one team receives the result. |
| Training camp → **Start drill** | The selected Training drill, controlled role and actual goal agree. Restart/return cannot reuse a previous drill's queued commands or completion. |
| Open showground → **Enter showground** | Select the supplied map route, reach its gate and use the offered Action to enter the actual venue. **Return to showground** retains earned wins/spots and the checkpoint; Federation Cup access matches the supplied qualification. |
| Rivalry season → **Choose booking** | Choose the displayed opponent/rules/stakes. **Next booking**, points, title status and opponent history agree with the completed bout and survive reload. |
| Private room → **Create private room** | **Copy invite** opens the same booking for the authorized second player; each controls their own seat. Apply the room checklist below. |
| Online Tag → **Open four-player room** | The lobby reaches four actual participants with the advertised teams; both team result and rematch vote count agree for everyone. |
| Ranked singles → **Find ranked match** | **Finding a rival → Cancel search** returns cleanly. On the supplied paired test, one result updates the browser's rating once; returning/replay cannot duplicate it. |

- **Desk launchers:** also open **Quick match**, **Learn your first exchange**, **Practice counters**, **Practice throws**, **Practice mat defense**, **Open Gym**, **Open Mat Practice**, **Wild Card**, **Open Rules Exhibition**, **Royal block party** and **Film room** once. The assigned practice/roster/rules must match the selected entry. Check the supplied **Play daily / Try again / Defend crown**, **Take the challenge**, **Watch exchange**, **Change the finish → Take control**, and **Watch the continuous show** cards where exposed; late/progressed cards are prepared by engineering. Open Rules Exhibition must not save ordinary records or replay, and a takeover remains unranked.
- **Venues and rules:** select **FRWF Arena, Turkey Dome, Backyard Fight Pit, Backstage Fight Club and FRWF Underground** in separate ordinary cards. Check all six **Match rules** options on the supplied finish setups: **One fall · 5 min**, **Two out of three falls**, **Iron Man · most falls in 2 minutes**, **Iron Man · most falls in 5 minutes**, **60-second sprint**, and **Brawl · standing ten-count**. The clock, falls/count and result must match the selection. Campaign-selected venues are checked through their campaign, not by assuming the disabled Venue selector overrides them.
- **Custom wrestler:** in the supplied test profile, open **Create & share a wrestler**, complete the assigned Ring name/Base wrestler/Motion style/Build/Gear color/Trim, then **Publish & select wrestler**. Open **Play or share [name]** in a fresh tab: the same design and name must load and enter a bout. In the owning profile, **Withdraw [name]**, reload, then **Restore [name]**; listing and playable ownership must agree. This is the actual roster lifecycle, not a nonexistent global Save/Load/Reset button.
- **Settings and resets:** use the supplied option sheet for each exposed control, including **Your fighting style**, **Opponent difficulty**, the Controls toggles, **Remap action keys → Restore defaults**, and **Movement tuning · local matches → Restore tuned defaults**. Engineering supplies the existing **Admin mode** entry and exact dial/gear values, including **Ring gear**, **Optional ring tattoos**, **Run + Action assist**, **Cinema preset** and **Reset tuning**. Change once, close/reopen, reload, verify the chosen value/effect, then restore the assigned baseline. Local movement/speed tuning must not rewrite a preserved replay or room timing. Keep High detail/1×/normal motion for the other cases.
- **Saved state and replay:** use the supplied current and pre-upgrade profiles. After one real recorded result, choose **Watch replay**, then reopen **Last replay** from the desk. Winner, action order and result must agree; replay must not add another win, bout or progression reward. Inspect **Impact**, **−1**, **+1**, the scrubber and **Copy frame link** in the appropriate film/impact view; a reopened link must show its requested frame/angle, and returning must preserve the original result. Compare record, circuit, gauntlet, season, showground and settings against the supplied before/after migration expectation, including any documented default migration; do not reset or hand-edit storage to make them agree.
- **Room continuity:** on both supplied seats, verify one deliberate J produces only that player's one fresh attack and one shared outcome. Engineering then makes a two-second transport interruption while the tab stays open: **Reconnecting** should retain the same seat and match when the connection returns within the displayed 12-second hold, without ghost input. Separately test the supplied expired/departed-seat case: the card specifies each participant's expected **Connection ended** or forfeit outcome; rejoining must not create a second result. At a real Private room or Online Tag result, each participant clicks **Rematch · [votes]/[capacity]** once; no new match before all required votes, then exactly one shared new match. Ranked results do not offer this rematch vote. Leaving/reloading the page is a departure test, not the same-tab reconnect case.

The actual labels and persistence paths are defined by the [desk/UI](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/index.html), [mode/result controller](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/main.js), [creator](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/creator-ui.js) and [room reconnect client](https://github.com/mbarbine/plathorm-FRWF-2/blob/8db1a4735285e61f1b13c84ad4c411278d6f1882/src/rooms.js). Local emulation does not close WAN or physical-device coverage. All checklist rows remain pending until the global invitation and their explicit results.

### U18 — Installation, offline play and updates (F09, F10)

**Engineering supplies the exact build and device cards before this case is invited.** Keep the existing global handoff gate: this addendum does not ask you to start testing unfinished work. Each card names the browser/OS, installed-app or browser-tab mode, original graphics settings, expected install path, source and target update builds, and a disposable test profile with known saved progression/settings. Use the same High detail, normal motion and 1× baseline as U01; installation or disconnection must not change it.

| Case | Supplied setup and exact action | Expected visible result |
|---|---|---|
| U18-A Install and cancel | At Match desk → **Install & play offline**, select **Install FRWF2** once. Cancel the browser prompt once, then retry and approve on the supplied test device. Where no in-page prompt exists, follow the displayed browser/Home Screen/Dock instructions. | One action gives one prompt or accurate instructions. Cancel causes no second prompt and does not interrupt the desk. After actual installation, open the OS app icon and verify FRWF branding and the desk. A completed request alone is not counted as installation. |
| U18-B Complete offline package | Choose **Download offline game**. Record its total and wait for **Ready for offline local play**. Do not treat a merely installed icon or partial counter as complete. | File/byte progress reaches the expected inventory. Original models, images, audio and code are retained; no reduced graphics preset or motion setting appears. A failed/quota-limited download stays incomplete and explains the problem. |
| U18-C Offline relaunch and input | After U18-B, disconnect the supplied device, close/reopen the installed app or reload the prescribed tab, then enter **Training camp → Ten kicks → Start drill** with Chad/Dale in Turkey Dome. Press K once, release and observe recovery. Repeat once through **Quick match** on the supplied card. | The real desk, roster, venue, bodies and controls load. The deliberate Kick visibly starts, shows its real guard/contact/miss outcome and returns control; the game keeps advancing. No missing model, blank view, wrong-version error, spontaneous graphics change or HTML error presented as game data. |
| U18-D Interrupt and resume | In a fresh disposable profile, begin the download and choose **Pause download** before completion. Resume it, then start Quick match while it is still incomplete. Return to Match desk. | The incomplete state remains honest. Entering a game stops the optional job without canceling the requested game or hiding any asset failure. **Resume offline download** continues from validated retained files, and readiness appears only after completion. Engineering separately tests a killed worker/network loss; you need not manufacture one. |
| U18-E Connected feature boundary | While disconnected, attempt **Ranked singles** and **Private room** from the desk, then return to a downloaded local mode. Reconnect and use the supplied authorized online-room card. | Connected modes explain that a connection is required. They do not create fake opponents, queued attacks, delayed wins or an offline server result. Local play remains available; restoring connectivity does not replay old combat presses. |
| U18-F Waiting update during play | Engineering prepares builds A/B on an isolated authorized URL. Open window A at Match desk and start a real match in window B; keep a third window at Archive. In A choose **Check for updates**, then **Update FRWF2** when offered. | The update refuses while B owns a game, including a paused game. B is not reloaded or replaced; its current match and inputs remain owned by that session. The displayed refusal is actionable, and A remains usable. |
| U18-G Idle update and explicit reload | Leave B through its normal **Match desk** action. In A choose **Update FRWF2** again. Return the Archive window to Match desk. Before reloading, try Quick match once in the old B document. Then choose **Reload to finish update** in each window. | Safe idle windows consent; no document reloads automatically. Old documents cannot begin a new match after activation. Each explicit reload shows the supplied new build and preserves the test profile's settings/progress. New-build offline completeness is checked again rather than inherited from the old pack. |
| U18-H Storage and removal | Record the supplied profile's saved progress and one graphics/key setting. Use **Check device storage**, then **Keep downloads on this device**. Next choose **Remove offline download**, reload online and inspect the same saved values. | The estimate is identified as an estimate; a denied persistence request is reported honestly. Removing the optional pack preserves the desk shell, settings and progress. Complete offline readiness disappears until the missing files are downloaded again. Engineering separately verifies unrelated-cache preservation and eviction handling. |
| U18-I Wake, focus and received links | Where the checkbox exists, enable **Keep screen awake while playing**, start a local session, pause, switch away and return. On a supported installed-app card, engineering supplies a second launch link while the game is active. | The wake preference respects visible play and browser power policy; a refused/released lock does not break the game. Focus return has the U17 input-ownership guarantees. A captured incoming link waits; after returning to the desk, **Open received link** opens the intended route once, while **Dismiss link** leaves the current desk intact. |
| U18-J App layout, shortcuts and share | Use supplied phone portrait/landscape and desktop installed-window cards. Activate Quick match and Training shortcuts where the OS exposes them. Choose **Share game**, then cancel once. For WCO, move/resize the app and use real minimize/maximize/close controls. | Safe areas, readable labels, visible keyboard focus and reachable 44px app controls remain correct. Quick match starts its real local route; Training opens its real selection. Sharing copies/opens the correct game link with no gameplay side effect. The titlebar never overlaps or disables OS controls; unsupported WCO uses normal standalone layout. |

Run the assigned physical iPhone/iPad Safari, Android, Windows Chromium/Edge, Firefox and macOS cards separately. Chromium's simulated phone viewport or absent-API fixture does not count as installation on those platforms. A preview-only install/routing result records its exact channel and flags and does not certify stable releases. If a browser lacks an optional capability, its documented fallback must work; record the unavailable native feature as not applicable with that reason, not as a fabricated native pass.

The December 24 lifecycle pass adds these specific expectations to the existing cases. In **U18-H**, an older optional pack remains removable after updating to a shell-only new build; the new pack need not be downloaded first. If removal is slow, every consenting window continues refusing Quick match until completion; **Check pending operation** reports or reconciles the actual pending work. Engineering also supplies a controlled pending-operation setup for **U18-G/H**: open a new window with a Quick match link while removal or activation is pending. It must wait, including beyond the reply deadline. A completed removal allows the retained Quick route to start once; activation of a different build requires the displayed explicit reload before new work. In **U18-J**, finish or leave the first Quick match, return to the desk and activate the same installed shortcut again: each deliberate shortcut opens one route, while the initial OS notification does not create a duplicate launch or a spurious waiting link.

Engineering must separately exercise delayed storage deletion, competing clear requests, a stalled download, worker restart and delayed activation. The fixture must preserve original game bytes and identify each injected fault. These are engineering cases; the user is not asked to manufacture browser failures. A timeout must not reopen play while an unconfirmed update/removal is still pending. The new browser fixtures remain unqualified until their candidate-specific runs are recorded.

The December 24 recovery follow-up adds the following visible expectations to the supplied cards. Engineering provides every controlled delay, storage race and loading/capture failure; these are not instructions to manufacture faults yourself.

| Existing case | Additional expected behavior |
|---|---|
| U18-G/H — Startup and pending work | A stalled registration lookup leaves Match desk visible and the requested game unstarted. The error offers **Check pending operation** after the lookup deadline. Archive is disabled while admission or an update lock blocks it; Match desk remains available. A successful retry starts the retained route once, and a late reply from the first attempt cannot reset it. |
| U18-B/D/H — Download, pause and removal | Offline readiness describes the newest confirmed inventory. An earlier download/cancellation reply cannot restore readiness after removal, and an earlier removal reply cannot replace a newer completed download. Current work and recovery guidance remain consistent across windows. |
| U18-I/J — Received links during Ringside | The pending route presents **End show and open received link** and **Dismiss link**. Receipt alone does not leave or reset the show. Dismiss clears the target and waiting message; a later deliberate delivery still works. Keyboard activation opens the exact route, while the ordinary Match desk link still returns to the desk. Update/removal ownership keeps the received-link action unavailable when required. |
| U18-I/J — Loading and capture independence | On the supplied loading-failure or video-capture card, show controls may be disabled for their own work. App dismissal, recovery and reload keep the availability assigned by the app controller. Finishing or failing a show operation must not strand those controls or enable an unsafe reload. |

These expectations retain the global engineering handoff and separate physical-device, user-result and release gates. The [recovery receipt](evidence/pwa-recovery-2026-12-24.md) records which exact candidate checks ran; this guide does not declare those checks passed or invite the full user pass.

For each failure retain the U18 letter, exact visible label, source/target build when relevant, installed versus tab mode, network state, download counts, number/state of other FRWF2 windows, and the last deliberate action. Capture before/after screenshots for installation/layout/storage; retain a short clip for input, focus or unexpected navigation. Do not clear all site data to conceal a migration failure. A lost save, interrupted live match, mixed-version asset, false offline-ready claim or automatic reload reopens F09/F10 and stops the affected case.

### U19 — Immediate play, invitations and retained options (F09)

Open a fresh homepage at desktop width and at 390 CSS pixels. Both **Play now** and **Play with friends**, the current pairing, and the supplied King/Queen portraits must be visible without expanding setup. Activate Play now once: one normal local singles match with the displayed pair, normal difficulty and FRWF Arena. Preserve the existing first-play/freeze evidence from U01; a readable landing page does not qualify sustained combat.

Return to the desk. Expand Customize match and confirm every mode, venue, rule and wrestler choice remains. Change the pair, close the section and check the compact pairing. Expand Practice and More ways to play, and activate the same existing routes named by the earlier cases. Open a saved matchup link in a fresh tab, then change to another shared matchup hash in the same tab: its actual saved card must be exposed and retain its rules.

Open Play with friends. Create a two-player room, then separately a four-player Tornado Tag room with deliberate cast/venue selections. One deliberate submit must create one booking. On a second named client, paste the invite and press Enter: join the existing room once, with the expected seat and booked rules. An invalid or foreign-site link shows a readable error. Offline or pending-update admission cannot create a room or silently discard the route. Native Escape closes the menu and returns focus; the phone menu stays inside the viewport and touch targets remain reachable.

### U20 — Once-per-match adrenaline and tuning (F04, F05, F08, F09)

Before the invited pass, engineering supplies the ordinary-input recording and the exact candidate. The default recording begins Chad/Dale at normal health/reserve, uses seed 1 and brawl rules, earns activation at tick 2270 and expires at tick 2870. Watch it at 1× and the normal full-quality settings. The named wrestler's **Adrenaline** badge must count down, full effective reserve must stay available, and the opponent's health, actual hits, knockdowns and injuries must continue reflecting combat. At expiry the badge disappears and preserved fatigue returns; there must be no permanent stamina refill or second activation.

Engineering boundary checks must independently cover both seats: exactly 25 health qualifies while 25.001 does not; exactly 75% fatigue qualifies while less does not; opposing health of exactly 50 qualifies while 49.999 does not. Repeat with the opposing wrestler exhausted and fresh. Both must behave identically for eligibility. In tag, a healthy teammate cannot qualify the trailing wrestler. The random wait advances only during eligible match time, all criteria are checked again at activation, and one allowance spans all wrestlers and scored falls. Rematch resets the allowance.

Open **Controls → Adrenaline boost · match rules**. Change duration to 12.5 seconds, health to 20%, fatigue to 80%, opposing health to 65% and maximum wait to 1.5 seconds. Disable the feature, reload, and confirm all values and the disabled state persist. Restore defaults and reload again. New local bookings and private host bookings must retain the selected policy; a guest cannot replace it. Ranked bookings use the server defaults. Existing replays, saved matchup links and scripted practice remain on their own recorded policy. Pause during a local boost: the countdown and match must stop together and resume together. Physical device and WAN observation remain separate engineering evidence.

Record the recipient, preactivation health and fatigue, opposing health, activation/expiry ticks, visible countdown, source card, settings, seat, device, result and any disagreement. Do not edit live state to make a user result appear, and do not treat a naturally ineligible match as a missed trigger.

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
| U18 | Installation, complete offline play, storage and safe updates | |
| U19 | Fast entry, supplied portraits, invitations and retained options | |
| U20 | Adrenaline eligibility, duration, fatigue restoration, tuning and room/replay parity | |

## Complete move accounting

The existing **539 IDs** are an engineering obligation, not a claim of 539 visually accepted moves. Before handoff every row needs the verified input/launcher, applicable situation, matchup/size coverage, hit/block/miss/evade applicability, actual pose/contact/reaction/recovery evidence, replay result and exact candidate. An unavailable route or unmapped advertised action blocks its batch. Invalid outcome variants need an explicit reason rather than a fabricated test. Preserve the 128- and 36-move review subsets as traceable coverage; neither subset substitutes for the complete register.

The user pass focuses on the above regression families and a separately identified roster/move sample. It must not quietly become an instruction to discover whether the remaining registry works. Full existing-scope accounting and the relevant source evidence remain available in the handoff.

## How I will follow up

For each failed case I will ask for its ID, exact action and direction, what you expected, what happened on screen, character/venue/device and the failure time. Please keep a clip starting roughly five seconds before the press and ending after recovery; include the visible controls. A still image can show a bad pose, but cannot establish whether ten inputs produced ten movements.

I will then reproduce it against the pinned candidate, classify input capture, legal start, animation, contact, outcome, recovery or presentation separately, reopen the affected batch, and return the original failure plus the corrected same-scenario evidence. An intermittent failure stays open until its condition is understood; one passing retry does not erase it.

The first follow-up, after the global engineering gate and your initial invited session, asks specifically: **Did ten presses show ten attacks? Did prone controls match the body state? Did the roll rotate a supported body? Was Slam available after Grab? Did hands visibly grip the chair/bin? Could you remain on the post? Did guard and opponent reaction match contact? Did the first exchange and sustained play remain smooth at the same quality?** For timing problems, ask whether the delay occurred on a fresh press, while queuing recovery, at first loading, after focus returned, or only after sustained play; record the approximate input spacing and visible last action. Then collect controls and combat ratings with the reason for each deduction. Scores supplement the cases; they do not override a reproducible defect. Before that gate, follow-ups report engineering progress and blockers only and do not ask you to begin the full test pass.

For the added boundaries I will also ask: **After a real interruption or target fall, did an old queued attack restart or become a ground move? After release or reversal, did the correct player own the grip, and did one fresh Grab reacquire only the intended opponent? Which U16-C1–C9 situation hid the striking limb, landing, defender or next input? Which exact mode/launcher, saved value or replay diverged after return/reload? Did reconnect preserve the same seat without ghost input, and did Rematch wait for every required vote and start only once?** Include the supplied reproduction-card ID and the visible label/result that disagreed. These questions are asked during the invited pass; before the global gate I report their engineering evidence and blockers.

For U18 I will ask which actual install path appeared, whether the fully downloaded app reopened offline at the same quality, whether an interrupted download stayed incomplete and resumed, whether a waiting update left every active match untouched, and whether explicit reload/removal preserved the supplied saves and settings. I will also ask whether a received link replaced anything unexpectedly, whether wake-lock/focus return changed input ownership, and which device/window geometry caused an overlap. These follow-ups occur only with the invited case and its exact build; the platform-specific engineering gates remain separate.

Freeze, lost input, invalid role controls, phantom damage, severe snapping, broken saves or ownership errors stop the affected pass and reopen its batch. User acceptance records your explicit result. Final release requires its separate authorized gate after the full pass and retests.

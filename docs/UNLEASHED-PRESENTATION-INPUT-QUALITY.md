# Presentation, Input and Cinematics Quality Plan

Ordered work order (Dec 20, 2026). Order is binding: clear the main build
blocker first, then input prompts, then readability before spectacle, then
the four exchanges, then proof. No new moves, no ringless rebalance, no new
controls, no rollout in this plan.

Status key: PROVEN (gate run and passed here) · BUILT (code landed, gate
partly device-bound) · DEVICE (gate is Michael's physical-device check) ·
BLOCKED (cannot proceed without a decision named in the item).

## 0. Main build blocker — PROVEN

Main was broken at 55a813df by the PR #85 merge (duplicate declarations in
impact.js / matwork.js, undeclared `collapse`, double knockdown). PR #86
carried the complete repair; Michael merged it himself (main 2f2fb1ee).
Verified here: the three files parse (`node --check`), and the working
tree's blob SHAs for impact.js, matwork.js, simulation.js, strike-fall.js,
tests/strike-fall.test.js and package.json match live main exactly. All
work in this plan lands directly on main in focused commits.

## 1. Input prompts — remapped keys and the touch slip

- Every current-rules (39) prompt names the player's remapped keys.
  Archived-version prompt strings are preserved verbatim, matching the
  repo's archived-guidance convention. Guard is a fixed binding (KeyI /
  RB) and is named as such. Status: PROVEN — the hintKey sweep in
  main.js (close-start, opening controls line, landing calls, rush
  fallback) plus the existing label()/tray refresh paths, which already
  tracked remaps for primary and tray buttons; the browser spec proves
  a J→G remap re-renders the binding the player is shown. One noted
  exception, Michael's call: the help guide's static prose shows
  default keys and says so in its own text ("The guide shows
  defaults"); the live bindings panel beside it shows the player's
  actual keys. Left as a disclosed static reference, not a live prompt.
- Touch slip prompt: a Slip control sits beside Dodge in the moves tray
  (same `grapple` command the authority accepts for the wriggle — not a
  new gesture, not Guard relabelled). Reachability: the tray is hidden
  unless More is opened, so during a carry the tray copy is NOT reachable
  without opening More; the same control is therefore also surfaced in
  context in the primary button cluster, visible only while the local
  player is carried, urgent while the slip window is open. Status:
  structure PROVEN by the browser spec (placement, defaults, command);
  in-carry visibility is covered by construction in main.js and the
  carry suites; thumb-reach on a physical phone is DEVICE.

## 2. Readability before spectacle

Acceptance cases are the King vs. Queen captures.

- One actionable prompt at a time, priority: urgent defense → queued
  action → eligible move → recovery status. The arbitration rule is a
  pure module (src/prompt-priority.js) with the three capture cases as
  unit tests. Status: PROVEN at the logic level. Migrating every one of
  main.js's ~40 coach writers onto the arbiter is a follow-up tranche;
  the named cases are closed at their sources below.
- (a) Climb competing while both wrestlers are in close: guidance()
  labelled Action "Climb" anywhere within 0.96 of the corner, but the
  authority only climbs inside 0.65 (simulation.js, key "action";
  contextualChoice agrees). In the 0.65–0.96 band Action would exit,
  cover or do nothing contextual — never climb. guidance() now uses the
  authority's 0.65 bound, so Climb shows only when Action would actually
  climb. Status: PROVEN (unit + authority tests).
- (b) Break Grip with 0.2 s left, prompt covering the exchange: the held
  counter already keeps its countdown (match meter) and its button
  (Grab, on-target lit) visible together; no change was needed to the
  pairing. Whether the meter overlay still covers the exchange on a
  phone is a visual judgment on the capture — DEVICE.
- (c) Recovering crowding the stats while Cover and Pin are both lit:
  two routes to the cover were both presented as urgent.
  contextualChoice now keeps the Jump→Pin binding fully working but
  stops flagging it urgent; Action→Cover is the one taught route.
  "Recovering" is recovery-status class — last in the arbiter's
  priority, so it yields whenever a move or defense prompt is live.
  Status: PROVEN (arbiter tests; binding regression-covered by the
  contextual suites).
- Safari Copy overlay: reproduced as text selection under sustained
  drag on the fight surface at desktop widths (the coarse-pointer media
  block already suppressed selection, desktop did not). Fix is scoped
  to fight-surface elements inside #game (canvas, touch cluster, HUD,
  coach, meter, feed, director, stick). Menus and help are outside
  #game and keep selection. Status: PROVEN in Chromium (browser spec);
  the iOS Safari callout itself is DEVICE.

## 3. Four exchanges to cinematic quality

Voluntary rebound, driven rebound, clean corner splash, slipped splash.

- Single contact record: each of the four resolutions now stamps ONE
  record on its event — {tick, kind, surface, x, z, outcome} — at the
  moment of resolution (src/contact-record.js). Animation, rope flex,
  sound, camera and replay read events; the record rides the event so
  no consumer recomputes its own version of the contact. The record is
  derived from resolution state only; it changes no outcome. Status:
  PROVEN (authority tests assert the record at all four resolutions;
  replay/tape suites stay green).
- Rebound classification: voluntary (springOff) and driven (whip return)
  contacts are classified square vs glancing from the approach velocity
  at the recorded tick. A square load sends the wrestler back (existing
  launch physics). A glancing touch carrying the wrestler ALONG the
  span is a movement change: today the boundary clamp zeroes the
  velocity of a sub-threshold approach ("a clamp is a constraint, not
  momentum"). Implementing carry-along changes rules-39 movement and
  would alter existing tapes, so it is BLOCKED on a rules-40 epoch
  decision. The classification data is recorded now so the epoch, if
  opened, starts from evidence.
- Clean splash: the pad takes the weight before the defender settles —
  the defender's settle is the cornerLanding ease that starts at the
  recorded contact tick; the record gives presentation one tick to sync
  pad, body and camera to. Settle behaviour itself is unchanged.
- Slipped splash: the escaped defender takes no damage — already true
  in resolution (only the attacker pays, into the pads); now PROVEN by
  the authority matrix (defender HP unchanged, zero hit events against
  the defender, record outcome "slip").
- Rope flex reads the rig once per frame: bowRope now caches fitted
  bone world positions per actor per tick and reuses them across rope
  spans, and seeds a decaying flex spot from the latest rope contact
  record. Idle ropes already skipped deformation work; that stays.
- Framing both wrestlers and the defender's exit lane on a phone, and
  the close-up/slow-motion replay review, are visual judgments —
  DEVICE. Neither close-up nor slow motion touches live controls
  (replay-only paths), unchanged.

## 4. Proof — timing and feel

- Input windows, baseline first: the slip window (carry wriggle,
  canWriggle: first legal age 20, last 37, period 75) and the crossing
  window (rope follow-up, lateTicks 10: last legal crossing tick
  left=10, first illegal left=11) are pinned by unit tests BEFORE any
  tuning. No tuning was done in this plan. One press earns at most one
  follow-up; Guard, a replacement press, target loss and an invalid
  surface each cancel it; no stale attack fires after recovery — all
  pinned in tests/quality-windows.test.js. Status: PROVEN.
- Authority matrix: both seats × four corners × both ring venues
  (dome, turkey_dome) × clean/slipped, plus guard, low-stamina and
  diagonal-entry cases — tests/quality-corner-authority.test.js.
  Clean hit = exactly one corner-hit damage event; slip = none against
  the defender. Status: PROVEN.
- Replay compatibility: the existing tape/replay suites and the fight
  card stay green; nothing in this plan touches resolution inputs.
  Status: PROVEN (suite results in the run record).
- Presentation review (snap, hand through pad, body through post,
  hidden defender, sound ahead of contact; reverse camera, reduced
  motion, mute): human/device review — DEVICE.
- Performance: tools/perf-contact-compare.mjs captures frame-time p95
  and the game's own press-to-pose readout over a scripted
  contact-heavy sequence and gates against a stored baseline. The
  binding comparison — physical iPhone Safari and desktop controller,
  before vs after — is DEVICE. VM Chromium numbers are a smoke
  baseline only and are labelled as such wherever recorded. Capture
  state: this build environment's checkout carries no binary model
  assets (text-only connector), so a match cannot start here; the
  harness detects that, falls back to a labelled desk capture, and
  the baseline file records exactly that. The in-match capture runs
  on a full checkout with the same script.

## Run record (Dec 20, 2026)

Commits on main, in order: aa0e6a51 (plan + readability core),
6d014884 (remap prompts, touch slip, selection), dbed5fce (contact
record), 59e20e1a (window + authority tests), 4a8301d7 (perf
harness), 4e96b344 (browser spec), cd1ac1fd (fallYaw crash fix —
see below), 9f5ed3c3 (Part B step 1), f037ee24 (Part B step 2),
283f935d (Part B step 3), 85a4fea6 (Pin expectation update).

Full unit suite in this environment: 1,350 tests, 1,259 pass,
91 fail — every failure is in the GLB-rig class (tests that load
the binary wrestler models this checkout does not carry); a keyword
scan of the failures shows none in this plan's areas, and every
suite this plan touches passes: corner, local-rope-followup, carry,
context-command, cpu-brain, cpu-corner-challenge, strike-fall,
replay chapters/controls/history, prompt-priority,
quality-windows, quality-corner-authority, quality-perch,
quality-aerial, fall-yaw-regression (96/96 in the affected sweep,
plus the replay suites). The rig suites remain Michael's-Mac /
full-checkout verification, as they were for the Dec 19 fixes.

Interleaved live fix (Addition A): production crashed at rules 39
("Can't find variable: fallYaw", pose path, downed fighter in
frame). The scratch declaration
`const fallYawAxis=new T.Vector3(0,1,0), fallYaw=new T.Quaternion();`
had been dropped in the PR #85/#86 merge sequence while its use
survived; restored verbatim at src/actors.js:41 from the pre-merge
source, with a regression test pinning declaration-before-use.
The fix is in the deployed build's code path (actors bundle ←
ensemble ← poseOnDeck); the live site keeps crashing on that path
until Michael deploys.

# Part B — Corner / Climb / Aerial Encounters (Dec 20, 2026)

Same HUD/prompt layer, same single-contact-record principle, its own
build order: climb and prompt agreement → opponent challenge and
safe descent → existing aerials and landing outcomes → paired
poses, camera, and sound → device play and replay. No new moves,
no new controls, no rollout.

## B1. CPU corner challenge fairness

Status: PROVEN (unit + live-match tests). The brain
(src/cpu-brain.js) now answers a climb: it reads only visible
state (climber's mode and perch age, distance, angle, its own
stamina/recovery), waits out the tier's reaction delay — so it
sometimes arrives too late — and commits to one station per perch:
rush the corner, bait in the landing lane, or back out of it.
Persona weights choose the station (risk charges, adapt reads the
lane, caution leaves); the pinned difficulty table's
adaptationRate is the chance the read is right and its errorRate
the chance the read is also late. Movement only, on movement-only
ticks: no act is originated, no committed action rewritten, no
pending player input exists in its world (F1–F7 hold; see
tests/cpu-corner-challenge.test.js). The classic policy's downed
roll-away from a perch is untouched.

## B2. Perch mapping and recommendations

Status: PROVEN. The authority's mapping already is the plan's —
Punch aerial_elbow · Kick aerial_kick · Grab frog_splash · Jump
aerial · Action climb down — proven key for key in
tests/quality-perch.test.js, directional/twist variants untouched.
The prompts disagreed and were fixed: guidance (rules ≥ 24) omitted
Grab entirely and now names all five routes with the player's own
labels, leading with "Rival down ·" when the rival is down;
guidance's kick label at the perch is "Flying kick"; the touch cue
names Elbow · Splash · Kick · Dive and the descent. The
recommendation follows rival state and proximity; the pressed move
is never changed. Safe descent: Action's climb down completes
under a camped challenger with no damage window (tested), and the
210-tick perch expiry lives in the sim.

## B3. Pacing

Status: BASELINE HELD. The sequence beats the plan asks for
already exist in the sim — a 210-tick playable perch (the pause
is real: the challenger acts during it, per B1) and a decisive
launch/contact resolution. No sim durations were changed:
lengthening the climb or the perch would alter existing tapes,
and replay compatibility is charter law. The visible weight shift
and settling are pose work on the real rigs — DEVICE/visual
judgment on a phone at normal speed, per the repo's AGENTS.md
motion standard.

## B4. Every landing tells the truth

- (a) Clean aerial: PROVEN at the record level. Dive resolutions
  stamp the single contact record (kind "aerial", outcome "hit"
  at the receiver); exactly one resolution however often the
  button is pressed. Distinct silhouettes/recoils per aerial are
  pose work — DEVICE/visual.
- (b) Interrupted climb / perch takedown: BLOCKED — decision
  needed. No such resolution exists in the simulation: nothing a
  standing rival does can knock a perched climber off the perch
  (grep "perched" across src/simulation.js: the only interactions
  are the climber's own dives/descent/expiry and the downed
  roll-away). Building the reach-and-drop is a new interaction
  with new outcomes on existing tapes, which the plan's own
  "no new moves" line and the charter put behind an explicit
  decision. The nearest existing mechanic is the flying catch
  (mode "caught"), which applies to airborne attackers, not to a
  climber on the perch.
- (c) Evaded aerial: PROVEN. The flight path is committed at
  launch (airFrom); the test moves the receiver away mid-flight
  and the diver lands on the recorded point — no homing, no
  invisible hit, no free damage — with the record's outcome
  "evaded" stamped at that point.
- (d) Grounded corner splash: PROVEN for the two outcomes the
  code has — hit wrestler (splash, record "hit") and hit pad
  (pad-crash, record "slip", defender untouched, only the
  attacker pays) — across both seats, four corners, both venues
  (Part A authority matrix). Sound and deck response key off
  these same events, so the thud and the crash penalty only ever
  follow an actual pad-crash. The plan's third outcome, "miss
  both" (attacker pulls up short, no pad contact), does NOT exist
  in the code: a rush that arrives to an empty corner always
  crashes today. Adding a pull-up outcome is new resolution —
  BLOCKED on the same decision as (b).

## B5. Proof gates

- First playable milestone (same corner, both sides: clean dive,
  takedown off the perch, baited miss, safe descent — distinguishable
  at full speed with the sound OFF): the clean dive, baited miss
  and safe descent are PROVEN at the authority level and framed by
  the perch cinema cue; the takedown is BLOCKED per B4(b); telling
  them apart at full speed with sound off is a visual judgment —
  DEVICE.
- Matrix: both player positions, all four corners, both ring
  venues for the grounded splash (Part A); perch mapping, descent
  and dive outcomes in both seats' geometry (B1/B2 tests use the
  (+,+) corner; the grounded matrix covers all four). First/last
  legal response ticks and one tick outside: pinned for the slip
  and crossing windows (Part A) and the corner slip timing
  (existing corner suites). Repeated inputs: proven for dives
  (one resolution) and the crossing follow-up (one press, one
  follow-up).
- Replays reproduce the same contact and outcome without playing
  cues twice: the record rides the event itself, and replay reads
  the same event stream (replay suites green). A dedicated
  cue-once replay assertion is an open follow-up.
- Device gates — physical iPhone Safari + desktop controller vs
  the baseline (no slower input-to-first-visible-motion, no worse
  contact-frame spikes, no stuck states): DEVICE, Michael's
  verification, instrumented by tools/perf-contact-compare.mjs.
  Never claimed here.

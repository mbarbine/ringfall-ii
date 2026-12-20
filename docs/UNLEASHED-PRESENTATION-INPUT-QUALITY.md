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
- (b) Interrupted climb / perch takedown: BUILT (Dec 20, 2026 —
  Michael authorized the two resolutions; rules 39, no epoch
  bump, tape-safe). The reach is a rework of the collar reach
  (grapple_miss), not a new move: a grapple that would whiff
  against a perched climber, pressed inside the tie-up's own 1.4
  range on the same side of the ropes with no table in the cut,
  is tagged at the press (f.perchReach) and the whiff's own
  expiry — 18 ticks after the press, its strikeWindow boundary —
  resolves the takedown instead of the miss event, only if the
  climber is still perched. The climber's answers are the ones
  they already had: dive, climb down, or the 210-tick expiry —
  each one reached before the expiry leaves the plain whiff
  exactly as it was (all pinned, including a dive pressed one
  tick before the resolution tick, from either seat). The
  resolution follows the flying catch's shape: no HP damage, a
  landed fall (2.15s, falls +1), and the corner-landing ease the
  splash victim already uses, so the way they come off is
  geometry in the record, not a pose swap. One record:
  {kind "takedown", surface "rope", outcome "takedown"} on the
  "perch-takedown" event. Both plan stages are one state — the
  perch presents its early ticks as the climb — so a reach
  pressed two ticks after the climb press is the interrupted
  climb, pinned. Production: the cpu-brain rush station parks
  the challenger ~1.0 out and the classic bot's own grapples
  produce it (F7 intact; pinned in two seeded matches, one per
  seat — other draws bait or back out, as designed). One
  correction to this item's original evidence: standing strikes
  already land a generic hitstun on a perched climber (contact
  does not exclude "perched"); that is unchanged — the takedown
  is the designed resolution beside it. Proof:
  tests/corner-resolutions.test.js (16-run matrix: both seats ×
  four corners × both venues; windows, range edges, off-axis,
  moving target, repeated presses, rules-38 gate).
- (c) Evaded aerial: PROVEN. The flight path is committed at
  launch (airFrom); the test moves the receiver away mid-flight
  and the diver lands on the recorded point — no homing, no
  invisible hit, no free damage — with the record's outcome
  "evaded" stamped at that point. Found while proving the
  milestone's baited miss with the taught Jump dive (Dec 20):
  a missed jump/kick dive crashed the sim at rules ≥ 26 — the
  miss branch read airFrom.toX after the stun transition had
  consumed the called shot's airFrom (the matDive dives were
  unaffected; their branch replaces airFrom first). Repaired in
  place: the landing point is captured before the transition.
  The path threw on every arrival, so no green tape can contain
  it and the repair is tape-safe by construction;
  regression-pinned in tests/corner-resolutions.test.js.
- (d) Grounded corner splash: PROVEN for the two outcomes the
  code has — hit wrestler (splash, record "hit") and hit pad
  (pad-crash, record "slip", defender untouched, only the
  attacker pays) — across both seats, four corners, both venues
  (Part A authority matrix). Sound and deck response key off
  these same events, so the thud and the crash penalty only ever
  follow an actual pad-crash. The plan's third outcome, "miss
  both" (attacker pulls up short, no pad contact), is now BUILT
  (Dec 20, 2026 — same authorization as (b)): the attacker checks
  the rush. The trigger is a dodge press mid-rush — dead input in
  every earlier state, proven by code trace and probe — honored
  only while canCheckRush leaves room to stop: the rush is moving
  (age ≥ 7) and ≥ 23 ticks remain, the exact complement of the
  defender's slip window, so the two windows partition the rush
  and a check and a slip can never race the same arrival. The
  rush eases to a stop over 12 ticks, short of the pads, and
  resolves once on a "rush-check" event with the record
  {kind "splash", surface "mat", outcome "miss"}: no pad contact
  (pad flex, thud and crash penalty all key off "pad-crash",
  which never fires), no HP or poise cost to anyone, the
  cornered wrestler untouched; the attacker pays 18 ticks of
  stun for the stop. The trigger the plan guessed — the target
  vacating — was rejected on evidence: the only vacate is the
  slip, and a slipped rush is the pad-crash by definition (Part
  A); checking is the attacker's own decision, which is what
  "pulls up short" means. One narrowing, stated plainly: the CPU
  never checks its own rush (the classic bot returns no act in
  rush mode), so miss-both is a human-challenger outcome until a
  future AI pass teaches the check; the resolution itself is
  seat-agnostic. Proof: tests/corner-resolutions.test.js (16-run
  matrix, window edges at act-age 6/7 and 23/22 remaining, the
  three outcomes discriminated on the one record, slip-after-
  check, repeated presses, rules-38 gate).

## B5. Proof gates

- First playable milestone (same corner, both sides: clean dive,
  takedown off the perch, baited miss, safe descent — distinguishable
  at full speed with the sound OFF): all four legs are now PROVEN
  at the authority level — the takedown landed per B4(b) — in
  tests/corner-resolutions.test.js (both climber seats, one
  corner, framed by the perch cinema cue); telling them apart
  at full speed with sound off is a visual judgment — DEVICE,
  not claimed here.
- Matrix: both player positions, all four corners, both ring
  venues for the grounded splash (Part A); perch mapping, descent
  and dive outcomes in both seats' geometry (B1/B2 tests use the
  (+,+) corner; the grounded matrix covers all four). First/last
  legal response ticks and one tick outside: pinned for the slip
  and crossing windows (Part A) and the corner slip timing
  (existing corner suites). Repeated inputs: proven for dives
  (one resolution) and the crossing follow-up (one press, one
  follow-up). The Dec 20 corner resolutions extend the matrix
  (tests/corner-resolutions.test.js): the takedown and the
  checked rush each run both seats × four corners × both venues;
  the takedown's first/last legal ticks are the whiff's own
  (press, press +18, escape at +17), the check's are act-age 7
  and 23-remaining with one tick outside each; off-axis,
  just-out-of-range (1.39 / 1.60), moving-target and repeated-
  input cases are pinned for the reach, and the three splash
  outcomes are discriminated on the one record.
- Replays reproduce the same contact and outcome without playing
  cues twice: the record rides the event itself, and replay reads
  the same event stream (replay suites green). A dedicated
  cue-once replay assertion is an open follow-up.
- Device gates — physical iPhone Safari + desktop controller vs
  the baseline (no slower input-to-first-visible-motion, no worse
  contact-frame spikes, no stuck states): DEVICE, Michael's
  verification, instrumented by tools/perf-contact-compare.mjs.
  Never claimed here.

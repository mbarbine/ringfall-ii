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
  RB) and is named as such. Status: BUILT — see the hintKey sweep in
  main.js (close-start, opening controls line, landing calls, rush
  fallback) and the existing label()/tray refresh paths, which already
  tracked remaps for primary and tray buttons.
- Touch slip prompt: a Slip control sits beside Dodge in the moves tray
  (same `grapple` command the authority accepts for the wriggle — not a
  new gesture, not Guard relabelled). Reachability: the tray is hidden
  unless More is opened, so during a carry the tray copy is NOT reachable
  without opening More; the same control is therefore also surfaced in
  context in the primary button cluster, visible only while the local
  player is carried, urgent while the slip window is open. Status:
  BUILT, structure PROVEN by the browser spec; thumb-reach on a physical
  phone is DEVICE.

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
  baseline only and are labelled as such wherever recorded.

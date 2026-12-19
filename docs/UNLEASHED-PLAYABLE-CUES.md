# Unleashed: playable move cues and Showground waypoints

Phases 15–17 and 19, based on `15b7d985cd80eae6d5399b738b7dc921e83e04e6`.

- Local singles uses the same positional checks to label Throw and to dispatch
  the next Grab. A nonreciprocal tie, crossing rope boundary, Guard, or Run
  does not advertise a throw. The local throw cue no longer disappears under
  the older scripted combo text.
- With Run held, the Jump button says Senton only when the current command
  adapter would send the existing move or queue it against the same landing.
  The coach distinguishes immediate from queued use; ordinary Jump remains
  selectable without that chord.
- Showground's Grab cycle now includes every scouting ring. Its minimap
  considers locked markers before acting, so pressing a locked Cup gate
  doesn't silently track its neighbor. Scouting still does not overwrite
  the saved venue or book a fight.

No damage, move timelines, online command format or save schema changed.

## Verification

`npm run test:controls`: 46 tests. New cases trace actual Throw and Senton
receipts and successful contact in either seat and check display/dispatch
agreement for Guard, stale pairs, movement, low stamina and landing timing.

`node --test tests/{ground-map-picker,showground-navigation,ground-route,ground-booking-desk}.test.js`:
12 tests, including the walker against the Three scene graph with canvas,
camera and GLBs substituted by the test harness.

`node tools/check-legacy.mjs`: both rules 1–37 replay samples and the ten
additional historical snapshots were verified against the rules 38 archive.

No physical input, full browser render or release qualification is implied.

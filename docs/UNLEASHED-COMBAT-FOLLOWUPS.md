# Unleashed — explicit local combat follow-ups and corner access

Base `3951d3268f825b4c33762b0d0aef74bf5795afc8`, including merged PRs #57 and #58.

- A fresh neutral Punch or Kick during the final 15 ticks of a reciprocal throw maps to the existing explicit mount or leg-drop continuation. It cannot follow a different target, repeat an old edge, or override Guard, Run or directional intent.
- At an actual turnbuckle the dedicated Corner command maps to the existing inward Action chord. Neutral Action also climbs when the opponent is down but not legally coverable. An eligible cover or signature keeps priority for neutral Action.
- Expand the existing forward walking kick assistance modestly to a 1.65 m gap and .86 directional alignment; no new hit range, damage or homing.
- Local grip guidance reflects the second Grab throw path.

Added real match-stepper regression fixtures for all four posts and a forward kick with physical receipt plus outcome. These are additional acceptance tests, not evidence of a passed integration run. Run `node --test tests/simple-combat-rope.test.js tests/local-combat-journey.test.js tests/strike-feedback.test.js tests/command-input.test.js` and the full browser, replay and repository gates. Local input translation occurs before recording; old authoritative rules and ranked inputs remain unchanged.

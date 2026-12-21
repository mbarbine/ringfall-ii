# Explicit throw reachability

Rules 39 already distinguish Throw from Action: with enough hype, Action can spend the signature; an ordinary Throw preserves it. Keyboard Y and touch More → Throw already expose this. On a standard-mapped controller, RB + View/Share sends the same existing Throw action. Plain View/Share remains Taunt; controller Y remains Action. Earlier rules retain their existing mapping.

Run `node --test tests/throw-reachability.test.js` from a complete checkout on Node 22.19 or later.

| Entry and context | Required outcome | Coverage |
| --- | --- | --- |
| Keyboard Y, touch More → Throw, controller RB + View/Share in a front tie with 90 hype | Normal throw records an authoritative hit without spending signature hype | Both seats for all three |
| Controller Y Action in the same front tie | Signature spends hype and records a hit | Both seats |
| Controller LB switches behind, then RB + View/Share with neutral, forward or across aim | German suplex, Full Nelson Slam or Olympic Slam records a hit and preserves the signature | Both seats for all three |

The edge test covers holds across menu reopening, plain Taunt, a pre-existing RB + D-pad chord, and older-rules mapping. This uses current rules-39 authority and emulated keyboard, touch and standard gamepad inputs, not physical controllers or cross-browser controller mapping. Fourteen tested scenarios are not fourteen new moves. Simulation rules, packet schema, replay format and historical source are unchanged.

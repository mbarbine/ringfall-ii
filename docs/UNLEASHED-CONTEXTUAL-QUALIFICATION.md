# 0.5.1 — Universal contextual controls qualification

Approved Dec 19, 2026. User feedback: controls 2/10, combat 4/10 (previously 2–3/10). Preserve and expand animations; fix command ownership rather than hiding bugs by reducing motion.

## Contract

A physical press must retain identity through capture, context selection, authoritative disposition, rendered motion and outcome. Repeatable eligible strikes must produce individually visible attempts; contextual commitments must be revalidated. Exact legal button/direction/timing combinations have priority. Unsupported attack intent may select an existing appropriate motion only in a validated context. Defense, props, dismount, traversal, existing counter/paired-action ownership and unavailable targets must not be stolen. No guaranteed hits, teleportation or automatic free slams. Deterministic authority owns damage and timing. Model-assisted ranking is future shadow evaluation only; never block the live loop or bypass legality.

## Coverage ledger

| Gate | Current evidence |
| --- | --- |
| 26 context fixtures, 16 actions, 9 directions, 8 opponent states | 29,952 base selector combinations executed with actual rushRoute; repeated deterministic dispatch and equal number of guard variants |
| All 20 authored rush moves | Selector reachability passed; real full match tests not run |
| Native vs assisted diagonal running/airborne punches and kicks | Eight named route selection assertions passed |
| Unsupported perched attack buttons | Six aliases to existing dives; native commands, guard, target, range, prop ownership and aerial catch protected in selector tests |
| Real sprint/air authority and actual corner climb | 36 new both-seat journey fixtures authored, NOT RUN |
| Ten eligible presses and actual limb motion | Prior visual-action audit and browser fixtures present; NOT RUN |
| Original input/translated command/actual move/outcome joined across contexts | Partial; audit still needs complete physical capture and outcome linkage |
| All authored attack, defense, grapple, rope, traversal and recovery families | Open; inventory authority and extend journey/renderer coverage |
| Every venue/device/seat and visible contact, camera and phase continuity | Open; actual browser and hardware evidence required |
| Repeat/contradictory input, recovery and contextual slam validity | Open; assert accepted actions resolve, invalid commands close honestly, no unintended queued slams |
| Latency, 10-minute play and 30-minute rematch soak | Open |
| Original freeze, deployment and rollback | Open |

The matrix uses synthesized context fixtures, not a full simulation or physical device sweep. Passing it does not demonstrate animation quality, timing, damage, real contacts or FPS. Do not inflate selector counts into gameplay tests. Extend with actual command journeys, deterministic replay tapes, rendered rig samples, annotated motion/reference assets and screenshots before promotion. Continue the existing 0.5.1 scope, no MakeHuman runtime or unqualified model integration.

## Evidence

Node 22.16.0: 4/4 tests passed using reconstructed and Git-blob-verified main adapter, actual rushRoute and tested candidate helper. Current hashes: contextual-motion-input.js 1434a2566161b53eb5a869883afc692a27e86786; simple-combat-input.js c0a39e3e42d1fc3af176c872329898a32238b9e0; contextual-motion-input.test.js 63a0cfc6122e68b936b071f6037f8801127d783a; breakneck.js 0fb0b13c7254947d841c5acf2dfd22abc5cf1192. Git ls-remote failed DNS github.com. Full checkout, changed HUD, journey and browser qualification not run. No deployment.

## Motion-aware situational assessment — follow-up to merged PR #79

Base `7793e87c2d626dc35356bd5953752581a4b8814d`. Centralize read-only situation assessment for local input and HUD prediction. Distinguish actual closing velocity from a stale sprint/rebound counter: live assisted rush requires speed >=1.5 m/s and positive approach alignment >.25. For committed running jumps require heading alignment >.55; late steering cannot create an unsolicited rush in the opposite direction. Preserve native explicit commands, ordinary fallback attacks, counter timing, target surface, airborne/grounded/occupied opponent states, prop and existing action ownership. Corner assistance does not override an owned action or held prop. Synthetic incomplete state fixtures retain a heading fallback; real fighters have vx/vz. Thresholds are candidate tuning values, not measured human preference. No new damage, animations, time holds, physics, replay schema or model promotion.

Actual Node 22.16.0: 8/8 focused tests passed on reconstructed selector modules; original 29,952 base matrix cases re-run plus 2,304 new motion/seat/direction cases, each repeated and guard-tested, and targeted counter/prop/ownership and contradictory-heading assertions. All 20 existing rush routes remain reachable. Tested blobs: contextual-motion-input.js `bc0f85832ab77d7607ce246f1e4c57a725ee76ea`; simple-combat-input.js `0727b755ac697d655bafdf4b5dad9d3ea966cbfd`; motion-situation.test.js `9fd94410637d440e481ece9612e584f2cc957d82`. These are selector fixtures, not rendered matches. Full gameplay journey, input-to-pose, contact and browser qualification NOT RUN; fresh git ls-remote failed DNS github.com. Existing authority and model behavior unchanged. Hold pending qualification.

## Relative opponent movement and predicted interception — follow-up to merged PR #80

Base `06b3d64b08150aebcbb74f031b1bd4a60fc54141`. Add a read-only relative velocity diagnostic and an advisory fixed-line rush forecast based on the existing rushBook windup, maximum travel, stand-off, and four-tick contact window. Observe current opponent velocity only for ready, unowned, same-surface targets. Do not extrapolate through an uncertain rope boundary; reject invalid or implausible velocity samples. Within the old 2.1 m selection band, clearly unlikely assisted rushes retain the original ordinary strike edge; unknown or borderline forecasts preserve the previous route. Between 2.1 and 2.6 m, assist only when the target is moving toward the fighter and the existing travel budget has a plausible interception. Explicit native moves, guard, counter, flight heading, ownership, animation duration, damage, hit volume, and the actual fixed flight trajectory are unchanged. No homing or target position modification. The diagnostic exposes relative closing and transverse speed; selection uses the launch-time target velocity and authored flight path, not an extrapolation of the attacker's prelaunch running velocity after commitment. The constant-velocity forecast is a conservative heuristic, not an authoritative hit solver; fighter-specific reach, obstacles, future input, collision, and acceleration can invalidate it. Tuning and actual hit/miss rates need real gameplay evidence.

Actual local Node 22.16.0: 13/13 focused tests passed, including the prior 32,256 selector cases and 1,500 new trajectory scenarios across all 20 rush profiles, mirrored/rotated and deterministic repeated evaluation. New tests cover mutual closing, retreat, lateral travel, pass-through, earlier commitment, explicit precedence, matching HUD prediction, and unknown data. Exact tested blobs interception.js `133f16aee32b5708449200a90c6a1bec94490a6c`, simple-combat-input.js `fa73f1385111ff3335ce7e24a86d562b36dfb3b9`, interception.test.js `a5f40e1c7f7dae2cbe4c8054da01a7ca34464fb8`, actual unchanged rushBook `0fb0b13c7254947d841c5acf2dfd22abc5cf1192`. No actual match, full simulation, rig/contact or browser qualification performed; fresh git ls-remote failed DNS github.com. Next: actual moving-opponent journeys (both seats, advance/retreat/lateral and changed direction after takeoff), resolved event and pose verification, false-positive/negative calibration and replay equality. Hold production.

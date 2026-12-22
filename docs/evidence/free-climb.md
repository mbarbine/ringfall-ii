# Steerable climbs, contested landings and recovery

December 22, 2026 · [source base](https://github.com/mbarbine/plathorm-FRWF-2/commit/0fb31881e1fbb4348e52e25f695878da714e868c) · [controls](../controls.md)

## Playable routes

| Starting position | Input sequence | Consequence |
| --- | --- | --- |
| Yard oak | Steer and pause. Jump to the pallet, table and rail, then Punch | An elbow connects from the rail. Three transfers add nine hype on contact, subject to the normal cap. |
| Turkey Dome, ringside table | Aim toward the right stack, wall and cage in turn. Press Kick | The kick starts at cage height. Transfer paths stay outside the apron. |
| Yard rail, rival on wall | Jump toward the rival. After the check, press Grab | The wall holds. A splash can drive the fallen wrestler into the speaker. Removing that speaker preserves the hit without a break. |
| Yard pallet, rival on table | Jump at the occupied board | An unguarded check breaks the table once and drops both players. A braced defender stays on the intact table. |
| Dome, centre ring | Grab, then Slam | The receiver rotates through the throw. The landing drives asymmetric shoulder, hip and knee motion. |

These are arranged openings. The sequences use ordinary commands for all subsequent ticks. They exercise Holly Claw and The Wrecking Ball in both slots. They do not measure how often the CPU chooses a route in a match.

## Integration

Fresh local and room cards opt into `climb-v2` under rules 39 with the existing hands-full policy. Unmarked recordings and `climb-v1` retain their previous paths. The 60 Hz authority owns grip progress, ledge position, stamina, occupancy and jump endpoints. A hop uses the existing direction and Jump press. Simulation geometry comes from measured supports and intact scene objects. A scene mesh or camera never supplies a collision decision.

The first 42 percent of the climb is a setup. After that, reach depends on height difference, horizontal travel, clearance, aim and available stamina. A transfer has a fixed destination. Landing rechecks the support, defender distance and brace. A defender can leave or sidestep during flight. The CPU can choose a shortcut, defend or dive. A successful dive after a transfer adds three hype per hop up to nine. A missed jump cannot award an aerial hit.

The pose layer places alternating feet on the climb, lifts the trailing boot through the jump and compresses on landing. The outgoing elevated pose sheds its support offset before gravity adds fall clearance. Coupled angular springs model delayed trunk and knee response on top of the existing fall pose. Sampling starts from the recorded impulse, mass and material. Reduced motion bypasses the extra recoil. The sightline pass preserves active supports. Sound and haptics distinguish footfalls, checks and counters.

## Reproduction

- Run `node --test tests/free-climb.test.js tests/climb.test.js` for transfers, previous cards, command replay, packet samples, material response, mute, interruption and fitted pose checks. The tests check approach and destination offers across five venues, including both speaker positions.
- Run `npx playwright test tests/browser/object-context-actions.spec.js -g "Yard table"` for the 390 × 844 touch and keyboard journeys. These use the live training UI and read-only evidence. They walk Chad Kinsey to the Yard table against Dale Damage.
- Run `FRWF_FREE=1 node tools/capture-climbs.mjs` to capture six sequences in each player slot with Chromium and WebGL. The default output is `test-results/vault`. The script checks projected landmarks, finite poses, render immutability and browser errors. Use `FRWF_CHROMIUM` to point to a local Chromium executable. Omit `FRWF_FREE` to capture the prior routes.

Coverage is limited to supported geometry. The fitted checks sample joint centres around contact and do not prove continuous mesh or cloth clearance. Full-body passive ragdolls, physical controllers, live network latency, crowded tag interference and coverage of the full roster remain open.

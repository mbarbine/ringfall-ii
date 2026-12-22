# Environmental chains and slam motion

December 22, 2026 · rules 39 · 60 Hz · source base [80f9659d](https://github.com/mbarbine/plathorm-FRWF-2/commit/80f9659d247e87726423a16d96d4522bffd1d026)

## Find a launch

The striped edge marks a climbable surface on the far side of the venue. In a ring venue, leave the ropes and use the far aisle. The loose table sits at ringside. The oak uses the existing tree model. Its fitted timber steps mark the supported route. Other trees, wall scenery and the separate Showground remain decorative.

| Venue | Left support | Right support | Other support |
| --- | --- | --- | --- |
| Yard | Oak | Wall | Intact table |
| Backstage | Wall | Cage | Intact table |
| Underground, Dome and Turkey Dome | Cage | Wall | Intact table |

Stand near a support with free hands and at least 10 stamina. Use Corner (R, LT or the named Climb call). The table takes 26 ticks, the oak and wall 43 and the cage 50. A rival can strike during the approach, throw a piece of equipment through the occupied height or spend 9 stamina on a close Grab to pull the climber off. A pull takes eight ticks to reach the legs. A jump or descent during that window defeats it. A completed pull at the tabletop can break the board. A second wrestler cannot claim the same support.

On top, face a rival on the same floor and press Punch for an elbow, Kick for a diving kick, Grab for a splash or Jump for a crossbody. Steering and Guard retain the aerial variations. A launch needs a clear lane and 0.65–6.5 metres of range. A ringside launch cannot cross through the ring. Use Action, Dodge or Corner to reverse the climb, even on the way up. A 168-tick timeout starts an automatic descent at the top.

## Make the next contact count

- A clean standing upper-body hit into the front of a support can produce a rebound. The cage returns the rival farther than the wall. A new Grab before recovery can start a lift and slam. The rebound itself adds no damage.
- After a clean swing or overhead, press Shove (H) to drive the piece forward. After a shove, press Punch for a swing or Guard + Punch for an overhead. Kick or Throw can end either route with a projectile. Each opening permits one link after the active frames. The player still needs stamina and the same intact object. A block, sidestep, interruption or miss can end the exchange.
- Dodge through tick 18 to slip a rear chair setup. If already seated, press Guard + Grab during ticks 31–43 to spend 8 stamina, turn out and leave the chair intact. The shoulder drive lands on tick 44 and the chair breaks on tick 68 if the sequence continues.
- The receiver now tucks, twists and opens the trailing limbs before landing. Mass changes the delay. Existing grip, flight, impact, damage and recovery timing still drive the throw. Reduced motion skips the extra movement.

## Reproduce the checks

Run from the repository root after installing dependencies and Playwright Chromium.

```sh
node --test tests/climb.test.js tests/breakfall-frames.test.js tests/turkey-dome.test.js
node tools/capture-climbs.mjs
FRWF_STATIC_PREVIEW=1 npx playwright test tests/browser/object-context-actions.spec.js -g 'Yard table'
```

The capture tool writes JPEGs and a frame manifest under `test-results/climbs`. It uses the game renderer and real simulation inputs from arranged opening positions. It samples live and alternate camera angles and checks projected landmarks, finite coordinates and state immutability. The phone test walks from the training start with the real controls. The two tests have different purposes. A rendered sample does not measure real-time frame rate.

Fresh local matches and new room cards opt into `climb-v1` alongside `hands-full-v1`. A saved card without that field keeps its old behavior. Ordinary packet rows keep their 91 fields. Occupied supports and falls append temporary pose data. Both players need the updated client to display those poses.

## Remaining checks

The fitted hand and foot targets approximate contact. These surfaces use fixed approach paths, with no free-form mesh traversal or transfers between fixtures. Dense multi-wrestler contact, controller feel, slow live network conditions and actual phone performance still need playtesting. Full cloth self-collision and unconstrained rigid-body ragdolls remain separate work.

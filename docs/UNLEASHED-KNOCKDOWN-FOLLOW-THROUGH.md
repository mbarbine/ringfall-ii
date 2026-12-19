# Unleashed: knockdown follow-through

In local singles, Run + Jump books the existing Senton during the last part
of your confirmed strike's recovery, or while the downed opponent is still
settling. Previously this worked after a throw or once the opponent was
already ready for ground offense. The HUD distinguishes a queued landing
from an immediate Senton. Normal Jump, directional running leaps, and
Guard stay on their existing controls.

The adapter records the existing Fly command; it does not change the
senton animation, damage, pace, match version, or room command format.
The existing ground queue owns target lock, range, floor, stamina, timing
and cancellation. Pressing Guard cancels the reservation. It will not
reserve across ropes, against an unrelated target or when out of reach.

`node --test tests/{local-combat-journey,simple-combat-rope}.test.js`
includes real seeded Kick knockdowns for both seats, a same-target
Senton start and contact, and a separate Guard cancellation.

## Uppercut follow-through

A clean uppercut holds the existing impact point, then lets the glove rise
past it instead of keeping the arm stuck to that point. Running and
corkscrew variants share the render-only release envelope. Blocks and
misses do not use the clean-hit release, and older rules retain their
existing fitting path.

`node --test tests/uppercut-release.test.js` checks the release curve and
production contact fitting on synthetic rigs with a real seeded hit.
At four ticks after contact, the sampled wrist rose 137 mm instead of
50 mm, with unchanged arm lengths and match state. These are sampled
fixture measurements, not full-roster or live-render verification.

# Open Rules: mount, block and reversal

This is one paired-animation pass for the local Open Rules exchange. A clean
mounted punch still plays toward the head. When the receiver blocks, the rider's
arm meets the already-posed forearm instead. Body blocks hold a lower screen.
The recorded block finishes its recoil even when the player releases Guard.
A successful bridge gets a separate lift, weight shift and braced recovery.
The HUD distinguishes an open reversal window from an escape already in progress.

The solver reads simulation ticks, guard state and confirmed impacts; it changes
no input windows, damage, physics authority, rules identifier or stored tape.
The local exhibition still does not record or share a match. Ordinary and
historical matches do not opt into the new pose adjustments.

## Reproduce the rig check

```sh
MOUNT_EXCHANGE_RIG_REPORT=1 node --test tests/mount-exchange-rig.test.js
node --test tests/open-mat-{knee,reversal}.test.js
npm run test:legacy
```

The rig test runs both seat assignments and both roles for Atlas and Nova.
Each configuration runs a clean punch, a blocked punch or body shot, a staged
next strike that is canceled by the bridge, and recovery to standing. It
repeats all eight exchanges and compares all 105 sampled frames per exchange.
It also tests guard separation and checks that posing never mutates match state.

For these two rigs, at the contact tick, the blocked punch's hand-to-forearm
landmark distance fell from 328–520 mm to 60 mm. The sampled blocked body shots
ended 60–87 mm from their forearm landmark. Clean punches keep their old
target. These are joint-landmark distances, not a claim of skin collision,
whole-roster contact coverage, or new motion-capture assets.

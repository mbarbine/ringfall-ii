# Unleashed — physical impact and full-match audit

Base: `f35493cf744ebca091fdf7989126d3ed38370076` (PR #41 merged). Implementation crosses phases 2, 3, 6, 7 and 9 without promoting a new rules ID or live experimental AI.

- Four surface response profiles (canvas, rubber, yard turf, concrete), with ringside floor distinguished from canvas. Existing fixed-step articulated limb motors now vary damping, friction and bounded restitution by surface. The torso/root is still kinematic; no claim of full rigid-body ragdolls.
- Sampled secondary regional recoil: neck, trunk, hip and twist have different delayed, damped envelopes; no additional authoritative contact or RNG.
- Mounted strikes and palm/smack audio have their own short spectral/surface response, distinct from a full landing. Existing mute, crowd and miss contracts preserved.
- Offline full-match, side-swapped deterministic Fight Lab report with event hashes, finish mix, seat gap, attempts, clean hits, blocks, misses, distinct landed moves, entropy, repeated landed actions and longest no-contact interval. Timeout is explicitly reported, not counted as a finish. The metric counts observed outcome events with move IDs, not all legal move routes or raw button presses.
- Added focused fixtures. Isolated math and audit assertions executed during authoring; actual Node regression suite, real-rig and native-device validation, full-match cohort results and production deploy not yet verified.

Run:
```sh
node --test tests/physical-impact.test.js tests/sound.test.js tests/articulated-contact.test.js
node tools/fight-lab-full-match.mjs --pairs 16 --seconds 180 --verify-determinism
npm run test:legacy
npm run build
```

Compare actual rendered falls and standing reactions across venues, especially opposite axes, pins, boots and floor minima. Use fresh cohorts before adjusting live policy. This batch does not deliver the full authored animation catalog, high-resolution hero assets, authoritative full-body physics, expanded interactable lifecycle or WebGPU migration.

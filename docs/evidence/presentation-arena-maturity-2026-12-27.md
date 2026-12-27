# Living arena maturation — December 27, 2026

Integrated onto exact main b120fc1958ec64b6059a864d01221dbec2b9ad03, retaining all concurrent work and leaving the separately held build-observer candidate intact. Owner approved the four presentation improvements and direct integration. This is a coordinator-owned cross-lane integration (crowd, front-row, referee presentation, audio and lighting), not a change to wrestling authority.

## Player-visible behavior

- Nearby front-row spectators lean away from a short, bounded projection of visible outside-ring movement, retaining their own seat and strongest local impact response. Repeated renders and seeks do not accumulate displacement.
- Officials prioritize the actual defender in a sustained lock or standing count, retain genuine recorded rulings on rewind, and avoid false flinches or rulings from blocked nested contacts and administrative pair recovery.
- Crowd-section audio follows recorded spatial coordinates rather than event serial parity. At most two section cues per dispatch and three overlapping section voices; per-section cooldown, existing sample decode, soft limiter and mute cleanup are retained. Unknown positions are centered. Existing impact and house audio remain separate.
- Existing fill and terrace practicals respond subtly to sustained visible tension, with resolved impact wash taking priority. No added render objects, exposure changes, or new shadow passes. Reduced motion and existing performance visibility controls remain in effect.

## Verification

Node 24.11.1 Linux. Matched baseline (host-behavior regressions plus existing coverage) 19/30, eleven failures. Final expanded 36-test candidate passes on three serial runs, zero failures, skips or cancellations. Actual changed source and new test blobs matched their executed bytes. Eighteen repository baseline dependency identities rechecked against current main.

The test harness uses real changed presentation modules, controlled scene objects and Web Audio nodes. The isolated referee fixture supplies the exact smooth helper from motion.js; the lighting test uses explicit Three, directLights and impact-wash adapters. These are not real Three asset/mixer rendering, native WebGL/audio playback, full application build, device performance or F00-F10 acceptance. Do not claim those gates from these receipts. New root .test.js files participate in the existing test runner's root glob.

Final candidate log SHA-256 c4780c559e3cbbab8902fb1a478161b1b9b2b8118a8e7aec782878f2b01e6779; repeat f04e5821586b7d85db6e299731fcdb664d90c66dd46fd1a12f8b9aa73442562f; fresh merge verification 171ef5433df82f6b479936dbe5f3b7baea26eecb3a59e6cb0bab53e9990cf901; matched baseline 1eeaddc11abd7cca7160c5ef533c1d416b08b1a50aab3d9782a264dd4ad1f070.

Exact tested changes:
- src/crowd.js: bfc0179b190e5c8cebb6564c57e9c658db09ed35
- src/front-row.js: 3a2d44e15bd28d1d1631fcb51c43a187740290d7
- src/referee-beats.js: 30ca20c9f2e14bdf765881412ee04858854e313b
- src/sound.js: c8d6a292f34adadd2e4b897550a0a20d276d2569
- src/house-light.js: f8c9d5837c459833f659cc8ccd4fa6fca330f6d4
- src/crowd-life.js: efa3c982aaa73902c69d98b33eacd98277d8e7fc
- tests/presentation-arena-life.test.js: 9b03e554f9f6f127675284007c996a1a84730fc1
- tests/presentation-arena-audio.test.js: 7a2211c75254eaf6f45e537b38096c462a51531c
- tests/presentation-arena-light.test.js: fd5e5e74575dace5cc0b5977b115747274d51ff0

No simulation rules, archived source files, provider settings, billing or release gates changed. Rollback: revert this isolated integration; preserve later unrelated commits. Verify the resulting hosted build and real visual/audio behavior independently.

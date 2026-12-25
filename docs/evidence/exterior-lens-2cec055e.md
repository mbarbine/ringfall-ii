# Exterior fixture clearance: grounded head and torso

Base: 2cec055e353d72add2c3c2e05cbf7174753b711b. Previous exterior framing #137 and guard and Gym source corrections already present; do not reapply them. Concurrent #142 is limited to the PWA Worker and its tests.

The existing fixture-ray calculation uses the authority origin (at the boots for a downed wrestler) and a standing height for grounded/mat states. This can leave a real low head line obscured while the original ray passes the obstacle. The candidate samples the current fitted head/chest/pelvis world translations once per low actor per clearLens invocation, retains the original estimate and strongest rise, and keeps the existing 2.42 m rise cap and air widening. Arena opts in only for current live two-player exterior play on the same floor. Fixed, replay, tabletop, reduced-motion, spectator, pin/lock and historical camera paths keep their previous estimate. No authority, damage, animation, material, geometry, resolution, move or venue changes.

Executed locally with Node 22.16.0: exact original sightline.js blob cc1be6d363299e2fbcdf53e5994951b0f542ab62, candidate blob bff95b86d86a220c7bcf8138a70258bddaff6387, regression test blob 55622154098b967c1533781bddd441a214645c72. Same 20 tests: original 3/20, candidate 20/20. These are numerical geometry/component fixtures with controlled bone matrix doubles and a local dependency containing the relevant current equipment dimensions, not actual fitted Three.js rigs. The original first fixture suite was retained as failing (baseline 3/19, candidate 5/19); its head ray required more than the existing bounded rise. The corrected scenario uses a shorter, physically plausible body offset and a fixture within the existing budget, with a separate explicit near-head cap test retaining the out-of-budget behavior. A deterministic 10,000-fixture comparison yielded 17,500 exact camera-coordinate comparisons (default path and older-rule trap-rig cases). No new rendering or FPS result.

Local logs SHA-256:
- baseline c8aa56c5c80358cf9dd219a6f60ffbf11deef687d03e026dbb6610ae4230c503
- candidate 48827207a110dcb7e133dc6065aa919f9040ad4728115f50cf706bfae77e7d92
- parity 64e154a2caa29343578c8f9adaffa493f1c475ea1d54dd65d281ec7515c4e1ca

Full repository checkout remains DNS-blocked; local Node below package requirement. Arena integration source-reviewed only. Full controls/build/native rigs, final camera occlusion after damping, normal-speed actual browser motion, performance and physical devices remain unqualified. Preserve the original limit rather than claim every obstructed ray clears; if required rise exceeds the cap, final clearance/occlusion remains a real visual-review obligation. Draft; do not merge/deploy before relevant qualification.

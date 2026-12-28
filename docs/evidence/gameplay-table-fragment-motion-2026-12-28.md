# G03 — table fragment contact and settling continuity

The operator's reviewed FRWF performance recordings motivate a qualitative requirement: debris should settle after contact rather than accelerate or keep creeping. This is an authored presentation correction, not a fit to human contact forces or an AI training result.

Replace only the horizontal scatter distance in tableFragment with a bounded Hermite braking curve that matches incoming horizontal speed at floor contact and becomes stationary at the existing .55-second rotational settle boundary. Preserve the original exact two-second endpoint, airborne poses, orientation, vertical bounce, material, collision outcome and authority. Both modern render paths consume this existing function without changes.

## Matched evidence

Baseline module 894f56ae461a197be3f60ec39552c6e1ffbdb723; candidate 85cb89111e68dd32455022db02028b8a53be2a04; existing test 0ac0cd60666994e70eb4b3312c3e7635987c6ae6; new regression 9589d4ee0a00d5dfacaef8ae192013f79ad194bc. Executed exact modules with no substitute imports, Node v22.16.0 (below the full game's supported minimum). Baseline 4/6, candidate 6/6 twice; both original floor support and replay/reduced-motion tests pass. 12 fragments on two floor heights, 24 floor-contact cases. Finite difference at floor contact (10 microseconds): baseline mean outgoing/incoming horizontal speed ratio 2.449914252, candidate .999998346. Remaining horizontal drift after the .55-second settling window: baseline mean 5.245810940 mm, max 7.144449268 mm; candidate exactly zero in all cases. All 24 final full outputs, 1318 airborne samples, and 5784 non-horizontal pose/material samples matched exactly across versions.

Logs SHA256 baseline 6c83d35fbcbd560333629c78d3d6efb8f72851f7d75010ba959102e22a4a44d1; candidate 4dc6abfff844dcfd7b57b86e7478b425e5e02c5ccab612ee11eeaa3ea2455b76; repeat 87c7a841861409598031d95856f28d398063d33a00fa15516030454c2cd192c7; metrics 7295000253f7bf27ffc606cfd7c1080a81259e9bab656d4aa68d32daa88c928b. Private evidence archive SHA256 e26157308f71c174e9d79abc17031f53808c4f0d312271f8cefb6949aaa7b8af. No raw footage or personal measurements in repository.

Native Three.js actor/ringside rendering, supported Node, full game acceptance and normal-speed human review remain open. The runner lacks the exact dependencies and public endpoint connectivity. The numerical results are not observed live game footage or proof of player-perceived improvement. Rollback: revert this narrow source commit without rewriting concurrent history.

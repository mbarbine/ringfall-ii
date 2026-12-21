# Contact and impact review

Open index.html and choose **Roster matchups**. The offline viewer keeps the original Chad and Dale clips as a separate comparison set. The new roster and exit strips cover entry through impact. The impact tab samples the subsequent response with its own closer camera. The three tabs use independent runs. A move may have different opponents in each.

## Reproduce

Use the checkout's Node dependencies and Playwright Chromium. Run from the repository root.

```sh
node tools/roster-grips.mjs
node tools/roster-grips.mjs --exits
node tools/capture-grips.mjs --roster
node tools/capture-grips.mjs --exits
node tools/capture-grips.mjs --impacts
node tools/build-roster.mjs
node tools/check-roster.mjs
node --test tests/roster-grips.test.js tests/grip-continuity.test.js tests/impact-accent.test.js
```

The browser runs the local command resolver, fixed simulation and Arena renderer with a seeded, stationary defender. Intermediate ticks still update the pose. Only selected ticks draw. This cannot establish real-time pacing, input latency, camera transitions or physical controller feel.

## Review boundaries

The 22 pairs sample the 23 built-ins in both roles. The additional 32 exits cover four directions against Chelsea using UFO Mark (atlas) and Wrecking Ball. Collar residual is the distance between the palm proxy and collar target. Direct wrist samples measure the rig against its solver target, so zero does not prove skin contact. The 63 roster routes without a direct support anchor and all 32 exits need independent palm and garment checks. Hip excursion is a weight-transfer proxy. Landing steps are measured before deck deformation.

The 15 impact sequences sample the performance rig at impact and 6 and 18 ticks later. The full articulated solver has separate numerical checks. Modal amplitude and injury uniforms are inputs to rendering. Verify visual contrast and floor clearance separately. Repeated flat-back silhouettes and ropes across the normal broadcast shot remain concerns. A close inspection camera can hide the latter.

The checklist tracks 528 league entries and 11 mat entries. Synthetic damage tests exercise shared presentation logic with each damaging ID. A real hit must still be demonstrated for each route. Each entry needs applicable miss, guard, reversal, timing, recovery, environment, reduced-motion and device checks. See roster-move-audit.md for complementary simulation coverage.

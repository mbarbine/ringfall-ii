# Unleashed — HDR presentation and adaptive rendering

Base: `9220a43c285ee1fe26ba65d15e81e83318392633`. This change is additive to PR #39 and does not alter simulation, room protocols, action timing, replay records, wrestler assets or archived rule graphs.

## Implemented candidate
- Five original analytic HDR reflection probes matched to the arena lighting. Linear radiance is generated deterministically and prefiltered through Three.js PMREM; no third-party assets or runtime asset downloads. The map enhances existing PBR materials, not geometry or facial fidelity.
- One owned probe target per arena, released on venue change or runtime disposal. Existing external environments are respected; unsupported HDR or generation failure falls back to existing lighting. Disabled on Performance and non-Cinema mobile. Rules below 39 retain the historical appearance path.
- Cinema-only, bounded scene-linear optical halation before tone mapping. No event-driven full-screen flash or motion effect.
- Canvas pixel budget: 8.29M Cinema, 3.5M desktop Auto, 1.6M mobile Auto, 1.5M Performance. DPR and existing adaptive caps remain upper bounds; this is a resolution cap, not a frame-rate guarantee.
- Sustained render stalls between 120ms and one second are included in adaptive quality instead of being ignored. Background suspension gaps reset the slow streak.
- Added deterministic CPU fixtures for probe data, venue differences, resolution bounds and severe-stall behavior.

## Qualification
The pure radiance generator and pixel-budget functions were exercised in isolation while authoring. Repository Node tests, WebGL shader compilation, PMREM support/fallback, GPU performance, visual playability, material tuning and device compatibility still require qualification against the exact integrated revision. No production release claim.

Run:
```sh
node --test tests/venue-radiance.test.js tests/frame-budget.test.js
npm run build
npm run test:browser
npm run test:legacy
```

Compare the same Film Room frame and opening in Auto, Cinema and Performance across all five venues, including a venue change, replay seek, historical rules, low-end phone and physical desktop GPU. Check exposure, skin tone, reflected light, shadow quality, resource retention and frame-time percentiles. Treat the result as a rendering foundation, not completion of photorealistic character assets, authored animation, active ragdolls, WebGPU conversion, open-world expansion or full Unleashed acceptance.

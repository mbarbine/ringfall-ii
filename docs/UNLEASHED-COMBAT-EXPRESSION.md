# Unleashed — combat expression and full-match diversity

Base: `6a505e54e446acf91ba5862320466254cfea525d`. Separate from the material-impact PR #42.

- Shared eight authored strike families plus neutral fallback distinguish punches, hooks, uppercuts, slaps, headbutts, kicks, sweeps and drive attacks. Bounded delayed receiver response accents layer into existing neck, torso and brace motion. No changes to strike reach, damage or timing.
- Current-rules camera impact follows the same confirmed contact envelope, rejects future events, and preserves fixed/tabletop/reduced-motion exclusions. Historical camera path is retained.
- Existing strike synthesizer uses family-dependent spectral emphasis and transient duration. No extra audio sources or fake contact cues. Existing mute and volume bus retained. The shared audio improvement also applies when listening to old cards.
- Filtered procedural skin microfacet roughness complements HDR venue reflections; no new hero geometry, assets or textures.
- Offline full-match diversity tool generates reciprocal fixtures across five venues and reports repetition, distinct moves, control changes, longest lull, finish mix and seat/fighter hit share. No AI policy activation. Run `node tools/fight-lab-full-match-diversity.mjs --pairs=100 --seed=730001`.

Authoring checks exercised 328 strike samples and rejection of block/miss/future cues. The new tests and full-match audit have not been run in a complete checkout; native GPU, shader, audio, actual rig, live fairness and production receipts remain open. Run `node --test tests/combat-expression.test.js`, full tests, browser suites and historical replay gate. No claim of completed authored animation, active ragdoll, hero assets, object lifecycle or world expansion.

# Unleashed — combat expression and full-match diversity

Base: `6a505e54e446acf91ba5862320466254cfea525d`. Separate from the material-impact PR #42.

- Shared eight authored strike families plus neutral fallback distinguish punches, hooks, uppercuts, slaps, headbutts, kicks, sweeps and drive attacks. Strike-specific gains shape the existing coupled neck, torso and twist response from PR #43, without stacking two receiver solvers. No changes to strike reach, damage or timing.
- Current-rules camera impact follows the same confirmed contact envelope, rejects future events, and preserves fixed/tabletop/reduced-motion exclusions. Historical camera path is retained.
- Existing strike synthesizer uses family-dependent spectral emphasis and transient duration. No extra audio sources or fake contact cues. Existing mute and volume bus retained. The shared audio improvement also applies when listening to old cards.
- Filtered procedural skin microfacet roughness complements HDR venue reflections; no new hero geometry, assets or textures.
- Offline full-match diversity tool generates reciprocal fixtures across five venues and reports repetition, distinct moves, control changes, longest lull, finish mix and seat/fighter hit share. No AI policy activation. Run `node tools/fight-lab-full-match-diversity.mjs --pairs=100 --seed=730001`.

Authoring checks exercised 328 strike samples and rejection of block/miss/future cues. The new tests and full-match audit have not been run in a complete checkout; native GPU, shader, audio, actual rig, live fairness and production receipts remain open. Run `node --test tests/combat-expression.test.js`, full tests, browser suites and historical replay gate. No claim of completed authored animation, active ragdoll, hero assets, object lifecycle or world expansion.

## Integration after concurrent merges

Reconciled PRs #42–45 at main `08fde27b10504e88bdb96463d4725fa2e21d5a3e`. Preserved grounded acoustic tails from #43, unified palm timbre gain, retained the existing recoil solver and all Open Rules mount changes. The complementary diversity report uses the established `measureBout` complete-match path, unlike the capped event-ledger cohort. No full qualification claimed.

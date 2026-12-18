# Unleashed — impact reconciliation

Integrates PR #42 (`aed3a971d66759575f97da5d978f2ebe113de5a1`) into the post-#43 main (`eeaa6a51943689c0bad337955723a47fb123272d`). PR #44 uses independent mount-exchange files and is untouched.

- Retain #43's regional standing recoil, mounted/palm audio, full-match Fight Lab audit and fixtures.
- Use #42's more complete material table as the single source for limb response, including separate joint/tip friction, vertical impulse and torso/neck coupling. Canvas retains its earlier coefficients; concrete has a smaller rebound than canvas. The #43 surfaceResponse helper is a compatibility projection of that table, not an independent physics model.
- Retain #42's confirmed-event filtering, zero contact-counter reset, reduced-motion/airborne defaults and coupled torso/neck springs. Avoid layering duplicate material solvers.
- Preserve both sets of tests and both historical implementation documents; this note supersedes their conflicting material-tuning values. No modification of simulation authority, replay payload or archived graphs.

Qualification pending: run both focused test files plus articulated-contact, powerbomb recoil, audio, historical and full repository gates; compare actual rigs and physical devices. No new test result, production receipt or hardware claim is implied by source reconciliation.

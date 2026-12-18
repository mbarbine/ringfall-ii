# Unleashed — material-specific physical impact

Base `012599906e20fb82e1ff51038823984ebf23a6e7`. Independent of PR #41; no edits to its files. Rules 39 authority and legacy paths are untouched.

- Canvas, concrete, rubber and turf now have different joint damping, tangential friction, restitution and initial upward impulse. Ringside on a ring venue uses concrete; airborne responses retain the previous default.
- The existing articulated particle solver receives the material profile. Defaults preserve the original canvas coefficients. A bounded two-segment angular spring transfers a portion of the impact from torso to neck; it starts and decays on the match clock and is suppressed by reduced motion.
- Confirmed landing selection accepts recorded defender or target, ignores explicit blocks/misses and future events, and retains support for older untyped impulse records. Reset the contact counter before early returns.
- New pure and integrated solver fixtures cover surface differentiation, backwards seeking, bounded response, target selection and floor constraints.

The pure functions were exercised with 3,404 deterministic samples (four surfaces × 851 samples) and focused assertions during authoring. Node/Three.js tests and actual skinned-rig qualification have not been executed here. Run `node --test tests/material-impact.test.js tests/articulated-contact.test.js tests/powerbomb-recoil.test.js` plus the normal test, build and historical replay gates. Inspect throws, hard-surface landings, head/boot clearance and normal-speed recovery on real rigs. This is an extension to the hybrid render-only response, not full rigid-body ragdolls or new physical combat authority.

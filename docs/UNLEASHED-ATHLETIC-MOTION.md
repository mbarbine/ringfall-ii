# Unleashed — seekable athletic motion

Base: `57b222ae713cb94966b524646505cb3eb6fa2c76`, after HDR PR #40.

## Implementation
- Sample ordinary ready-state walk/run foot targets directly from recorded gait phase, current velocity and stance fraction. Support travel cancels root travel at constant velocity; swing uses a continuous cubic phase envelope and zero-lift touchdown.
- Preserve direction-sensitive forward/backpedal/strafe behavior, character-specific stride and lift, hurt-leg asymmetry and existing IK reach and pelvis correction. Grip, carry, throw, strike, reaction and special locomotion keep their previous contact paths.
- Use sampled authoritative facing for this ordinary locomotion path; no dependency on previous rendered yaw. This is not a guarantee of pose determinism for every state: transition blending, other poses and camera history still require separate review.
- Add bounded facial exertion from recorded stamina reserve, movement and active action phase; existing contact expressions take precedence. No new gameplay state, packet fields or randomness. Historical rules remain unchanged.

## Qualification
Pure gait and effort functions exercised with deterministic samples while authoring. Added Node regression fixtures for support translation, phase boundaries, reverse seeking, directional travel, injury and effort. Full repository/browser/rig tests and normal-speed human review have not run in this session.

Run `node --test tests/athletic-motion.test.js`, then `npm test`, `npm run test:legacy` and browser suites on the exact candidate. Inspect stop/start, sprint, direction changes, low stamina, leg wear, replay scrubbing and the first strike after running on all body types. Measure foot drift and phase-transition discontinuities from actual rendered rigs. This is procedural locomotion work; authored motion matching, full active ragdolls and photoreal hero asset production remain open.

# Unleashed — environmental object contact and settling

Base `fa1908f541fb4e4c49c4bd4d78fda6f566f05a41`, PR #46 merged. Existing object authority, collision, damage, pickup timing, packet codec and archived graphs are unchanged.

- Cache the actual fitted portable prop bounds once at asset construction. For current rules, dropped and braced objects compute their rotated support plane from those bounds instead of a fixed 21 cm offset. Settling uses a bounded clock-derived tilt, bounce and spin; reduced motion selects the final pose immediately.
- The held prop handle midpoint now uses both hands even at completed pickup. Align the lateral handle axis to the observed wrist span while retaining the strike-specific pitch. No new animation can create a hit.
- Regression fixtures exercise the Three.js YXZ rotation against every box corner, reverse seeking, settling, reduced motion and both wrist orderings.

Authoring checks passed 651 pure settling samples and all eight corners per sample. Full Three.js tests, actual imported prop geometry, rendered pickup/throw sequences and native visual qualification have not run in this session. Run `node --test tests/prop-presentation.test.js tests/object-combat.test.js tests/object-regressions.test.js tests/prop-clearance.test.js`, full test and build gates. This is contact presentation work, not a new object family, combat authority, or completed world expansion.

## Room sample continuity

Repeated packets carrying the same settling timestamp interpolate their authoritative prop positions; a newly recorded collision or surface crossing remains discrete. Settling expiration is sampled at its existing 40-tick boundary. Added a regression fixture; the complete Node suite still needs execution.

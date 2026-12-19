# Kick-first combo choices

After a confirmed opening, the local match HUD can show one short eligible
recipe for Punch and another for Kick. For example, a landed Kick can leave
both **Chop and Cross** (Kick, then Punch) and **Cyclone Combo** (Punch, then
Kick) open. An unaffordable finisher no longer suppresses a different route,
and the display does not promote a chain across different floors or opponents.

The player still decides each input; steering, Run, Guard, and the Levels
contract can override the coach. A recipe is a suggestion, not a guarantee of
contact. No move table, combo timing, damage, or recorded command changed.
Older rules keep their existing coaching.

`node --test tests/combo-routes.test.js` covers blocked display conditions,
stamina fallback, and all three actual confirmed strikes for both kick-first
recipes in both seats. This is a deterministic simulation smoke test, not a
physical-device qualification.

The same batch smooths local Headbutt pose fitting at the start and end of
contact. The render-only backward adjustment ramps in and out and is capped
at 0.32 m (was up to 0.48 m). `node --test tests/headbutt-contact.test.js`
covers the envelope and actual hit/block inputs through the contact solver
with synthetic rigs. Whole-roster renders remain unverified.

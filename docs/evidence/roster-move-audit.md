# Roster move evidence and repair queue

Run `node tools/roster-move-audit.mjs test-results/roster-move-audit <revision>`
from the checkout being reviewed. Open the generated HTML to select any of
the 23 built-in wrestlers and search or filter both the league and dedicated mat registries. The generated
JSON contains raw counts and reproducible seat, seed, venue and tick examples.
The fixture runs two capped CPU bouts with each wrestler as primary subject:
one per seat, with a neighboring roster opponent. It is a breadth sample,
not a reachability or matchmaking fairness test.

Evidence levels are deliberately separate:

1. **Catalog:** Registry identity, role (own signature, style selection, or
   candidate), nominal range/cost and windup/active/recovery. This does not
   prove the move is available to the selected wrestler or mode.
2. **Simulation observed:** An action instance or resolved event was captured
   in an ordinary CPU bout. Observations do not prove a human input mapping.
3. **Targeted input/authority:** A real input command reaches the intended
   action with legal setup, and emits a correct result. For a full check add
   hit, guard, evade, short, interrupted, and first/last legal tick cases when
   those outcomes apply. Validate damage identity and return of control.
4. **Rendered browser:** Use `tests/browser/gameplay-evidence.spec.js` and
   the actual character rigs. Check anticipation, contact, follow-through,
   silhouettes, event/audio sync, recovery, camera and replay. Forced poses
   and audio alone do not qualify.
5. **Device:** Verify remapped keyboard, physical controller and phone
   routes that are supported, with responsive input and readable pacing.
   Compare input-to-visible response and contact-frame times to baseline.

## First repair and regression evidence

- `node --test tests/aerial-hit-wiring.test.js`: each corner aerial lands via
  its actual input against both standing and grounded opponents for all
  built-ins in both seats. Check move identity, hit timing, one contact,
  damage and recovery. This is not pose-quality evidence.

- `node --test tests/aerial-landing-receipt.test.js`: all four existing
  corner aerials drive a real climb and launch, then run the defender clear
  in a deterministic fixture. Across all built-in wrestlers both seats, four corners and both ring venues,
  the receipt must match the actual mat mark, not the aimed point; no
  defender damage, duplicate miss or stuck recovery. No hit/stun timing or
  historical authority was changed. Rendered-browser and physical-device evasion remain
  open.
- `node --test tests/roster-signature-wiring.test.js`: every built-in's
  signature is invoked via contextual Action at the eligible hype/range;
  same move ID lands once and the attacker recovers in both seats.
  This is not a claim about guard and evade windows or visual quality.

Next take one family at a time: complete the browser corner journey (clean
hit, movement-driven evade, contested climb, safe descent), then qualify
each roster signature visually and under defense; continue through ordinary
strikes, chained/return strikes, running/flight, grabs/throws, clinch,
ground and props. A catalog row never closes merely because it has a pose
key. Do not ship a new input, a global timing change, or an archive behavior
change to fill a row.

## Browser visual receipts (Dec. 21)

Run `FRWF_STATIC_PREVIEW=1 npm run test:gameplay-evidence -- --grep 'corner aerial'`
with the original character and venue assets. The four tests use the match
desk and the normal keyboard inputs. A receipt alone fails: there must be
at least three increasing rendered pose ticks for the same move instance,
pelvis travel, and a change in distances between bones. Pure translation
or rotation of a frozen rig cannot satisfy the articulation check.
The screenshot is a recovery checkpoint, not guaranteed impact timing.

Chad's Neon Drop Elbow against Dale in the FRWF Arena passed the Chromium
software-WebGL journey on the 29cc346 game source snapshot: one launch,
one resolved hit, visible airborne motion in the trace, and recovery.
Photo/trace checkpoints are not claims about a physical phone, a controller,
or other fighters. Record each remaining browser outcome independently;
do not promote the roster's simulation coverage to rendered coverage.

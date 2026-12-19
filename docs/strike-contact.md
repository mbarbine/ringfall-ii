# Situational standing strikes

New local singles cards record `strikeContact: "situational-v2"` alongside
`strikeFalls: true`. The previous `situational-v1` is still ring-only;
rules-39 cards without a contact policy keep their original behavior. Online
and training cards do not enable the new policy.

The authored move still owns startup, legal reach, block, sidestep and base
damage. A legal, unblocked standing strike can clip, land cleanly or catch
the receiver moving into it. Distance, angle and motion scale the impact
within bounded limits. Recent contact and wear in the affected region, health,
stamina and remaining poise influence the balance response separately from
damage. A glancing edge cannot manufacture a hit or a full knockdown.

A fresh wrestler ordinarily stays standing. The first-hit exception requires a
clean, high-energy head strike into significant opposing motion, an unstable
approach and enough balance loss. No random draw decides this. Ordinary low
kicks first buckle the support leg; repeated damage can lead to knees or a
full fall. On canvas, ringside concrete or a ringless floor, the forward, side or rear
fall uses the recorded heading when there is clearance; no new contacts are added to grabs, aerials,
held equipment or matched throw sequences.

The fall path checks the whole footprint against the ring apron, floor
bounds, table and equipment. If the directional pose does not fit, the
existing boundary or prop handling remains in charge. A confirmed clear fall
records the predicted landing tick and surface. Its single landing cue uses
the animation contact beat, not mesh collision. Only canvas sends a deck
impulse; landing audio follows the surface without applying damage again.

Fresh local cards also record `impactPolicy: "floor-cues-v1"`. Confirmed
standing-fall, throw, aerial and grounded contacts use the same recorded
surface, world position and force for presentation. Authored eligibility,
timing and damage still belong to their move logic. Props keep their own
response; a block, missed aerial, or escaped throw cannot claim a successful
floor contact. Replays use the recorded cue policy.

Device acceptance remains separate: on iPhone Safari and a desktop with a
controller, play the same sequence in a ring and on a ringless floor. Include
an intercepted kick, a knee buckle, a directional fall, a blocked ground
follow-up and a landed throw. Check visible first strike pose, floor/audio
alignment, replay seeking, and frame stalls. Repeat with reduced motion and
muted audio. Simulation results do not count as this playtest.

Focused checks:

- `node --test tests/fall-surface.test.js` (all five venues, both seats, including ringside)

- `node --test tests/situational-strike.test.js tests/strike-fall-match.test.js tests/strike-fall-pose.test.js`
- `node tools/strike-fall-rig.mjs --situational` (Chad and Dale, both seats, both rendering tiers)

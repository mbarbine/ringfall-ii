# Situational standing strikes

New local singles cards record `strikeContact: "situational-v1"` alongside
`strikeFalls: true`. A rules-39 recording without that contact policy keeps
its previous behavior. Online and training cards do not enable it.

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
full fall. When the body fits on the mat, the established forward, side or rear
fall uses the recorded heading; no new contacts are added to grabs, aerials,
held equipment or matched throw sequences.

Focused checks:

- `node --test tests/situational-strike.test.js tests/strike-fall-match.test.js tests/strike-fall-pose.test.js`
- `node tools/strike-fall-rig.mjs --situational` (Chad and Dale, both seats, both rendering tiers)

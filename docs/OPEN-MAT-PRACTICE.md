# Open Mat Practice candidate

Base: `e72b29c351df97423b98c23050e8e65b4364ccea`. Local opt-in only, via `/?gym=free-mount` or the Gym selector. Guard + Punch while beside a downed partner (Jump / Pin may prioritize a legal cover), then Punch or Smack, Grab to apply/release the stylized hold, and Dodge to dismount. The ordinary training drill and Quick Match continue to use the existing engine. This opt-in route does not write a tape.

Verification: `node --test tests/free-mount.test.js`. Three fixture tests passed against the pinned current-rules engine with DOM-emulated keyboard. Both seats accepted nine timed punches, Smack, hold pressure/release, and dismount. Waiting past the old time limit generated no attacks; guard and defender escape worked. Additional pre/post twin-engine test required exact ordinary rules-39 JSON for 220 ticks. Main and pose syntax parsed; no browser, physical controller, actual roster rig or production test.

The optional Playwright spec covers the real browser entry and is pending a complete asset run. The opt-in practice is not in Quick Match or rooms. The Linux replay spot-check ran the three original named regression tests unchanged. A separately reported Mac checkout/runtime mismatch remains open and is not cleared by these results.

Roster reachability probe: `node tools/ground-roster-probe.mjs` verified all 5,060 combinations from 23 selectable wrestlers, testing every ordered pair of distinct wrestlers, both seats, and five existing isolated ground entries, with real simulation events. This is not proof of every move, matchup geometry, defensive context or physical rig.

## Partner practice

Switch between a passive partner, a partner who guards, one who attempts a timed escape, and **Defend**. In Defend, you control the grounded wrestler while the other seat starts the pounce and alternates head and body attacks. The partner reads only visible match state. Changing sides or partners resets the current drill and clears held inputs. The opening, escape and strike policy do not run in recorded play, online rooms, Quick Match or the original Mat lesson.

On the two shipped Chad/Dale rigs, confirmed Clean Punch, Body Hook, Smack, and Guard now move the receiving pose differently. The head reaction turns farther than the torso reaction; guarded contact dampens the recoil. The real-rig test covers both seat orders and verifies posing does not mutate the serialized match. These are pose landmarks and angles, not a guarantee of mesh clearance or physical-device validation.

## Roster practice

Open **Open Mat Practice** from the match desk or from the Gym chooser. Select a top and bottom wrestler and press **Load pairing**. All built-in roster members are available in this local drill, including match-locked members. Mirror pairs are allowed. Loading a new pair reloads both rigs through the ordinary arena card loader; it preserves your attacker/defender role and playback speed. Reset uses the loaded pair, not pending menu selections. Switching back to an ordinary Gym lesson restores the original lesson card. No unlock flags, room settings or replay records are modified.

Node simulation coverage drives all 2,116 cases (23 × 23 ordered combinations, including mirror pairings, × four practice modes), with a real pounce and the expected hit, block, escape, or dismount. A separate pinned Atlas/Nova GLB test exercised 148 posed states across both seat orders with unchanged authority. Atlas's knee landmark runs 11 mm below the floor reference at the sampled low point; this is a visual follow-up, not proof of mesh clipping. Full rendered browser and physical-device qualification remain open.

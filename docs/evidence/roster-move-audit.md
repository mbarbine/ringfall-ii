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


## First 360° pose pass for every registered entry

```sh
ATLAS_BOUTS=6 node tools/move-atlas.mjs test-results/move-atlas
node tools/check-move-atlas-browser.mjs test-results/move-atlas/FRWF2-Move-Atlas.html test-results/move-atlas/canvas-results.json
```

The updated atlas runs 539 entries on the two fitted Chad and Dale rigs:
401 staged, 83 context-required, 40 environmental landing proxies, and
15 normal-input fixtures (four corner aerials plus eleven mat actions).
Separately, 135 IDs were seen in the six seeded CPU bouts used for these
pose clips. The wider roster report uses a different, 46-bout workload.
The browser canvas check found both figures in all 2,156 front, side, rear
and overhead views (539 × 4). These are joint diagrams, not in-game pixel
tests. A proxy is not proof of the named move's animation or object contact.
Distances are in millimeters; the largest sample gap is not a per-frame
velocity or a clipping verdict.

The previous atlas staged the aerial actions without running their launch
path and omitted the dedicated mat registry. This pass starts those 15
actions through the actual simulation commands, samples around the
expected contact tick and records authoritative outcomes. The controlled
mat setup includes rules-39 Open Rules only where the existing control
requires it. No match rules or timing were changed by this audit.

### Game browser passes: Chad vs Dale, FRWF Arena

| Existing input | Move | Start → impact | Rendered pose samples at gate | Result |
| --- | --- | --- | --- | --- |
| Punch | Neon Drop Elbow | 536 → 565 | 3 | Landed; ready after recovery |
| Kick | Flying Kick | 407 → 440 | 3 | Landed; ready after recovery |
| Grab | Frog Splash | 530 → 566 | 4 | Landed; ready after recovery |
| Jump | Crossbody dive | 528 → 555 | 3 | Landed; ready after recovery |

All four passed across two local Chromium software-WebGL runs on the same
game source and original assets. The first Flying Kick setup timed out
before an attack. A sprint held into the boundary then caused a legal rope
rebound in a harness retry. The test now releases Run before the ropes,
walks the final approach, and does not spend the finite perch timer waiting
for a screenshot before the input. Its targeted Flying Kick rerun passed.
Set `ATLAS_BROWSER_REPORTS` to a comma-separated list of the Playwright JSON
reports to label the relevant move rows. Raw reports, videos and images
remain test artifacts, not repository contents.

The first pose pass is complete for the registry. The 40 environmental
proxies are the largest evidence gap. Next: one real in-game object
interaction with visible grip, impact and recovery, then switch from
proxies to actual object-specific evidence one family at a time. Contested
perch, deliberately evaded browser landings, actual-owner signature rigs,
audio sync, and physical input are still separate gates.

## Portable-prop continuation

The normal Prop pickup and attack controls now have paired simulation tests
for chair and bin sweep, guarded swing and hurl, in both seats. Check one
object acquisition, one exact named hit, damage, recovery and ownership.
The six rows now use real command fixtures in the atlas, not staged poses.
The output includes the searchable atlas and a one-row-per-move
`Ringfall-Move-Status.csv`.

- **Evidence fix:** projectile events can carry the generic `prop_throw`
  field alongside the exact environmental `moveId`. Prefer the exact ID
  when aggregating so the chair/bin hurl does not vanish into the generic row.
- **Mismatch:** Guard + Punch with a chair reports
  `env_chair_overhead`, while the engine chooses the `chair_thrust` visual
  style. The status table exposes the mismatch. The bin guarded route and
  `bin_overhead` agree. No timings, controls, or replay outcomes were
  changed for this report.
- **Catalog gap:** the audited selector only emits sweep / overhead for
  portable swings, and the audited scenery receipt selector emits slam /
  crash. The presence of a thrust, drop or leap ID in the registry is not
  evidence of a distinct callable route. Table and scenery clips are still
  unqualified until actual impact provenance identifies the exact move.
- **Screen scope:** the pose atlas renders joint diagrams only. The six
  portable motions do not have game-browser proof of object grip, collision
  or visual contact yet.

## Guarded overhead presentation follow-up

The earlier chair mismatch was partly in presentation: the arm solver
already derived an overhead from the named move, but the mesh read the
legacy style and used a generic 19.2-tick swing. Current named overheads
now drive both arm IK and the held mesh from the same startup/recovery
envelope. The legacy recorded style, inputs, hit tick, damage, and rules
dispatch are unchanged. This also aligns the bin overhead with its
authored timing without changing the distinct sweep, thrust or throw.
The move table now distinguishes the recorded style and rendered style.

17 focused checks passed, including two original-rig/object geometry
fixtures. The isolated Chromium scene used the actual arena renderer,
original Chad and Dale assets, original folding chair mesh, and normal
engine commands. It captured load at age 14, one authoritative gear hit
at age 23 (match tick 45), and recovery at age 48 without browser errors.
This fixture confirms the visible load-to-downward swing, not player-device
controls, mesh-to-body contact accuracy, or an entire live match.

## Rail grip and opponent reaction

The old dock put a generic model origin at the wrist midpoint. On the
folding-chair asset that was not the grab rail. The rail now follows the
centres of the final palms, with the hand bend oriented across the rail.
Chair overhead now draws the chair behind the wrestler on load and
brings the frame forward on the authored hit beat. There is no match
authority or replay-state change.

The move-status CSV records **opponent reaction evidence** separately
from attacker animation, route evidence, and match-browser evidence.
The fitted-rig test compares the actual recipient's joint shape against
the same character, position, and clock in a no-attack run. For chair
and bin sweep, overhead, and hurl, both seats produced the named hit
and more than 40 mm of non-rigid receiver articulation. The chair dock
stays within 4 mm of the mesh rail centreline in all sampled held
frames, including the throw windup. Hurl detach is checked separately.

This is a controlled clean-hit comparison on the Chad/Dale rigs, not
screen verification for every wrestler. Guard, evade, additional rigs,
and exact equipment-to-skin contact remain separate gates. A move
without a matched reaction test is marked **Not verified**; the
receiver appearing in an atlas diagram is not enough.

Reproduce with `node --test tests/environment-overhead-rig.test.js
tests/environment-overhead-presentation.test.js
tests/environment-move-wiring-88.test.js tests/observed-move.test.js`.

## Corner aerial receiver: standing hit versus movement evade

The landing event was missing its move ID on every hit and on misses
where the action changed to stun before the receipt. Current rules now
preserve the exact launch ID on both outcomes. This adds event metadata,
not a second impact or a change to damage, motion or timing. The
rules-38 landing receipt shape is explicitly checked and left untouched.

Four existing commands (Neon Drop Elbow, Flying Kick, Frog Splash, and
Crossbody Dive) are each verified in both seats, at all four corners in
both ring venues, with fitted Chad and Dale rigs. Each of the 64 paired
cases compares a clean standing hit, a rival moving clear under real
movement input, and a no-dive movement control. The standing receiver's
chest visibly drops on the hit and the joint distances change; the rival
moving clear stays up, undamaged, and close to the untouched runner's
pose. Each actual landing contains exactly one named receipt, at the
same scheduled tick for hit and evade. Evade coordinates are the real
landing point, not the target's position at takeoff. These are controlled
fixtures, not evidence of guarded/grounded reactions or other rigs.

Reproduce with `node --test tests/corner-aerial-receiver-rig.test.js`.

## Twenty standing strikes: clean-hit and two-sided animation audit

This batch covers Double Fist Head Bop, Circuit Jab, Open Palm Slap,
Knife Edge Chop, Body Shot, Right Hook, Left Hook, Skyline Cross,
Voltage Uppercut, Circuit Low Kick, Piston Boot, Circuit Calf
Kick, Low Sweep Kick, Shin Chopper Kick, Left-Line Clothesline, White
Crane Palm, Lotus Crescent, Silk Cutter, Post and Cross, and Scrap Swing.
The exact IDs, seeds, ticks, seats, impact zones and receiver states are
pinned in `tools/standing-strike-audit-cases.json`; the IDs take precedence
over display names.

The evidence starts from real seeded CPU bouts. It requires the exact
action instance and one named hit on a standing opponent, nonzero damage,
and joint articulation for **both** wrestlers. A damage event, root
translation, or a stationary model cannot satisfy the pose gate. Eleven
moves have receipts from both seats and nine from one seat, 31 episodes in
all. The Chromium tool captures one episode per move, with windup, the
recorded hit, and the separate receiver reaction; it is a replay view
rather than human input acceptance. A runtime test distinguishes this
from authored poses or looping a general attack.

**Fixed:** One early render gate treated a newly downed opponent as if
they'd already been on the floor. That dropped the final contact fit from
the Front Kick and Left-Line Clothesline right on their knockdown tick.
Only a confirmed hit for the exact source, target, and move on that tick
now preserves the fit. No earlier/later retargeting, extra damage, or
authority timing changes. The regression removes that exact receipt and
checks the limb no longer anchors.

Reproduce the rig pass with `node --test tests/standing-strike-receiver-audit.test.js`.
Run `npm run dev -- --port 4204`, then run
`node tools/check-standing-strike-browser.mjs test-results/standing-strike-audit`.
Set `FRWF_CHROMIUM` if using a different Chromium executable.
`ATLAS_STANDING_REPORT` optionally points the atlas generator at that
run's receipts to label the browser replay column. Real controller input,
guard/miss variants, other cast, exact mesh intersection and physical
device verification remain separate.

## Next 50 standing strikes: Bending Reed through Reverse Crescent

The separate `tools/standing-strike-audit-next50.json` manifest adds 50
new move IDs without replacing the original 20. It records 61 exact
clean-hit episodes from seeded Chad/Dale bouts. Eleven moves have a hit
in each seat; 39 have a hit in one seat. The matrix uses the actual
simulation paths, requires a matching attacker, receiver, move and hit
tick, and measures the two rigs separately. All 61 new episodes also require
the attacking limb to enter the existing contact solver on the hit
tick. A hit cue, damage delta, or root translation alone does not pass. The complete move list and
evidence scopes are in the exported move-status CSV.

The browser runner selects one exact replay per move, verifies windup,
hit and receiver frames in chronological order, and rejects an unknown
batch or a filter with an unknown move instead of silently passing an
empty run. The earlier first-frame knockdown regression also runs over
this batch. This pass adds no attack, damage, timing or AI changes.

Run the focused rig test as above. For browser evidence, start
`npm run dev -- --port 4204`, then run
`FRWF_STRIKE_BATCH=next50 node tools/check-standing-strike-browser.mjs test-results/standing-next50`.
Use `FRWF_STRIKE_MOVES=reed_palm,heron_hook` for targeted runs.
`ATLAS_STANDING_REPORT` accepts comma-separated receipts for combining
browser batches in the CSV. The guard, miss, player-device and cross-roster
claims remain unverified.

## Follow-through: guard, miss, and links for the same 50

- The guard and miss manifests each cover all 50 move IDs. A defense
  branches from a real CPU bout after the original attacker has committed
  to the exact move and action instance. Only the defender's normal
  controls change before the outcome. The untreated branch still has
  the matched clean hit. Reverse Crescent uses another qualifying seed
  for its miss because the original receiver lacked dodge/jump stamina.
- Guard evidence distinguishes **34 blocks and 16 parries**. Each reduces
  health loss relative to its own clean-hit baseline and has a dated
  guard reaction. Even on a guard break, the tested strike did not
  reproduce the clean knockdown. Every miss has zero defender damage
  and no false impact reaction, including short-range misses whose
  movement recovery has already started when the game logs the miss.
- Every one of the 50 moves appears in a confirmed two-move link.
  There are 43 distinct paired routes, plus 12 named three- or four-move
  sequences covering six input patterns. The rig tests measure the
  attacker and defender for each step, verify receipt and action
  instance continuity, and show that a guarded or evaded One-Two Boot
  finisher does not complete the combo. This is verified linked gameplay,
  not every possible combination or a new replay format.
- Each defense case also uses the arena renderer in Chromium. The
  representative miss image uses the relevant movement frame, which
  can precede the final miss receipt. The table lists both the outcome
  and its event tick. Human-device timing, other cast/venues, and
  alternate guard/escape timings are still distinct gaps.

With Vite running on localhost:4204, run
`node tools/check-standing-strike-defense-browser.mjs test-results/standing-defense`
and `node tools/check-standing-strike-chain-browser.mjs test-results/standing-combos`.
Set `FRWF_CHROMIUM` for a local Chromium executable. To annotate the
per-move CSV, point `ATLAS_DEFENSE_REPORT` to the defense receipts.

## 24 more standing strikes: Heavy through Wedge Punch

The next24 manifests add 24 unique move IDs, 30 clean-hit episodes (six
moves in both seats), 24 guard branches (13 blocks and 11 parries), and
24 zero-damage miss branches (15 evades and nine short misses). Every
move appears in a confirmed two-move link; these comprise 22 distinct
routes across the batch. Guard/miss branches begin after the exact
attacker move commits, and the matched clean-hit controls still land.
Defense evidence distinguishes actual footing/evasion from reduced guard
damage, and neither an input receipt nor root translation alone qualifies
a rig as animated.

Three additional named sequences were checked: Chop and Cross (KKP), Rib
Rattle (PKPP), and Leaping Piston Boot (PKK). Leaping Piston Boot has
matched guarded and evaded finisher tests; neither is allowed to score
the combo. The browser verifier renders the clean-hit phases, defense
outcomes and named combo steps from the corresponding seeded bout frames.
These are reproducible Chad/Dale replay scenarios, not physical controller
coverage or verification of every possible combo. No match authority,
damage, timing or AI behavior changes in this batch.

With Vite on port 4204, use `FRWF_STRIKE_BATCH=next24` for
`tools/check-standing-strike-browser.mjs`, `FRWF_DEFENSE_BATCH=next24`
for `tools/check-standing-strike-defense-browser.mjs`, and
`FRWF_COMBO_BATCH=next24` for `tools/check-standing-strike-chain-browser.mjs`.
The original 20 and next50 batches remain available.

## Batch 4: 20 more standing strikes, Halo High Kick through Crane Gate

This batch adds 20 unique moves, 29 named clean-hit episodes (nine moves
captured in both seats), and 40 defender-only branches from committed
attacks. Guards cover 12 blocks and eight parries. The miss set covers
14 evades and six short misses, all with zero damage for the defender.
All 20 moves appear in confirmed two-move links; every step is measured
for attacker and receiver articulation and verified against the exact
match receipt.

The named combo fixture includes two distinct Shining Wizard Rush
(PPPK) sequences, with different opening moves. Its interruption checks
prove that a guarded or evaded finisher clears the previous confirmed
PPP prefix without scoring the combo. This batch changes audit data and
qualification only; match rules, damage and timings are untouched.

Use `FRWF_STRIKE_BATCH=batch4`, `FRWF_DEFENSE_BATCH=batch4`, and
`FRWF_COMBO_BATCH=batch4` in the respective Chromium runners with Vite
running. Original and earlier batch selectors still work. Clean,
guard/miss and combo receipts can be read independently in the exported
move table and evidence. This does not qualify live player input,
physical controllers, other character fits, or every possible follow-up.

## Batch 5: 16 more standing strikes, Crescent Kick through Frame Side Kick

Batch 5 adds 16 unique moves, 20 clean-hit episodes, 16 guard branches
(eight blocks and eight parries) and 16 zero-damage miss branches (ten
evades and six short misses). Every move appears in a confirmed two-move
link; where a defended attempt already had a prefix, the test verifies
it is cleared without scoring a combo. Four complete named combo runs
include Leaping Piston Boot and Cyclone Combo.

One long CPU replay reproduced a named combo in Node but not when the
browser independently simulated the bout. For exact rendered combo
proof, `FRWF_CHAIN_SOURCE=recorded` sends the already-qualified Node
authority frames to Chromium; the test runner verifies the replay used
those frames and does not relabel the result as independent browser
simulation. Clean, guard and miss browser runs still simulate the bout
and the defender branch in Chromium. No changes to match authority,
attack data, timing or animation code. Long-run agreement across JS
runtimes and physical input devices remains separate qualification work.

The single `tools/standing-strike-batch-index.mjs` registry now feeds the
rig tests, browser case selection and CSV. With Vite running, select
`batch5` using `FRWF_STRIKE_BATCH`, `FRWF_DEFENSE_BATCH`, or
`FRWF_COMBO_BATCH` respectively.


## Batch 6: 12 kicks, from sweeps to head-height arcs

The family compares six leg-targeted kicks, sweeps or reaps, two
body-targeted strikes (Jumping Knee and Step Kick), and four
head-targeted kicks. It adds 16 clean hit episodes, twelve guarded
attempts and twelve misses, with a confirmed two-move link per move.
The six sampled low-strike moves put the defender into stun, not an
automatic knockdown. The body and head samples include both stuns
and knockdowns. That comparison is bout evidence, not a rule that
every low hit only stuns or every high hit knocks down.

A guarded or missed attempt must fork before contact from the exact
same unresolved attack instance as its clean twin. A second use of the
same move ID or an attack that already resolved no longer qualifies.
The tests deliberately substitute an instance and an already-spent
attack to verify rejection. A defended attempt with an existing combo
prefix must clear it, without scoring a combo. Combat, animation data
and historical replay rules are unchanged.

The prior seed-47 Node/Chromium disagreement was traced to an earlier
observable difference: the first differing outcome/event trace puts
Dale's rope-contact cue at tick 1543 in Node and tick 1544 in Chromium.
This identifies an earlier discrepancy, not its numerical cause or a
production fix. Keep independently simulated combos separate from
recorded-frame rendering, and do not treat either as physical-device
or native-GPU sign-off.

The initial Ankle Switch (`ankle_calf_kick`) sample (seed 26, tick 4672) resolved in
Node but did not reach the expected hit in Chromium. It is excluded;
seed 84, tick 191, independently resolved the same kick and both
defender branches in both runtimes. The browser clean-hit runner now
requires exact seed, tick, move, seats, contact zone, receiver mode
and positive damage before writing an accepted receipt.


Four named sequences reproduced independently in Chromium: Chop and
Cross, Leaping Piston Boot, Rib Rattle and Halo Uppercut. The twelve
two-move links are verified by the simulation and both posed rigs;
the four named sequences also have full arena captures. Clean browser
receipts are one sampled seat per move, not every rig or venue. A
receipt establishes the resolved outcome and visible motion, not
whole-mesh contact or live human-controller timing.


## Batch 7: directional kick controls at distance boundaries

Across both seats, 64 fixed local singles cases exercise keyboard capture
and simulated gamepad polling, including release before the next sample.
They check one started move, one terminal outcome, defender health, and
that serialized inputs replay to the same match state.

- At 1.52 in the upper lane, Rio Roundhouse was previewed but Freight
  Front Kick actually started. Both respect the high-kick input.
- At 1.67 upper and 1.81 lower, a positive reach estimate still resolved
  as a short miss with no defender damage. The cue now describes requested
  height plus range or stamina advice, not the move name or a promised hit.
- All 248 focused checks passed, including existing local controls,
  sprint and aerial routes, and adjacent carry/throw tests.

No simulation, recorded command, replay format, or control mapping changed.
No physical device or new rendered roster coverage was qualified.

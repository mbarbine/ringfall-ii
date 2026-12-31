# FRWF2 worldwide combat research atlas

[Search the global atlas](index.html) · [Compare paired motion](motion.html) · [Motion index CSV](motion-index.csv) · [Route audit CSV](route-audit.csv) · [Source ledger](provenance.json)

Open `index.html` or `motion.html` from a checkout with the sibling scripts and sheets in place. GitHub displays the HTML source. Search by move, research ID or terminology and follow a registry link to compare two archived sequences. Step through samples, change the viewing angle or export an SVG for review. The HTML tools work offline except for external reference links.

The historical semantic and motion outputs reproduce from the exact
[quality baseline](quality-baseline.csv), Git blob
`d8af8f236b52f554f93f41c7e527a39d751f98fb`. The
[current route reconciliation](../../evidence/move-route-reconciliation.md)
updates three route-accounting columns for 32 existing IDs in the current
quality register: three ground actions, nine held actions and 20 conditional
surface outcomes. These historical research outputs and all quality signoffs
remain unchanged.

## Local singles on ringside-v1

Start a new local singles match. Saved cards and branches keep their recorded policies. Rooms, lessons and other formats retain the previous inventory. This pass uses the existing 539 IDs. The [current route ledger](ringside-routes.csv) records both seat orders, physical piece, command, initiating move and event tick. In [paired motion](motion.html) select **Ringside** to see the 79 routes, or **Baseline · 61 gaps** to review the original disputed set alongside the direct runs.

| Original gap | IDs | What to try |
|---|---:|---|
| Missing piece or unsupported pickup | 40 | In Yard or Underground, find the folding ladder, road case or cabinet door. The other four pickups are a loose rail section, step unit, stage monitor and pallet section. Fixed structures stay fixed. Use Gear, then Punch, Guard + Punch, Headbutt or Throw. |
| Impact or movement | 18 | Drive a standing kick into a supported surface for intact contact, or use Fly toward it for a leap. A guarded low throw onto the surface is a drop. A powerbomb produces a crash. Strength, direction, distance, surface condition and defense affect which event can occur. |
| Grapple identity | 3 | Use Guard + Slam in a front tie for Voltage Slam. Switch behind with Dodge, then Guard + Slam and tap Action on both beats for Claw Choke. The defender can struggle free. At a downed rival’s boots, use Drag on open floor or outside the ring for Ringside Leg Drag. It changes position without damage. |

The surface outcomes belong to the initiating action. They require a confirmed hit or landing. An upright loose prop can slide away after contact. A blocked launch cannot award a leap. Brawls and ringside ties exclude the rear hold. Unmodified Slam, standing Drag, the apron pull-out and Riverbend pressure remain separate commands.

The [new samples](ringside-data.js) add 158 paired runs for all 76 environmental IDs and three grapples. Both seats start in controlled reachable positions. These include the 61 historical gaps and 18 regression cases. The [baseline data](fitted-data.js) remains available for comparison. Together they cover 113 registry IDs, including all 93 shared archive entries. A recorded route establishes command and event identity. Human review of contact, timing, equipment clearance and gameplay at normal speed remains separate. The pinned historical CSV and quality signoffs are unchanged.

**Movement review.** Steer Fly through six launch choices. The fitted knee follows a single hinge, the boot returns on an arc and the support foot settles first on applicable descents. Neutral opponents have 23 individual movement profiles with separate timing, hand position and weight shifts. The movement eases out for close contact, guard and corner work. Reduced motion removes the cyclic shifts.

Run `node --test tests/ringside-routes.test.js tests/ringside-grip.test.js tests/flight-hinge.test.js` for the route, grip, stance and landing checks. Use `node tools/combat-fitted-review.mjs --check` to reproduce both sets of paired poses against the pinned engine. The Playwright checks in `npm run test:combat-review` exercise the review queues and replay 158 keyboard sequences. Each sequence must match the move ID, event tick and return to ready in the ledger.

### Comparing fitted samples

Choose **Compare engine fit** in the [paired viewer](motion.html#exploder_suplex) to align the historical recording with an independent replay at `884073e25a53d8befb68b9af8e20600486beaa93`. Both views share the same sampled ticks and camera bounds. The slider jumps to the largest absolute change on a single joint axis. The display reports that difference in millimetres. It does not measure body penetration or prove contact.

The old fitted comparison already failed on the baseline. Command, seat, actor and timing data matched, but 108 of 162 fitted rows and 150 of 158 ringside rows differed in joint positions. The largest changes were 909 mm and 733 mm respectively. An independent replay on `e47cfa6312e2b9567978b23bda860d16cf0cac38` reproduced both baseline outputs byte for byte. The cause of the historical differences remains open. The [comparison file](fitted-comparison.js) stores only changed integer coordinates. The [verifier](../../../tools/combat-fit-reference.mjs) requires the full original and replayed file hashes plus the exact comparison file, with no tolerance for further drift.

### Locating new coordinate differences

Run `node tools/combat-fitted-review.mjs --diagnose` on a clean checkout. It restores both fixed engine recordings from the checked-in deltas, verifies their complete hashes and reruns all 320 command probes. Keep stdout as a private two-line JSON record alongside the source revision and runtime version. Each record lists changed samples by action, seat, actor, tick relative to contact, joint, before and after XYZ millimetres and signed displacement. `peakAxis.mm` is the largest absolute component. `largest.squared` is the largest sum of squared components for one joint at one sampled tick in mm².

Drift makes the command exit 1. Missing rows, corrupt patches or changes to command, cast or timing stop collection. No coordinates are written back. Review the full-speed and slow replay from both sides before considering any fit change. The `--write` path requires the exact two original playback digests before writing the historical comparison.

### Checking the return to guard

`--check` reconstructs and hashes both old collections and the entire original comparison first. It still requires all 162 paired runs to reproduce the original engine exactly. The ringside pass also checks the [reviewed guard](../../../tools/combat-guard-reference.mjs). Its first digest binds every coordinate unaffected by recovery on `83f0d6493f96974b17008e87bd5e8857566dd53c`. Its second binds the entire fresh recording on `26dc438e4ff93cbff80a3e82c6c22400ab5ef7a5`, including every elbow. A third pins every before and after entry in the joint report. All 158 commands, actor pairs, seats, contacts, ticks and ready states must still match the old engine. No tolerance applies. The diagnostic remains relative to `884073e25a53d8befb68b9af8e20600486beaa93`, so it reports the reviewed differences and exits 1 even when the current check succeeds.

See the [independent comparisons and limits](../../renaissance/LOCAL-STUDIES-2026-12-31.md#return-to-guard) before changing a pin. The viewer still shows the original two recordings.

## Baseline cards without ringside-v1

[Review all 97 entries](route-audit.csv) or choose a queue in [paired motion](motion.html). The 32 unclear routes and 93 shared-motion entries overlap on 28 IDs. The audit keeps one row per ID and preserves the original quality status. The baseline probes use rules 39 on the [0c571dad baseline](https://github.com/mbarbine/plathorm-FRWF-2/commit/0c571dade487240cf82b579182fe208a219443ee) with the accompanying control changes. The quality CSV and pose archive have separate evidence histories.

| Audit result | IDs | What to inspect |
|---|---:|---|
| Exact action hit | 21 | 18 throws, two kicks and a corner splash reached their own IDs in both player slots. Check the paired performance next. |
| Held thrust | 2 | Pick up the chair or bin and press **H** or tap **Thrust**. Both seats produced the named attack and contact. |
| Observed impact | 10 | Seven break tags and three nonbreaking scenery tags. The throw or kick owns the initiating command. |
| Different move or event | 3 | Slam selected `dockyard_powerslam` in this setup. Drag and the rear hold produced drag and pressure events. None establishes `slam`, `leg_drag` or `clutch` as a resolved ID. |
| Ground strikes | 3 | Directional Throw reached the three original league IDs. Both seats have hit, guard and roll recordings. |
| No selector | 27 | Seven thrust, ten drop and ten leap entries are absent from the tested selectors. Check any additional dispatch path against the precise ID. |
| No held fixture | 21 | A selector exists but the current preset and held-profile combination is unavailable. |
| No impact fixture | 6 | Ladder, case and door have no matching physical piece in the five tested inventories. |
| Impact unobserved | 4 | Chair, bin, pallet and table slam tags were absent from the tested unbroken scenery paths. |

### Original gaps on baseline cards

On the baseline cards, 61 of the 97 IDs lacked a direct recording. All 27 unresolved controls are among those 61 shared entries. The viewer separates 21 comparisons from 40 entries without a usable prop or pickup. Use the environment filters to narrow the queue.

| Reason | IDs | Evidence needed to close the gap |
|---|---:|---|
| No preset piece | 24 | Ladder, case and door each have eight catalog verbs. Establish a supported fixture and test the specific verb. |
| Fixed piece | 16 | Rail, steps, speakers and pallet each lack pickup for sweep, overhead, hurl and thrust. Keep these controls hidden. |
| Break only | 4 | A chair, bin, table or pallet crash cannot confirm the intact slam. Look for a distinct intact event. |
| Surface comparison | 14 | Establish a separate drop or leap selector and its actual contact. |
| Different move or event | 3 | Compare the commands below and resolve the catalog identities before assigning credit. |

The [preset tests](../../../tests/combat-preset-routes.test.js) check pickup offers and simulation ownership in both seats of all five venues. A separate synthetic stagger calls the scenery resolver directly. Rails, speakers and available steps provide intact contact controls. These isolated checks establish eligibility only.

| Requested ID | Reproducible control | Recorded result |
|---|---|---|
| `slam` | Grab then Slam with Chad against Dale in the fixture | `dockyard_powerslam` |
| `leg_drag` | Grab then Drag in a standing tie | `event:drag` steers the pair without a hit. At the apron, **Pull feet** on a downed target instead resolves `pull_out` and moves the target ringside. |
| `clutch` | Grab, Dodge behind, hold Guard and choose **Riverbend clutch** or press Action | `event:pressure` starts the hold. The defender taps Grab to escape. |

The viewer prefixes events without a move ID with `event:`. The guarded rear shortcut replaces Lift while eligible. Releasing Guard restores Lift and invalidates the previous selection. Brawls, ringside and invalid pairs do not offer the hold. Current entry-paid grips retain the option at zero reserve.

### What the 32 disputed controls do

The pinned historical quality CSV retains its original status. The audit adds `controlDisposition` and `comparisonOnly` so that reviewers can select the right command, surface comparison or missing fixture. In these baseline-card recordings, five of the 32 have exact-ID recordings. Another 14 have a comparison and 13 lack a fixture or pickup. Current local-singles route accounting is described in the reconciliation linked above.

| Situation | IDs | What the current build can demonstrate |
|---|---:|---|
| Ground actions | 3 | Use Throw with a settled, downed opponent in reach. See the command table below. |
| Portable thrust | 2 | Press **H** or tap **Thrust** at close range on new local singles or training cards. Guard + Punch still selects overhead. |
| Drop or leap with a matching surface | 14 | Inspect a powerbomb into one of seven surfaces. The break belongs to the throw. No leap or drop command is inferred. |
| Nonportable thrust | 4 | Rail, steps, pallet and speaker have no supported pickup and held profile in these presets. |
| Missing piece | 9 | Ladder, case and door have no fixture for any of the three disputed verbs. |

A guarded chair swing has the presentation style `chair_thrust` and resolves `env_chair_overhead`. The Drop and Set commands release equipment. They do not execute a drop attack. The tests exercise the displayed pickup and release commands with chair and bin in five venues and both slots. They verify 80 attack cases and 40 placement cases. The latter check ownership, placement, unchanged HP and the absence of a gear hit.

### Directional ground strikes

New local singles cards, including Open Rules exhibitions, record the `throw-mat-v1` option. At a settled knockdown use **Throw** (default **Y**, **More** on touch or **RB + View** on a controller). The control shows the selected move when its landing is legal. Direction uses the movement axes. Release Guard and Run. The attacker needs the standard 12 stamina to enter mat combat and pays the listed cost once.

| Direction with Throw | League ID | Cost | Contact / ready in ticks after entry | Other controls preserved |
|---|---|---:|---:|---|
| Neutral | `ground_punch` · Hammerfist | 7 | 19 / 48 | Punch drops an elbow. Guard + Punch mounts. |
| Left or right | `ground` · Heel stomp | 10 | 17 / 37 | Open Rules Slam still selects `standing_stomp`. Kick drops the leg. |
| Up or down | `ground_head_bop` · Double fist | 9 | 24 / 52 | Guard + Kick plunges. Mounted Headbutt and Slam keep their own IDs. |

Guard absorbs the strike. An early Kick rolls clear if the floor allows it. A successful roll leaves the attacker recovering for 32 ticks after the miss. Each strike commits to its landing before the defender moves. Older recordings, rooms and standing throws retain their previous routes.

The [ground matrix](../../evidence/rendered/ground/matrix.json) checks the 14 ground actions against size pairs covering the roster. Run the [contact checks](../../../tools/check-ground-strikes.mjs) in both configurations. Each checks 44 pairings per league strike after the final pose pass, including the farther wrist on the double fist. These distances measure joint landmarks, not mesh penetration.

```sh
node tools/check-ground-strikes.mjs full
node tools/check-ground-strikes.mjs light
```

### Ground controls and defended takes

At a settled knockdown the numbered buttons now check each move's cost and landing space. The checks run again at press time. The buttons keep their positions when a move becomes unavailable. A disabled shortcut cannot send a replacement standing attack. Ordinary Punch and Kick still follow the match rules.

| Shortcut | Command | Stamina |
|---|---|---:|
| Elbow drop | Punch | 13 |
| Leg drop | Kick | 15 |
| Head plunge | Guard + Kick | 18 |
| Mount | Guard + Punch | 14 |

At 12 stamina with the head in reach, Grab can still drag. Hold Guard to see the drag and lift shortcuts. The lift requires a clear path within 1.55 m of the opponent's origin. The guarded primary Grab can bring a rival to their feet when space, stamina and match rules allow.

In [paired motion](motion.html#ground,ground_punch), select the same entry and seat on each card. Set one motion source to **Hold Guard** or **Roll away** and keep the other on the hit. The defense begins at tick 3 for the three short ground strikes and tick 7 for the eight longer entries. Compare the outcome tick and first ready frame. All eleven entries have both defenses from both seats. Each defended take resolves once with zero health loss.

The [fitted test](../../../tools/tests/combat-route-audit.test.mjs) compares receiver joints at the same tick. A completed roll shifts the pelvis about 920 mm. A block moves at least one hand by more than 150 mm relative to the hit in this Chad and Dale fixture. These checks detect copied poses. They do not certify hand contact, cloth clearance or final motion quality. The comparisons leave all 66 disputed IDs open.

### How to read the motion findings

Of the 93 shared entries, 69 are environmental placeholders or landing proxies. The remaining 24 are staged. The [command probes](../../../tools/combat-route-probes.mjs) reproduce 21 of those staged actions and identify the three different-event cases above. They use ordinary command edges after setting up the initial positions or downed state. Earned throws use missed strikes to advance the fighter's move selection, followed by a confirmed two-punch exchange. The resulting sequences are test fixtures, not recommended player combos.

- Nine throws allowed a lift reversal that prevented damage. Nine shorter throws had no late reversal window and still landed. This comparison concerns the lift window only.
- Both kicks were blocked with reduced damage. A timed dodge avoided the corner hit without damage.
- The [component check](../../../tools/combat-route-audit.mjs) compares the paired throw accent or strike shape each tick on a 60 Hz clock. It rounds numerical outputs to six decimal places before hashing. Twenty observed entries share eight component traces. These traces omit fitted bodies, contact correction, clothing and cameras. The fitted runs below include both roles. Different starting states and body sizes can still change the coordinates.

### Table recoil and carry timing

In the [Yard table replay](motion.html#env_table_crash,env_chair_crash), choose **Surface · 97** and then **Landing · 111**. The board gives way 14 ticks before floor contact. The former 12-tick lookup lost that association. [Material selection](../../../src/material-impact.js) now checks the latter half of the receiver’s recorded flight, the pair, the break ID and any intervening lift or throw involving that receiver. Other props still require a same-tick break. The simulation, scoring and event stream are unchanged.

[Carry regressions](../../../tests/table-material.test.js) run the eight releases from each seat. Running powerslam, powerbomb, Death Valley driver, gorilla press slam and jackhammer break the table 13, 14, 17, 19 and 22 ticks before landing in this setup. Side toss, Olympic slam and suplex miss the board. For the powerbomb, hiding just the break ID in a presentation copy changes the measured recoil in both seats. With reduced motion the same four receiver landmarks match throughout the test window.

### Bin sweep contact follow-through

The [December 22 contact pass](../../evidence/bin-contact-2026-12-22.md) refines
the already reachable negative-side bin sweep with one authored native-clock envelope.
Exact finite selected-leg segment-to-prop-triangle checks cover both seats of
two body pairs, with hit and Guard outcomes. The 120 mm centreline limit,
command IDs and authority remain unchanged. Skin/cloth separation and the
high-arm Guard response remain open. The subsequent positive-side sweep and
break branch retain their upstream presentation, verified by native two-use
sequences; their inherited release discontinuity still needs work.

The earlier bin update changed only the two `env_bin_sweep` pose rows; the other
106 rows stayed byte-identical. It preserved all 108 runs, 52 IDs, 2,170 paired
samples and their command/contact/recovery metadata. That pass kept the 66 gaps open.

### Portable thrust controls

New local singles and training cards record `portableStrikes: "thrust-v1"`.
The Headbutt control becomes **Thrust** while a fighter carries a chair or bin
on the opponent’s surface. Unmarked cards preserve the old refusal. Drop, Set,
sweep, overhead and throw keep their controls. A thrust costs the listed stamina
at admission. Only contact consumes a use. The drive commits to the starting
distance and angle. Its reach is capped at 1.5 m with 0.38 m lateral tolerance.

[Command tests](../../../tests/portable-next-command.test.js) exercise both seats,
five venues, hit, block, evade, interruption and a first-frame follow-up.
[Mesh tests](../../../tests/object-strike-contact.test.js) check both grips
through recovery and measure the closest prop triangle to the responding
pelvis-to-chest or forearm segment on the contact tick. The 90 mm limit
applies to the Chad and Dale fixture. At 0.9, 1.3 and 1.5 m, the chair check
also limits the leading edge to 65 mm beyond the chest plane at contact.
This catches frame penetration that a nearest-triangle check can miss.
Skin penetration, other body pairs,
physical touch devices and human motion approval still need separate review.

### Fitted command runs

The [viewer](motion.html) opens on a fitted command run where one exists. Select **Motion source** on either card to change seats or return to the archive. A disputed ID shows a warning and identifies the comparison by its real event ID. **Compare shared archive** restores the historical samples on both sides. The slider synchronizes sample indices by percentage. Use each card’s event buttons for exact ticks.

| Runs | Source |
|---:|---|
| 42 | 21 attacks with a confirmed hit in both seats |
| 24 | 10 surface tags in both seats, including both speakers |
| 16 | Eight chair and bin attacks in both seats |
| 22 | Eight mat entries and three mounted follow-up events in both seats |
| 6 | Three league ground strikes in both seats |
| 44 | Hold Guard and Roll away against all eleven entries in both seats |
| 8 | Dockyard Powerslam, standing Drag, Riverbend clutch and the apron pull-out in both seats |

These 162 runs contain 3,236 paired samples and include 52 registry IDs, three mounted event IDs and two events without move IDs. Of the 93 entries with shared archive coordinates, 32 now have a direct action or surface run. The ringside runs above supply the other 61. The CSV identifies command events by seat and tick. Defense ticks mark the reply input. The [capture tool](../../../tools/combat-fitted-review.mjs) sends isolated match snapshots to the fitted rigs at 60 Hz. The retained samples include event boundaries, the first ready mode at or after contact and at least 12 ticks of response. **Ready** records the mode only. It does not certify acceptance of another command. The diagrams show joints only. Review skin, objects, grip, camera and pace separately.

## Motion review

The [motion index](motion-index.csv) joins 528 league IDs and 11 mat IDs to the [quality register](../../evidence/move-quality.csv) and [roster archive](../../evidence/FRWF2-Roster-Atlas.html). Names and categories agree for all 539 entries. Use the register for current evidence status. The archive provides older samples and can show a proxy action.

| Archived evidence selected | Entries |
|---|---:|
| CPU sample | 314 |
| Staged | 118 |
| Context required | 53 |
| Landing proxy | 40 |
| Input fixture | 14 |

The [generator](../../../tools/combat-motion-review.mjs) prefers a recorded CPU clip when present. Otherwise it preserves the original fixture and labels its source. Check `sampledAction` before using a row for capture planning. It differs from the requested ID for 49 entries. The viewer aligns relative sequence position. Only recorded ticks support timing comparisons.

Across 5,941 paired samples, 462 coordinate sequences are distinct. **93 IDs share 16 sequences**. The comparison hashes the ordered joint coordinates alone, excluding labels and ticks. Each frame stores the initiator then receiver, 15 joints each, XYZ in signed little-endian 16-bit millimetres. Different starting positions and rigs can change the hash. Identical staging can hide different gameplay.

Start with `exploder_suplex` and `northern_lights_suplex`. Both share staged coordinates and a 53-tick bridge family. The command probes reach both with Vex. Inspect both [command runs](motion.html#exploder_suplex,northern_lights_suplex) at contact. The earned combo and direct grip have different approaches. Match their starting geometry before judging the release. For a second comparison, the single Spinebuster research name links to two registry IDs with different CPU samples. Inspect the signature separately.

## Baseline environmental route review

The [route probe](../../../tools/combat-research-routes.mjs) compares selector outputs with the equipment, object profiles and set pieces in the five venue presets.

| Classification | IDs | Evidence and next check |
|---|---:|---|
| Held action | 8 | Chair and bin sweep, overhead, thrust and hurl. The controlled stepper tests exercise pickup, move identity, one contact, target, ownership and recovery in both seats across all presets. |
| Impact tag | 20 | A landing selector can name the ID. Verify the specific collision and venue separately. |
| No portable fixture | 21 | The selector returns the ID but the presets lack a matching portable piece and profile together. Inspect equipment support before assuming a player route. |
| No matching selector | 27 | Seven thrust, ten drop and ten leap entries are absent from the tested swing, throw and impact outputs. Check other dispatch paths before classifying them. |

Those 27, the two newly recorded thrusts and three league entries (`ground_head_bop`, `ground`, `ground_punch`) account for all 32 rows marked **Route unclear**. Keep the three separate from the 11 mat IDs. No quality status changes follow automatically from these probes.

## Current semantic reconciliation

[Human-readable CSV review queue](semantic-review.csv) · [Detailed JSON ledger](semantic-review.json) · [Curated family reference rules](semantic-review-rules.json).

Comparison revision: `e851ddd61febfa30aa1b16b210bf2c268e6c064f`; quality-register Git blob: `d8af8f236b52f554f93f41c7e527a39d751f98fb`. The 539 IDs/names/categories are unchanged from the atlas baseline, although evidence status has evolved.

| Review status | Count | Meaning |
|---|---:|---|
| Exact name/ID reference | 9 | Existing name match; route and authored motion still require inspection |
| Related-family review | 318 | Curated existing registry anchors; no claim of semantic equivalence |
| Unresolved semantic gap | 341 | No curated link yet; inspect runtime paths and practitioner terminology |

The follow-up filter covers all 382 previously unlinked IDs. Its [119 review groups](semantic-review-rules.json) point to 71 named functions or constants across 37 source files. The checker verifies that the declarations exist. A code reference by itself establishes no playability.

| Follow-up | Candidates | Interpretation |
|---|---:|---|
| Family comparison | 41 | New links for specific comparisons. No equivalence asserted. |
| Motion and support | 131 | Check limb support, orientation or release using a paired reference. |
| Control and recovery states | 125 | Inspect role ownership, transitions and the next legal input. |
| Arena and traversal | 46 | Confirm the fixture, support, destination and refusal conditions. |
| Multiple participants | 13 | Check handoffs, interruption and independent ownership. |
| Terminology | 26 | Establish the intended action or term before selecting a comparator. |

The last five rows account for the 341 remaining semantic gaps. Filter the [searchable atlas](index.html) by follow-up, or search for a source symbol such as `gripPoint`. The CSV includes the inspection file, symbol and next review task.

All 668 remain research-only; zero newly confirmed missing mechanics or implemented moves. Every row has category-specific source/test inspection paths and existing evidence details where available. Regenerate the ledger independently of artwork with `node tools/combat-research-reconcile.mjs --write <actual-quality-register-commit-sha>`. Check with --check and the exact recorded revision. The catalogue itself stays pinned until an intentional new research edition.

**Research-only design library.** Pinned comparison: current 539-entry move-quality register at the baseline in [spec.json](spec.json). The new index contains proposed names, virtual game route labels, style associations and conceptual silhouettes. None of these research IDs has been registered in live combat by this work. No new runtime features or rule epochs; 0.5.1 feature freeze remains binding.

[Open the searchable offline viewer](index.html) · [Move index CSV](index.csv) · [Move index JSON](index.json) · [Source model](spec.json) · [Integrity manifest](manifest.json) · [Style packs](style-packs.json) · [Extension contracts](../../COMBAT-EXTENSIBILITY.md).

![First research candidate: 40 scenario panels](preview.svg)

The preview shows the full body-pair and arena matrix for one research candidate. Original schematic vector drawings, not authored motion capture, verified contact, or instructions for real-life fighting. Teal actor / rust receiver. Each panel has its own stable research-case identity, scene, body-pair, planned outcome and contextual reference.

## Inventory

| Dimension | Count |
|---|---:|
| Existing quality register comparison IDs | 539 |
| Research candidates | 668 |
| No exact normalized name/ID match | 659 |
| Exact normalized name/ID overlap | 9 |
| Style profiles (including fictional game design) | 53 |
| Combat categories | 19 |
| Existing arena representations | 5 |
| Proposed custom layout representations | 3 |
| Ordered body-pair profiles | 5 |
| Contextual fixture labels referenced | 26 |
| Scenario panels per candidate | 40 |
| Total distinct scenario-panel IDs | 26,720 |
| Vector SVG sheets | 67 |

Every candidate × every arena × every ordered body pair is represented. Five planned outcomes (eligible, guarded, miss, interrupted, refused) and five situations (neutral, moving, boundary, recovery, contested) use a balanced schedule, **not** the full Cartesian product of every dimension. Every move receives 8 of each planned outcome. Negative capability and invalid-context probes can change the schematic result to refused. Actual runtime validity must be checked independently; no claims that every proposed action is suitable in every current venue.

Existing arena representations: FRWF Arena, Turkey Dome, Backyard Fight Pit, Backstage Fight Club and FRWF Underground. Proposed custom layouts: compact, open and vertical. Body studies: balanced, compact vs tall (both ordered directions), heavyweight vs mobile (both ordered directions). Body heights, independent limb proportions, shoulder width and mass indicators are illustrative; they do not describe real people or approved runtime character limits.

## Read the evidence correctly

- 668 research candidates are a broad working index, not an exhaustive or globally authoritative list of every fighting technique.
- 659 no-exact-name candidates are **not** 659 confirmed missing mechanics. Named synonyms, transliterations, game-specific aliases and existing animation profiles require semantic reconciliation against the actual authority, input resolver and rig.
- Nine exact name/ID matches are retained as cross-reference candidates; they are not counted as new moves.
- The 26,720 panels are category-level schematic scenarios with body/scene/pose variations. They are not 26,720 unique authored techniques or animation clips. The renderer uses reusable pose families, not authentic technique-specific choreography. Individual moves must later be mapped to actual validated FRWF capture, authored clips, or qualified procedural motion.
- Styles include real martial arts traditions and fictional game design. Region and style labels are research directions; practitioner terminology, rules, context, cultural provenance and licensing must be reviewed. Do not assume sport rules transfer across disciplines.

## Worldwide reference sources

The [source ledger](provenance.json) distinguishes sport, cultural context, community and adjacent sources for 52 style profiles. FRWF game design is an original fictional profile. There are 178 candidate-level annotations including all nine exact overlaps. Each identifies what a source supports, from a named term to a family, usage or equipment reference. The remaining 490 candidates lack a term-level annotation. Practitioner review, choreography and media rights are separate checks.

This pass adds 42 scoped term references, bringing the reviewed subset to 136 annotated candidates out of 382. Sources include [USA Wrestling](https://www.usawmembership.com/usa_wrestling_core_curriculum/4), [Aikikai](https://aikikai.or.jp/eng/hombudojo/grading/), [IBJJF competition reports](https://ibjjf.com/news/ibjjf-flograppling-grand-prix-recap-janaina-and-isaque-c) and [professional wrestling usage](https://www.wwe.com/classics/top-25-submission-holds). A source can document usage in a different ruleset or a single phase. Check the individual locator.

The judo index maps 88 of 100 reference terms, including eight abbreviated labels for review. The 12 Shime-waza entries are unlinked. Four grip studies and a carry phase sit outside that count. Sumo maps 13 of 82 winning techniques. Hapkido, shoot wrestling, Kun Khmer, Vovinam and Malla-yuddha have discovery references in the backlog and do not increase the profile count.

The source specification contains reference links and scope. Use original terminology and practitioner review rather than copying explanatory text or media. References: [Kodokan](https://www.kodokan.org/en/techniques/names-of-judo-techniques/), [IJF](https://judo.ijf.org/), [UWW](https://uww.org/disciplines), [IFMA](https://muaythai.sport/about-muaythai/muaythai-rules/), [WKF](https://www.wkf.net/documents), [FIAS](https://www.sambo.sport/en/fias/about/), [IWUF Sanda](https://iwuf.org/en/sport-wushu/competitive-wushu/sanda/), [IBJJF](https://ibjjf.com/), [UNESCO Capoeira](https://ich.unesco.org/en/RL/capoeira-circle-00892), [Taekkyeon](https://ich.unesco.org/en/RL/taekkyon-a-traditional-korean-martial-art-00452), [Ssireum](https://ich.unesco.org/en/RL/traditional-korean-wrestling-ssirum-ssireum-01533), [Chidaoba](https://ich.unesco.org/en/RL/chidaoba-wrestling-in-georgia-01371), [Pencak Silat](https://ich.unesco.org/en/RL/traditions-of-pencak-silat-01391), [Silat](https://ich.unesco.org/en/RL/silat-01504), [Dambe](https://www.unescoicm.org/en/global_arts/view/130), [Glima](https://www.unescoicm.org/en/global_arts/view/24), and [UNESCO ICM global martial arts encyclopedia announcement](https://www.unescoicm.org/en/newsletter/view/261-ICM-launches-the-online-Martial-Arts-Encyclopedia). The latter documents a much larger research universe; respect its licensing and use only as a discovery reference. Sources do not individually verify every candidate label or silhouette. No third-party images copied.

## Reproduce from repository root

```sh
node tools/combat-research-reconcile.mjs --check e851ddd61febfa30aa1b16b210bf2c268e6c064f
node tools/combat-research-atlas.mjs --check
node --test \
  tools/tests/combat-research-atlas.test.mjs tools/tests/combat-motion-review.test.mjs \
  tools/tests/combat-route-audit.test.mjs tests/combat-preset-routes.test.js tests/environment-moves.test.js \
  tests/environment-move-wiring-88.test.js tests/environment-overhead-presentation.test.js \
  tests/object-context-boundaries.test.js tests/object-context-calls.test.js \
  tests/ground-control-preview.test.js tests/primary-touch.test.js \
  tests/context-call-revalidation.test.js tests/grip-sequence.test.js \
  tests/throw-reachability.test.js tests/ground-catalog-paired.test.js \
  tests/table-material.test.js tests/continuity-review.test.js \
  tests/kinetic-recovery.test.js tests/kinetic-presentation.test.js \
  tests/kinetic-timing.test.js tests/rope-samples.test.js
node tools/combat-fitted-review.mjs --check
node tools/check-combat-motion.mjs
node tools/check-combat-shortcuts.mjs
mkdir -p test-results
node tools/combat-research-atlas.mjs --cases > test-results/research-cases.jsonl
```

When the register changes, verify its commit and regenerate the semantic ledger first. Then run `node tools/combat-research-atlas.mjs` to rebuild the motion data, search gallery and sheets. Review the diff and rerun both checks with the recorded revision. The atlas check also detects stale motion and source associations.

The focused `npm run test:combat-review` gate checks the generated evidence before both browser runs. The probes recorded 160 route observations and 44 additional defenses across both seats. Playwright with Chromium 158 checked the paired viewer at 1366 and 390 px. The shortcut harness exercised 50 scenarios through the input queue. Ground strikes use a simulated two-thumb stick and tray in the first seat, keyboard in the second and a virtual controller in both. Keep the stick inside the sprint threshold when steering on touch. Check full match entry separately. Physical devices, GPU performance and human motion approval remain open.

The schematic generator uses Node built-ins. The fitted check needs the repository dependencies and character assets. Use `node tools/combat-fitted-review.mjs --write` to regenerate the comparison file from a verified replay. It refuses changed source or playback bytes and leaves the historical files alone. Review any new rig output independently before introducing another reference. The browser checks use Playwright Chromium, optionally selected via `CHROMIUM_PATH`.

The 67 SVG sheets each group up to ten candidates and embed named SVG views; use the offline HTML viewer for an individual candidate and case. The viewer regenerates the selected schematic locally using the same renderer/spec, and also links the committed vector sheet. All SVG sheet bytes are recorded with SHA-256 and Git blob identity. The complete checkout is needed for the actual files. The generator supports appended moves and additional body/arena pairs within an explicit page budget; validate source before regenerating. Stale sheets are not automatically deleted.

## Future promotion path

Select candidate → resolve alias / missing mechanics → confirm actual fighting style terminology and performer rights → design legal action/phase/defense contract → capture or author distinct motion → pair/body/arena fit → actual input/authority/rig/browser/device/replay and human review → owner approval. The library is a research backlog, not automatic code generation into gameplay. [Repertoire strategy](../../COMBAT-REPERTOIRE-STRATEGY.md) · [Capture production](../../FRWF-CAPTURE-PRODUCTION.md) · [Quality bar](../../CINEMATIC-QUALITY-BAR.md) · [Current gaps](../../CURRENT-STATE.md).

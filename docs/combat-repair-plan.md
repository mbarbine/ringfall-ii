# FRWF-2 — Combat, Physics and World Upgrade
## Repository audit, screenshot repair plan and execution program

**December 13, 2026 · Contact Repair 0.5.1**

### Integrated release

The [source review](branch-review.md) covers main through `75a5a692`, the rules 39 changes from `d9b9a70` and the simultaneous room edits. See the [validation record](evidence/0.5.1-validation.md) for tested behavior and remaining work. The original repair scope and acceptance criteria follow.

### Historical status at the Block Party checkpoint

| Area | Latest observed state |
| --- | --- |
| Pinned main source | [`05cb6b72ca224acf25be5a36b9a68ca2b68337c7`](https://github.com/mbarbine/plathorm-FRWF-2/commit/05cb6b72ca224acf25be5a36b9a68ca2b68337c7), Block Party **0.5.0 / rules 38**, tree `40a31a0c8ddb42713fab284d74dcc25e452590b2`; committed December 13 at 8:23:53 PM EST. This fixed source is not a claim that the independent main session has stopped advancing. |
| Combined implementation | **0.5.1 / rules 39**, local branch `upgrade/coherent-combat`; final source freeze, full qualification and publication remain pending in the [current evidence record](evidence/0.5.1-validation.md). |
| Concurrent work retained | Earlier releases plus Breakneck, Ultra, Block Party, Surge, saved matchups, Film room, royal designs and the latest air-contact adjustment. The latest staged text tree has 342 verified files; the fixed 316→05 delta has 64 cumulative paths. |
| Repository inventory | Fresh inventory during integration: main remains `05cb6b72`, 27 branches and no open PRs. This is not a blanket proof that all branch tips are ancestors of main. The [branch review](branch-review.md) distinguishes the live inventory from latest05's own earlier ancestry claims. No branch was deleted. |
| Deployment boundary | Latest verified upstream [Cloudflare check 151327877170](https://github.com/mbarbine/plathorm-FRWF-2/runs/151327877170) succeeded for `05cb6b72` at 8:25:29 PM EST; build `5aab160f-61d3-4cca-86d9-c9cf8c50af8d`, Worker `5f0c461a-685f-413d-8023-03ee1b38e2ab`. No live API read is claimed by that receipt. Candidate 0.5.1 has no recorded deployment receipt. |
| Historical contracts | Exact public 30–38 authority, codecs, Arena and contextual guidance are preserved. Canonical38 is latest05; it cannot establish equivalence to every earlier same-epoch source. New sessions select 39; ambiguous old invitations require recreation. |

The 54-finding register, eleven screenshot contracts and ten-phase program below remain the full scope. The current evidence distinguishes implemented repairs, remaining production work, current checks and earlier results. Counts from different snapshots are never added into a release total.

### Earlier integration receipts

**Initial execution baseline:** Ringfall II 0.26.0, simulation rules 25, main commit 4dad2bb42690943c1e8320267ed1ed0a1fb58870. The repository advanced through 0.25.0 and PR #8 during the initial audit, then PR #9 during execution. The complete 44-file 0.26.0 delta was fetched, checked against Git blob hashes and merged into every implementation worktree. A subsequent main commit, 441f0ef4ff83c1a49804e2e544f3bd296bef642f, updates only the pnpm PostCSS lock entry; its exact verified bytes are also preserved. Repository: mbarbine/plathorm-FRWF-2. Production destination: https://frwf2.ja1.io.

**Earlier baseline receipt, checked at 1:40 PM EST:** PR #9 merged at 1:29:30 PM EST. Cloudflare's check reports successful build b5745b2d-e6ed-4cc3-bfb5-a658db977bd5 and Worker version 154ffed5-6d48-477a-9e3b-de9c933f7ad6. This is a deployment receipt, not a new browser playtest. Historical findings below are explicitly updated where 0.26 already fixed them.

**Concurrent work integrated before Crossfire:** [PR #10 — Second Wind](https://github.com/mbarbine/plathorm-FRWF-2/pull/10) merged at 2:18:33 PM EST as `f4f04a333f816de916649e7753fb9e8eb3c007fb`. All 77 changed files were retrieved and verified against their Git blob hashes. Its rules 26, paced escapes, 32-tick grip contest, defensive steps, ground pickups/saves, 96 motion profiles, result timeline and preview bindings are retained. A further refresh found [PR #11 — Aftershock](https://github.com/mbarbine/plathorm-FRWF-2/pull/11), head `41994d0184436bf4f46adbb7fc582143cf979231`: all 23 changed files were fetched and hash-verified. Its rules 27, eight strike profiles, neutral range assistance, weighted inside choices, three-contact level-change payoff and late Brawl pressure are also retained. Incoming tests and evidence remain in the repository.

**Controlling priority:** the user's report is that game quality is degrading. Restore coherent movement, contact, body deformation and control before expanding the feature surface. The latest instruction authorizes implementation; the earlier review-only boundary is superseded. Preserve existing work, retain historical rule behavior, test actual inputs and rendered rigs, and report measured results. Do not publish the user's gameplay screenshots. No voiceover is included.

**Earlier source refresh:** PR #11 merged as `cb4ee59ab0f7ca9085198d5eabfd05776489f644`. Its tree `6cd3bb37de904044a26775d0e3ceb786c9ce2446` is identical to the fetched Aftershock head. There were no open PRs at that refresh. Cloudflare reports a successful production build and Worker version for 0.28; that is an upstream deployment receipt.

**Crossfire source refresh:** [PR #12 — Crossfire](https://github.com/mbarbine/plathorm-FRWF-2/pull/12) merged as `163d40fd231f529bae7048153aae6385f1d0ee43`, tree `f9690eb1b76311e60fb502143ce8e72627d2c768`. All 38 changed files were fetched and hash-verified. Published **0.29.0 / rules 28** adds committed neutral footwork, Riposte, 16 standing profiles, four throws, mounted body hooks and bridge defense.

**Earlier Follow Through source refresh:** [PR #13 — Follow Through](https://github.com/mbarbine/plathorm-FRWF-2/pull/13) merged as `9a759a243e1d7856172c68eeb342637c0f03ab57` at 3:28:44 PM EST. The reviewed head `3fe21666388d04bf28a9b009de7dc809aecca1c4` and merge share tree `b2b8795f98dca6775e7cf97b3631cc46398a0c3f`; all 27 changed files were fetched and hash-verified. Its **0.30.0 / rules 29** adds deliberate signature pursuit, retreat practice, timed neutral replies, paired lift playback and plant feedback. At that stage Contact Repair used **0.31.0 / rules 30**, preserving released rules through 29; that synthetic repair stage is now historical. The earlier combined candidate was unpublished; its results remain historical after the later PR15 merge. The earlier 385-test run, 252-bout card, Worker result and partial browser run remain explicitly pre-Crossfire evidence. The later 45 focused checks, 30 mat checks, 56 authority fixtures and 386,400 pose samples remain pre-Follow-Through evidence in the [preserved pre-PR15 record](evidence/0.31.0-pre-pr15-cc934bf-validation.md); neither stage qualifies the new combined source.

**Historical PR15 refresh:** [PR15](https://github.com/mbarbine/plathorm-FRWF-2/pull/15) merged at 4:40:11 PM EST as `d1a428f7b584645a2741faa5253c44ddc3086dda`, publishing a separate **0.31.0 / rules 30** source contract. All 47 changed files were fetched and hash-verified; runtime `a35ce1e` and documentation-only `708faa4` are retained in the [reconciliation](pr15-reconciliation.md). The then-combined repair reserved 0.32/rules31; PR16 subsequently published a distinct rules31 contract. That abandoned candidate is retained in [dated evidence](evidence/0.32.0-pre-pr16-421255f-validation.md). The final migration preserves explicit historical epochs and rejects ambiguous unstarted cards rather than guessing their version. Incoming and pre-PR15 test reports remain separate, and a new source PR must start from latest main.

**Additional steering incorporated:** five rapid Punch presses must translate into readable combat; realistic anticipation, reflex, contact, fall and recovery matter at every beat; crowd behavior must feel alive; real-time Bayesian inference should interpret uncertain player intent; repeated retreat-and-charge tactics need credible counterplay; object use must become a satisfying combat system. Open world is explicitly **Phase 10**, after the fighting game passes its quality gates.

## 1. Decision and quality standard

Execute one production program with ordered work packages, explicit acceptance gates and independently reversible changes. Complete each candidate through integration, evidence, documentation and deployment verification. The full program below retains later asset-production, physical-device and open-world work as explicit obligations; implementing a contact repair does not establish that those larger milestones are finished.

The intended game is a close, physical, violent and expressive wrestling brawler. Six understandable controls should produce immediate, deliberate actions. Fighters should plant, turn, strike, resist, lift, collide, release, fall and recover with believable weight. Chaos should emerge from interacting fighters, props, momentum, damage and tactical choices. Bloody impacts, destruction and dramatic moves should strengthen the readable combat.

The GTA6 comparison is an ambition for production discipline: coherent simulation, animation craftsmanship, strong art direction, responsive controls, convincing reactions, measurable performance and a living world. It is not a claim about Rockstar's internal technology or a promise that a browser project can match its production scale. Close combat quality must be demonstrated at normal play speed.

### Required outcomes

1. Every accepted press has one accountable outcome, with truthful feedback and the same meaning across keyboard, mouse, touch and controller.
2. Every move has a coherent entry, contact, defense, miss, interruption, release and recovery. Names and particle effects do not substitute for distinct movement.
3. Simultaneous exchanges are fair across player seats. Neither array order nor network snapshot order decides equal-time contests.
4. Supported hands, feet, shoulders, hips and carried bodies maintain plausible contact. A pin must read as a pin; a lift must visibly carry its receiver.
5. Released bodies react with articulated dynamics within a stable, versioned gameplay contract. Low-tier rendering preserves the same match outcomes.
6. Existing 23-fighter and five-venue content reaches consistent quality before roster or arena expansion.
7. Spectator play remains continuous and varied within operating budgets. Improvement work produces reproducible evidence and safe proposals.
8. Full-program qualification requires exact-source evidence, physical-device play, visual regression review, service health and a tested recovery path. A bounded repair release has its own exact-source regression gates and must explicitly retain the unmeasured hardware, WAN, endurance and human-quality obligations. It cannot claim full-program qualification.

**No voiceover work is included.** Audio work covers impact, movement, environment, crowd and mix quality. Gameplay screenshots remain excluded from publication; use local review and reproducible replay links for visual evidence.

### Screenshot-by-screenshot repair contract

All eleven supplied files were inspected individually. These are static observations; a still image cannot prove frame timing, penetration depth, dropped inputs or the exact responsible commit. The fixes must be evaluated over the complete motion, at normal speed and through interruptions.

The [PR15 reconciliation](pr15-reconciliation.md#individual-screenshot-plan-references) links each screenshot below to the selected implementation, its measured scope and remaining review. Its [all-file record](pr15-reconciliation.md#all-file-disposition) accounts for every incoming change. The [historical attribution wrapper](evidence/0.31.0-pr15-attribution.md) preserves the incoming and pre-integration repair reports separately; neither stage qualifies the combined source now being revalidated.

| Screenshot time, December 13 | Observed defect | Correction and verification |
| --- | --- | --- |
| <a id="shot-131807"></a>1:18:07 PM | Very broad crouched guard, nearly mirrored hands beside faces, repetitive crowd silhouettes. | Narrow the balanced guard; close fists and preserve a readable face; separate idle readiness from lunging. Check both lead stances, all body sizes and crowd quiet/buildup states. |
| <a id="shot-131810"></a>1:18:10 PM | Airborne receiver projects beyond the lifter's base; hands cluster near the lower legs with weak torso/hip support. | Fit the carrier's base under the combined load before solving grips; use distinct torso/hip and leg anchors. Inspect gather, peak and release from four sides. |
| <a id="shot-131816"></a>1:18:16 PM | Receiver reads as a horizontal rigid plank with little limb counterbalance; the head is partly cropped. | Add an impact-driven articulated release, gravity, joint limits and contact settling; frame the complete body. Determine separately whether the crop is the source screenshot or the gameplay camera. |
| <a id="shot-131821"></a>1:18:21 PM | Lift entry crowds the carrier's head into the receiver's chest; hands and forearms merge at the torso. | Solve head/trunk clearance before hand fitting; establish an actual grasp rather than correcting the wrist into the chest. Measure residuals and inspect the mesh surfaces. |
| <a id="shot-131833"></a>1:18:33 PM | Wide guard/lunge, long flat hair sheet and wrists/fingers resembling raised claws. | Revise guard spacing and hand closure; taper/split the hair silhouette and constrain secondary motion. Preserve the wrestler's established identity. |
| <a id="shot-131835"></a>1:18:35 PM | Another horizontal lift appears supported mainly at the knees/legs; load does not read through the lifter's hips and feet. | Share one support/contact contract across throw families rather than patching this move name alone. Test the heavy/light and short/tall pairings in both roles. |
| <a id="shot-131839"></a>1:18:39 PM | Close guards overlap at the wrists; inner knees/boots crowd each other; face and hair look rigid. | Enforce local stance and torso volumes without pushing opponents out of combat range; add restrained gaze/guard adjustments and preserve support. Inspect close mirrored stances. |
| <a id="shot-131841"></a>1:18:41 PM | Seated lift places receiver thighs around the carrier's crown; central body mass obscures the carrier's head and torso. | Correct receiver seat height, leg abduction and carrier spinal loading; fit both hands to defined support anchors. Inspect a complete hold, steer and release, including the short escape cue. |
| <a id="shot-131849"></a>1:18:49 PM | Cover chest contact is visible, but hook leg, supporting arm, defender head and hair merge; posting knee/hand is unclear. | Separate the leg hook from the supporting arm; establish floor posts and shoulder pressure; preserve head clearance through bridge/kick-out pulses. Test rotated covers on actual meshes and ring deck deformation. |
| <a id="shot-131902"></a>1:19:02 PM | Exaggerated forward lunge and wide leg spread; near faces and hair expose material/geometry limits. | Separate locomotion stride from neutral combat stance; keep foot loading under the hips. Improve close shading and silhouette without a broad renderer migration. |
| <a id="shot-131915"></a>1:19:15 PM | Clinch pitches one wrestler deeply forward; forearms cross the opponent's midsection and hands appear embedded. | Keep a supported torso angle, explicit grip sites and bounded elbow/wrist solutions. Verify approach, resistance, inside hand/knee, explicit Headbutt exit, pivot, throw and escape instead of one held frame. |

Earlier supplied images add three required regressions: a boot passing through a bin, a guard pose persisting through a reported hit, and a pin viewed from above with intersecting limbs. Object ownership/clearance, action-instance interpolation and cover support are explicit parts of this same pass. The five-Punch complaint is tested separately as an input-to-motion sequence; no screenshot alone can establish it.

### Six additional visual references — IMG_3527 through IMG_3532

The six later attachments are photographs of a game display during a close two-person scene. Each was reviewed as a visual reference. Reflections, display angle, exposure and unknown source settings prevent absolute colour, resolution, performance or collision measurements. The sequence changes arm and torso positions, but individual stills cannot establish the exact animation, physics or facial system. These six quality references extend the acceptance criteria; they do not replace or renumber the eleven defect contracts or the 54-finding register below.

The transferable goal is clear human contact and a detailed, inhabited venue during a responsive wrestling fight. It requires coordinated animation, contact, assets and rendering rather than lighting adjustments alone.

| Reference | What is visible | Required application to the wrestling game | Acceptance evidence |
| --- | --- | --- | --- |
| IMG_3527 | Different upper-body poses around a close pair, a readable bent elbow and raised hand, distinct plaid/blue/denim surfaces, worn boards and stage equipment under local coloured light. | Preserve a useful silhouette during approach and arm contact; align hand orientation and elbow bend with the intended grip. Keep garment, skin and venue surfaces distinct before adding blood or bloom. | Review a guard→clinch→inside strike from the match camera and reverse side; no planted contact may be replaced by a floating wrist or an embedded forearm. Check the same sequence with muted audio. |
| IMG_3528 | The nearer face turns toward the partner while the shoulders and raised arm differ; background figures have different postures and clothing. | Add restrained target gaze, brow/jaw response and asymmetric shoulder readiness. Use varied crowd attention and delayed individual reactions rather than one shared arm wave. | Inspect face/gaze through wind-up, block, hit and recovery; compare quiet, anticipation and landing crowd states without synchronized puppet motion. Full facial expressiveness remains asset/animation work until reviewed. |
| IMG_3529 | The pair becomes closer, with a hand reading near the shoulder, a relaxed arm line and folds around torso/waist; equipment and cables remain legible in the coloured scene. | Give each grip an actual support surface, a palm orientation and reachable elbow, with cloth deformation that follows the load. Venue detail must remain outside playable landings unless it has a defined collision response. | Run short/tall and heavy/light pairs through acquisition, lift, steer, release and interruption; inspect both hands, torso separation, supporting feet and nearby props throughout. |
| IMG_3530 | A close face and shoulder remain readable under opposing coloured illumination; the clothing pattern bends with posture and the floor shows uneven wear. | Use a controlled neutral key with localized cyan/magenta accent lights and material-specific roughness. Preserve eyes, contact silhouettes and blood-off readability; avoid a uniform colour wash. | Compare the same contact with default, blood-off, reduced-motion and performance settings. Check overexposed skin, crushed dark hair, obscured fingers and poster/crowd distraction at normal speed. |
| IMG_3531 | Close hand/body alignment sits within a larger stage: worn floor, draped cables, stands, instrument surfaces and individually posed bystanders. | Layer secondary detail by function: skin/sweat, cloth weave/seams, hair locks, scuffed leather/metal and worn canvas/wood. Keep animated background activity and loose props bounded, seeded and independent of gameplay decisions. | Review texture scale and specular response at match and replay distances. Confirm moving objects cannot hide active attacks, intersect the landing corridor or add frame spikes without a documented quality fallback. |
| IMG_3532 | The partner-facing pose and hand on the near shoulder are clear, and cyan and magenta light occupy different parts of the scene while audience activity remains varied. | Blend contact into release without a wrist snap, root slide or face freeze. Let crowd and venue reactions continue independently while keeping the wrestlers and referee readable. | Play and cold-seek the same exchange from both sides, then interrupt it. Verify the pose, contact sound, crowd response and object reaction all correspond to the dated event without disclosing future damage. |

These are production targets for phases 3, 4 and 7. Head topology, eye/face rig, corrective shapes, hair/costume construction and authored motion still need reviewed assets where the existing models cannot meet them. Full cloth simulation, per-strand collision, an unrestricted active ragdoll and AAA parity are not declared delivered. The current procedural details and fitted materials are intermediate work that must pass the same review.

**Execution order for the reference pass:** first validate input→start→contact→recovery; then correct body/hand/face alignment; then establish distinct skin, cloth, hair and hard-surface response; then add restrained local light; finally tune independent crowd/prop life within measured budgets. A lighting change cannot close a bad grip, and a particle burst cannot close a missing punch.

For each reference-driven case, retain the source identity, fighter pair, seed, commands, camera, tick interval and settings. Inspect approach, contact, load, release, fall and recovery at normal speed before slow motion. Repeat on the mat, near ropes/props and in a crowd-facing camera. The release gate requires actual GPU compilation and continuous visual review; headless joint checks alone remain insufficient. Keep images local and publish only the text findings and reproducible fixture data.

## 2. What is merged and deployed

### 2.1 Reviewed release evidence

| Item | Observed state | Meaning |
| --- | --- | --- |
| Earlier Roughhouse baseline | [fd082401](https://github.com/mbarbine/plathorm-FRWF-2/commit/fd0824015e693bcae0966f6e1945de3baa1d7d63) | PR20 published 0.33/rules32. This is the earlier Roughhouse baseline; the current candidate is 0.5.1 / rules 39 over pinned Block Party `05cb6b72`. PR #19 merged documentation only. |
| Plan publication | [PR #14](https://github.com/mbarbine/plathorm-FRWF-2/pull/14), merged December 13 at 3:45:21 PM EST | Adds the repair plan without runtime changes; tree `f7087c7b17be3ce0b9fe6447ba5ec981e931e6dd`. It is not a 0.31 source release. |
| Plan-only main Cloudflare receipt | [Successful check](https://github.com/mbarbine/plathorm-FRWF-2/runs/151231876214) | Build `1a674d4e-a1bc-41bb-9f4d-2fe54eca2df0`; Worker `538a2b41-1d9d-4572-b47d-49bfec0d1ff9`. This is the 0.30 runtime with the merged plan, not a repair promotion. |
| Earlier release preserved | [PR15](https://github.com/mbarbine/plathorm-FRWF-2/pull/15) | Exact0.31/rules30 report remains immutable; First Bell, Ringside and Roughhouse are preserved alongside it. |
| Earlier integrated release | [PR #13 — Follow Through](https://github.com/mbarbine/plathorm-FRWF-2/pull/13) | Its source and [0.30 release evidence](evidence/0.30.0-validation.md) are preserved unchanged. |
| Earlier integrated release | [PR #12 — Crossfire](https://github.com/mbarbine/plathorm-FRWF-2/pull/12) | Its source and exact [0.29 evidence](evidence/0.29.0-validation.md) remain preserved. |
| Earlier integrated release | [PR #11 — Aftershock](https://github.com/mbarbine/plathorm-FRWF-2/pull/11), head `41994d01` | Merged; its source and evidence remain preserved. |
| Earlier gameplay PR | [PR #9 — Ringside Rhythm](https://github.com/mbarbine/plathorm-FRWF-2/pull/9), merged December 13 at 1:29:30 PM EST | Four queued standing beats, 22-tick fresh-grip contest, 24 strike profiles, result/floor and crowd changes. |
| Prior PR | [PR #8](https://github.com/mbarbine/plathorm-FRWF-2/pull/8) | Documentation and diagnostic evidence only. |
| Earlier 0.26 Cloudflare receipt | [Successful check](https://github.com/mbarbine/plathorm-FRWF-2/runs/151185629617) | Build b5745b2d-e6ed-4cc3-bfb5-a658db977bd5; Worker 154ffed5-6d48-477a-9e3b-de9c933f7ad6. |
| 0.27 main Cloudflare receipt | [Successful check](https://github.com/mbarbine/plathorm-FRWF-2/runs/151202146290) | Build 43902897-1efb-4a45-9c0f-0a370c4dbac9; Worker 0303c9e6-eba2-4797-92d5-199a60eb76ec. |
| 0.28 branch preview | [Successful check](https://github.com/mbarbine/plathorm-FRWF-2/runs/151208532762) | Preview build 5937b20b-7672-4fb9-9190-eb8eb20c2975. This does not establish a production promotion. |
| 0.28 main Cloudflare receipt | [Successful check](https://github.com/mbarbine/plathorm-FRWF-2/runs/151209302655) | Build 484cc928-dd7c-4ef0-856c-b7e3e4046dcc; Worker 93932226-0fe6-458b-8144-7f02a9b3b8c0. |
| GitHub Actions | Prepublication review found both workflows active but no runs for the then-current main/draft; repository policy endpoint unavailable | Earlier disabled-policy observations are historical. No settings changed; no successful current Actions acceptance run is claimed. Local exact-source checks and independent Workers Builds receipts remain separate. |
| GitHub Releases | Formal Releases **0.0.1** and **0.0.2** are now present in the [repository inventory](https://github.com/mbarbine/plathorm-FRWF-2/releases) | The initial no-release observation is historical. A formal Release, source merge, package version and Worker deployment remain separate evidence. |
| Connected production browser observation | Existing Chrome game at `frwf2.ja1.io` observed paused with **4:24** displayed; no input or page alteration | Browser access is established for that existing page. No new candidate play, physical-device latency, service-health or deployed-source result is claimed. |

The prior 0.25 review found failed Actions runs and an account billing/spending block. PR #9 subsequently records Actions as disabled. Those old failure receipts are historical, not failures of the new candidate. The 0.26 release record reports 294 Node tests, a 252-bout card, a separate 360-bout CPU sample, Worker checks and six focused Chromium scenarios; those are the baseline's results. The new candidate must supply its own evidence.

The baseline was independently probed again: five standing Punch presses at 50, 100, 150 and 250 ms spacing now produce five starts against a guard and in open air. Remaining early-recovery and inside-grip losses are the candidate's target. Preserve the newly successful routes.


### 2.2 Branch inventory

At the 6:00:53 PM EST audit, main was `fd082401`, with 23 branch heads and one open draft, PR #19. Its documentation-only head was `1d62a167`; the integrated runtime had not yet been published. No branch was deleted. Fresh main/head leases are required before any publication.

#### Historical inventory at 1:55 PM EST

The following counts were refreshed against main 441f0ef4 at 1:55 PM EST during execution. There were no open pull requests and twelve branch heads including main. “Ahead 0” means its head is already an ancestor of main, even if the branch remains visible.

| Branch | Ahead | Behind | Disposition proposed for execution |
| --- | ---: | ---: | --- |
| upgrade/ringside-rhythm-026 | 0 | 2 | PR #9 is incorporated; preserve its newly fixed standing sequences and grip contest. |
| docs/rules24-next-phase | 0 | 4 | PR #8 is incorporated. |
| upgrade/breakaway-025 | 0 | 6 | Already incorporated; retain history. |
| upgrade/inside-track-024 | 0 | 8 | Already incorporated. |
| fix/turnbuckle-cover-0231 | 0 | 10 | Already incorporated. |
| upgrade/ringside-023 | 0 | 12 | Already incorporated. |
| upgrade/combat-response-022 | 0 | 15 | Already incorporated. |
| upgrade/ground-show-021 | 0 | 17 | Already incorporated. |
| combat/step-outside-020 | 0 | 20 | Already incorporated. |
| fight-night-05 | 0 | 49 | Historical ancestor. |
| contact-timing-051 | 2 | 48 | Divergent history; its behavior is incorporated separately. No stale merge or branch deletion. |

The divergent branch ends at a8f32366e00048f2dbb96b2098eeab16bccdf0c7. Its unique commits are cc2441cac874d9debca52dc22e40e3e2b60713a0 and a8f32366e00048f2dbb96b2098eeab16bccdf0c7, based on the old 0.5-era code. They concern fitted hooks, footwork, quick inputs, strike timing and head clearance. Their relevant mechanisms and regression cases appear carried forward or superseded in main. Seven sampled regression names remain directly present, and the buffered-punch timing case now exists under a renamed rules-7/rules-8 test.

The branch review supplies explicit mappings to 0.6.0 and 0.6.1 and finds no unique gameplay behavior to transplant. Preserve that record. PR #11 subsequently reconciles that branch in Git history without changing source files: commit `8e6f2e64` has parents `f4f04a33` and `a8f32366`, while retaining the exact `f4f04a33` tree. The later refresh found fourteen branch heads and one open PR, #11; both new `upgrade/second-wind-027` and `upgrade/pressure-028` heads were reviewed. PR #11 then merged, leaving no open PR at the final baseline refresh. No branch is deleted by this repair. [Latest branch reconciliation](branch-review.md) [Pinned historical comparison](https://github.com/mbarbine/plathorm-FRWF-2/compare/88f5404cb1386eef96a78089bf2e2d3b91e5eca6...a8f32366e00048f2dbb96b2098eeab16bccdf0c7)

Crossfire’s own branch review confirms that all 13 other remote heads were ancestors of `cb4ee59a`, including the former contact-timing exception. PR #12 then advanced main to `163d40fd`. Follow Through’s incoming review records all 14 prior side branches and PRs through #12 incorporated there. PR #13 advances the merged runtime baseline to `9a759a24`. PR #14 subsequently advances main to `06777d1f` with only the repair plan; it does not publish candidate runtime changes. All incoming changes are retained alongside the full 54-finding repair register.

### 2.3 Features already implemented

The next pass must improve these foundations rather than repeatedly announce them as new:

- Six primary controls, press-time direction/modifiers, bounded input queues, contextual move selection and device-specific input adapters.
- Running Punch choices, running Kick options, spear entries, directional jumps, Jump→Punch/Kick, running-jump follow-ups, rising attacks and corner dive variants. Version 0.25 adds eleven flight profiles.
- Front/rear ties, steerable three-hit inside chains, counters, carries and releases.
- Elbow drop, leg drop, head plunge, mounted punches, hair drag and apron extraction; selected defensive rolls, blocks and escapes.
- Version 0.25 tap-driven grip, submission and pin escape meters, including fatigue and critical-condition limits.
- Scoreboard, local UTC daily challenge, local campaigns, rivalry, gauntlet and house progression.
- Continuous shared/local spectator programming and a scheduled, bounded Fight Lab that compares authored policies.
- Fitted IK, foot planting, contact shadows, reactive ropes, impact wear, blood, facial effects and analytical secondary falls.
- A noninteractive Cloudflare deployment script with explicit token/account prerequisites and optional test skipping.

Initial 0.26 baseline catalogue: 23 fighters, five venues, 258 move definitions, 22 drills. The definitions share 13 animation-key groups, with additional per-move choreography, flight profiles and signature branches. This is neither proof of 258 independently approved complete animations nor evidence that only 13 distinct poses exist. A visual coverage registry is needed. [Release and control source][S1] [Catalogue and motion source][S2]

## 3. Baseline limitation register and current disposition

The D/C/V/O tables record the audited 0.26 foundation unless an entry explicitly names another version. They are retained to make the repair traceable. They are not a claim that a repaired defect is still present. Section 8 and the [0.5.1 candidate validation record](evidence/0.5.1-validation.md) map implemented, partial and open work to evidence, distinguishing pre-Crossfire and pre-Follow-Through results from pending combined validation. Second Wind’s earlier completed work is documented separately in [0.27 evidence](evidence/0.27.0-validation.md); Crossfire and Follow Through retain exact [0.29](evidence/0.29.0-validation.md) and [0.30](evidence/0.30.0-validation.md) evidence.

### Evidence categories

**Defect** means a reproduced behavior or a directly inconsistent source path. **Implemented but limited** means working functionality with a defined boundary. **Visual observation** means visible in the supplied images. **Unverified** means the review cannot establish the result without live, device, operational or human evidence. This register covers all material limitations identified in the repository review; it cannot certify the absence of undiscovered defects.

### 3.1 Immediate defects and regression risks

| ID | Finding and evidence | Required closure |
| --- | --- | --- |
| D01 | Equal-time strikes and grabs favor slot 0. Identical mirrored hooks start together, but the first seat commits contact and interrupts the second. Sequential fighter advancement causes the asymmetry. Reproduced again on 0.25. | Snapshot intent/contact candidates before committing effects; define symmetric trades, clashes and equal-grab contests. Preserve historical replay behavior. |
| D02 | A room retains held movement/Run/Guard after packets stop. A single packet was still active after 2.04 seconds. Hidden-page handling clears local input but does not send a neutral packet; authority has no held-input lease. | Explicit release on ownership loss plus coordinated heartbeat and server lease. Preserve presses separately from held state. |
| D03 | Controller polling bypasses the input-active predicate used by keyboard/pointer handlers. A Punch can be queued while gameplay input is inactive. | One ownership gate for every device; maintain inactive edge history and require a fresh press on return. |
| D04 | Four displayed recipes—PKPP, KKP, KPPP and KKKP—request kick finishers after a Punch press. The category safeguard correctly refuses that substitution, leaving the advertised route unreachable. | Generate reachable recipes from current-rule metadata; repair the routes or their display without violating button meaning. |
| D05 | Refusal feedback guesses the cause after execution. A Grab with insufficient stamina above the generic five-point threshold reports “No opening.” | Structured eligibility and exact reasons across strikes, holds, carries, mat moves, counts and recovery. |
| D06 | New clinch events supply a resolved side, but spray dispatch uses that side only for two older clinch names or mat hits. Other inside arcs can select the historical standing-strike side. | Consume event contact identity for every effect. Capture the visible case; the existing distance fallback may mask displacement. |
| D07 | Obsolete broadcast objects can continue scheduling after a rules upgrade. An old object's alarm rewrites its state to current rules and schedules itself, while the new canonical object also runs. Production prevalence/cost is unknown. | Verify canonical object identity or immutable epoch, retire old alarms, preserve audit history and prevent resurrection. Checking mutable state.rules alone is insufficient. |
| D08 | The live Fight Lab check validates rotation arithmetic but not freshness against the current clock. A structurally valid stale card can pass. | Bound age/lag and distinguish fresh, stale, degraded and stopped service states. |
| D09 | User reports degrading quality. Latest cover frame has tangled, hard-to-read limbs/body overlap and unconvincing support. One frame does not identify the responsible commit or prove a temporal regression. | Same-input comparison across release versions, component isolation and a visually approved reference before further production promotion. |
| D10 | The 0.25 ready-state probe lost rapid presses. **0.26 fixes ready-state blocked/whiffed five-press sequences at every tested cadence.** On 0.26, starting during six ticks of recovery still yields only three starts at 50 ms and four at 100 ms. A secured front grip still maps five neutral Punch presses to one delayed throw; Guard+Punch starts only two or three inside beats. | Redesign deliberate attack continuation and state transitions. Trace all five presses to readable attacks or a clearly caused defensive interruption. An expired accepted sequence is not a successful response. |
| D11 | Snapshot interpolation can display the previous attack after a new attack has started. A measured jab→rail_cross transition at tick 23 still samples as jab between snapshots 20/24. Repeating the same jab can blend its age backward across the new instance. | Replicate action-instance identity, start tick and transition events; interpolate continuous state only within a valid instance. Test local, room, replay and seek boundaries. |
| D12 | The original rules-24 study exposed early throws before the third escape tap. **0.26 now protects a 22-tick fresh-grip contest and passes its 4,048 ideal-tap cases.** Human response time and poor-network fairness remain unverified. | Protect a practical contest interval measured from the first actionable cue, preserve earned immediate counters, and resolve last-tap/throw conflicts symmetrically under actual delay. |

Source groups: D01/D04/D05/D10 [S3]; D02/D03 [S4]; D06 [S5]; D07/D08 [S6]; D11 [S17]; D12 [S16]. D09 is user-provided visual evidence; the image is not republished here. The five-press probes establish authority and interpolated-state behavior, not a count of visually rendered frames.

### 3.2 Controls and combat limits

| ID | Baseline limitation | Implication |
| --- | --- | --- |
| C01 | Input acceptance is distributed among device FIFO, room FIFO, startup buffering, inside-chain choices, carry release and mounted beats. Feedback can be replaced between snapshots. | Add a bounded per-press identity and decision/event ledger; retain one terminal outcome per accepted press. |
| C02 | Context priority is split among simulation, context resolution and UI guidance. Action can cover, climb, exit, lift or handle a prop. | One registry must determine legal actions and their displayed hints, including exact boundary cases. |
| C03 | Four-player targeting primarily selects a nearest opponent. | Add stable intent-aware target selection, a clear target cue and a deliberate override; prevent sudden target switches during commitment. |
| C04 | Ordinary jump and branched flight still use different hit/world assumptions. Unbranched Jump has blanket ordinary-strike exclusion; flight height is primarily presentation data relative to planar predicates. | Unify takeoff, height, travel, swept zones, commitment, obstruction, landing and defense. Existing Jump→Punch/Kick must be preserved and improved. |
| C05 | Jump→Grab remains unavailable. Running/top-rope/ordinary air routes and recovery attacks remain specialized cases. | Explicitly define supported air catches/crossbodies and unsafe cases; share the action contract instead of adding another hidden exception. |
| C06 | New escape taps are capped at one per three ticks, but there is no demonstrated equivalence for human dexterity, device sampling, touch overlap or poor network conditions. | Normalize effort, add an equivalent hold/access option, retain rewarding timing/direction, and validate difficulty with humans. |
| C07 | Grapples are largely authored windows and owner steering; defender positional pressure is limited. | Add a coherent contested-position graph, leverage, grip quality, escapes and readable throw commitment. |
| C08 | The six ground actions are restricted to two-fighter matches. Mount has three scheduled follow-up beats and a fixed end. | Implement pair ownership before supporting multi-fighter ground combat, transitions and third-party breakups. |
| C09 | Pins/submissions use global contests; no general rope-break or pin-position struggle exists. The pin attacker has limited active control. | Add rule-aware rope contact, bridge/turn/leg-hook contests, attacker pressure and legal interference with one count authority. |
| C10 | Some corner routes share the same action despite different primary buttons. Collision and landing plans are separate from ordinary flight. | Give hand/leg/grab routes distinct contact intent, common perch/landing rules, and interruptible climb/escape. |
| C11 | Hits use simplified authoritative geometry, while the renderer later fits limbs. | Share calibrated contact descriptors; avoid both invisible hits and renderer-only correction of valid misses. |
| C12 | Online clients mainly interpolate authority frames, without a per-command start receipt or combat prediction. Current snapshots are every four simulation ticks. | Measure the real delay; add limited safe anticipation and reconciliation, never client-awarded damage. |
| C13 | Human fun, readability, beginner success, repetition and voluntary rematch rates remain unmeasured. | Add full-speed play sessions and outcome measures alongside synthetic tests. |
| C14 | 0.26 improves the additional 360-bout sample from 10 to 123 hold entries and three to seven submissions; pinfalls remain 306/360. The old age-24 eligibility diagnostic is no longer comparable. This does not establish human pacing or roster balance. | Improve entry opportunities and recurring positional decisions before changing escape resistance. Do not force an outcome ratio or treat these sampled bots as human-quality evidence. |

Sources: [S3] [S4] [S7] [S8].

### 3.3 Animation, physics, world and presentation limits

| ID | Baseline limitation | Implication |
| --- | --- | --- |
| V01 | Secondary falls are damped analytical motion with bounded limb rebounds, not a complete articulated rigid-body solver. | Add motorized bodies, joint limits, contact/friction and phase-aware release/recovery. |
| V02 | Pose constraints run through specialized passes with no shared residual/priority system. Two-bone IK does not impose anatomical cone/twist limits or body-volume collision. | A later correction can undermine earlier contact; measure and resolve competing constraints explicitly. |
| V03 | Gait is distance-driven and feet are planted, but general heel/toe support, terrain normals, turn/brake loading and dynamic balance are incomplete. | Improve starts, stops, direction changes, strafing and loaded movement using authored transitions plus support constraints. |
| V04 | General clearance excludes important throw, aerial, pin and ground states. 0.26 improves outside prone bounds across all builds; prop footprints and remaining paired states still use simplified approximations. | Build one collision registry and state-complete swept coverage; exclusions must be narrow and intentional. |
| V05 | Portable props are primarily repositioned; ropes deform visually; scenery damage applies selected rules. | Implement bounded momentum, angular response, friction, tipping, break thresholds and authoritative interaction ownership. |
| V06 | Rig articulation, proportions and material regions are partly reconstructed heuristically from archived assets. | Artist-reviewed topology, skin weights, joint frames and corrective shapes are necessary for credible close contact. |
| V07 | Hair/cloth/face effects mostly rely on procedural shader behavior and inherited geometry. | Improve identity, deformation and collision-aware secondary motion; preserve distinctive costume and face references. |
| V08 | Shared choreography does not guarantee distinct silhouettes or complete defense/recovery coverage for every move. | Audit every catalogue entry, identify aliases, and approve complete motion families on extreme body pairs. |
| V09 | Camera clearance is specialized rather than a general occlusion solve. Multi-body ground exchanges can be difficult to read. | Add bounded camera collision/visibility selection while preserving counter windows and player orientation. |
| V10 | Crowd variation and contact shadows exist, but the supplied guard image shows repeated silhouettes, obscured faces and limited local contact depth. | Broaden art/gesture variation and calibrate guard, exposure, material response and contact lighting. |
| V11 | Referee movement/count support is procedural. Blood/effects use approximated contact origins. Audio is synthesized and lacks a complete spatial/dynamics mix. | Use the same support/contact discipline, resolved effect anchors and original/licensed foley with spatial buses. |
| V12 | Adaptive rendering mainly adjusts resolution, shadows and crowd. Asset/actor/physics tiers and physical hardware evidence are incomplete. | Establish measured tiers, loading/memory budgets, thermal tests and stable quality transitions. |
| V13 | WebGLRenderer custom shaders depend on onBeforeCompile and ShaderMaterial. | A WebGPU migration requires node/TSL equivalents and fallback qualification, including the new renderer's WebGL 2 backend. |
| V14 | Rendering changes can alter old replay appearance even when simulation rules are preserved. | Version presentation assets/poses and keep approved visual references/checkpoints separately from deterministic outcome tests. |

Sources: [S2] [S5] [S9] [S10] [S11]. None of these code boundaries proves that every excluded state visibly clips; such claims require a controlled recording.

### 3.4 Liveness, persistence and operations limits

| ID | Baseline limitation | Implication |
| --- | --- | --- |
| O01 | Fight Lab selects among four authored policies using eight hard standard-singles cases; the show supports five formats. | Broaden representative cases, holdouts and uncertainty. It is not a code repair or animation-learning system. |
| O02 | Server show generation is bounded by candidate count rather than an invocation CPU deadline. Cold start can simulate twelve whole matches. | Use measured budgets, resumable batches, capped retries, circuit breakers and generation independent of audience size. |
| O03 | Browser catch-up/scouting can perform substantial uninterrupted simulation work. Background execution is browser-controlled. | Chunk or checkpoint catch-up; resynchronize on return. “Always playing” means a durable world schedule, not guaranteed hidden-tab rendering. |
| O04 | Room state, tickets, seats, votes and active match remain in memory; only card/result data is persisted. | Brief reconnect is not recovery after object replacement or deployment. Add checkpoint/journal or explicit safe drain behavior. |
| O05 | Room creation lacks complete application-level streamed size/admission/capacity controls. Actual zone WAF settings are unknown. | Bound expensive allocation and preserve legitimate reconnects under overload; inspect account controls rather than assume them. |
| O06 | Ranked identities are browser capabilities; matchmaking is oldest-waiting rather than rating/latency-aware. | Add recoverable identity, trust levels, queue expansion and abuse rules before stronger competitive claims. |
| O07 | Daily, career, settings, replay and ownership data are device-local. Save failure and conflict handling are incomplete. | Version saves, expose failure, support export/recovery and optional account sync. Do not trust imported local achievements as verified results. |
| O08 | Daily cards use browser time and local results, without a rules-versioned trusted submission. | Preserve personal practice; add server-issued cards and authoritative verification if a shared leaderboard is offered. |
| O09 | Statistics cover hits, falls taken and blocks; falls are knockdowns, not scored pinfalls. | Clarify labels and add match history, accurate derived metrics and meaningful next-bout suggestions. |
| O10 | Creator reports lack a complete authenticated moderation/recovery workflow. History tables lack a clear archival/deletion policy. | Add review ownership, audit trail, bounded retention, capability recovery/revocation and safe public exposure. |
| O11 | Telemetry/SLOs, verified capacity, active obsolete-object inventory, restoration and actual operating costs are unproven. | Measure runtime, storage, logs, AI, channel and room cost with explicit spending/admission controls. |
| O12 | Workers Builds can publish main independently of failing GitHub acceptance. Deploy confirmation checks identity and entry bundles, not full game/service health. | Gate promotion on one immutable candidate and broader smoke. Coordinate manual and integration deployments. |
| O13 | A deployment rollback does not roll back stored data; binding/schema changes can constrain rollback. | Add additive migrations, compatible readers, restore rehearsals and tested code/data recovery separately. |
| O14 | Full physical-device, controller, WAN, prolonged spectator, thermal and human-quality qualification is missing. | Require this evidence for full-program qualification and label its absence in bounded repair releases. Automated DOM/engine success alone cannot establish game quality. |

Sources: [S6] [S12] [S13] [S14] [S15]. Current account spend, production limits, permissions and traffic are explicitly unverified.

## 4. Scope and architecture

### 4.1 Four shared contracts

**Input intent:** device, press identity, capture sequence, action category, direction/Guard/Run at the press, and current ownership. Separate held state from one-time edges. The implemented receipt states are queued, started, rejected, canceled and expired, with reason and tick. Combat events separately describe hits and outcomes; starting a motion does not promise a hit or uninterrupted completion. A pressed button is acknowledged immediately; intended windup is measured separately.

**Action definition:** legal states/roles, target requirements, range/height/surface, cost, startup/active/recovery, cancellation/link windows, movement trajectory, support/grip frames, attacking limb, target zone, animation family and UI text. Generate controls, help and reachable combos from this registry. Keep old move IDs and rules addressable.

**Interaction ownership:** front/rear tie, carry, mount, cover, submission, drag and throw have explicit participants, roles, attachments, commitment, release and interruption rules. Each actor belongs to at most one incompatible pair. Third parties can affect a pair only through a declared breakup/assist contract.

**Resolved contact:** stable event ID, action/phase, participants, limb/side, contact point/normal, hit/block/miss, impulse, surface and landing/break owner. Audio, blood, camera, replay and statistics consume this record. An effect never guesses the striking hand from an unrelated counter.

### 4.2 Authority and presentation responsibilities

| Layer | Owns | Boundary |
| --- | --- | --- |
| Fixed-step match authority | Commands, legal actions, gameplay motion/collision, damage, ownership, count, result | No client GPU/bone transform decides a hit or winner. |
| Shared geometry descriptors | Body dimensions, proxy shapes, support/grip markers, limits, action trajectories | Calibrated to authored assets; camera does not change reach. |
| Client motion/physics | Retargeted pose, IK, motorized secondary response, deformation, hair, debris | Cannot silently create damage, move an authoritative target or break another prop. |
| Presentation replay | Pose/material versions, event seeds, physics checkpoints and quality mode | Old outcome determinism and old visual appearance are tracked separately. |
| Off-path services | Persistence, booking, evaluation, analytics, optional coaching | No network inference or evaluation job is required to process a fighting input. |

Adopt a staged tick: snapshot → intent resolution → pair/target arbitration → movement candidates → contact candidates → shared commit → containment → events. Equal-time contacts use documented rules; truly earlier contact retains its advantage. Preserve the historical sequential paths for old replays.

For presentation, solve target pose → root/support → paired contacts → collision/joint limits → secondary motion → residual checks → skin/effects/camera. Joint and grip priorities must be explicit. If a grip is unreachable, adjust within a bounded corridor or select a valid fallback; avoid limb stretching or large root teleportation.

## 5. Six-button gameplay specification

This section defines the full-program target, including planned Jump→Grab/air catches and equivalent hold-assisted escapes. Section 8 identifies the bounded candidate delivery. The [player guide](../README.md#controls) describes the currently supported controls.

The user chooses the action and target direction. Context chooses an eligible authored variant in real time. Neutral selection weighs reach, momentum, opening, recent moves, style and available scenery. Firm directional calls override the neutral choice. Variation is seeded and reproducible; it does not launch a second attack without another deliberate press.

| Primary | Keyboard / standard pad | Standing and moving | Contextual continuation |
| --- | --- | --- | --- |
| Punch | J / A | Jab, cross, hook, uppercut, elbow/forearm; running clothesline, flying uppercut or forearm | Air punch; inside hand strike; elbow drop or deliberate mounted punch. Action or Throw owns a clinch release. |
| Kick | K / B | Low/body/high kick, knee, sweep; running knee/dropkick/sweep | Air kick; inside knee; leg drop or guarded plunge where appropriate. Action or Throw owns a clinch release. |
| Grab | L / X | Front/rear control, running tackle when eligible | Grip/carry release, drag, apron extraction, legal air catch/crossbody, defensive break/reversal. |
| Guard | I / RB | Block, timed parry, brace and directional defensive choice | Resist grip, protect while grounded, defend/counter between strikes. Guard never remains stuck after input ownership ends. |
| Action | E / Y | Most relevant valid object/rope/post interaction | Climb, enter/exit, pick up/drop, clinch throw, environmental setup, cover or recovery. Lift remains the dedicated Gear command. Context caption and target are visible before commitment. |
| Jump / Pin | Space / RT | Directional takeoff, running launch; subsequent hand/leg branch | Perch dive, eligible cover, kick-out or standing-count effort. Priority rules prevent accidental jump when a clear cover is intended. |

Run remains Shift/L3 or deliberate outer-stick movement. Dodge remains Q/LB and the advanced touch control; essential six-button actions stay reachable without opening a menu. Preserve existing remapping and expose dead-zone, sensitivity, handed layout and control size without changing authority behavior.

### State priorities and player agency

- A defender in a pin/hold receives escape controls first; a nearby unrelated object cannot steal that press.
- A committed airborne attack keeps its target and trajectory after the commitment window. The opponent can evade; the system must not home through scenery.
- In a grip, taps/rapid presses contribute bounded effort; direction and timing improve leverage. The attacker also has positional choices. An equivalent hold/assist option uses the same capped authority effort.
- Escape difficulty uses technique, leverage, body wear, balance, stamina and accumulated damage. Explain critical exhaustion and the opening reserve visibly. A totally depleted wrestler cannot gain an unexplained guaranteed comeback.
- Mounted strikes require individual presses and visible defense opportunities. Add roll, guard pass, side control, seated control, reversal and disengagement as a coherent ground graph.
- At ropes/posts, give distinct clear choices for rebound, entry/exit, climb/perch, corner strike, reversal and dive. An opponent can interrupt the setup.
- Multi-person fights use stable soft targeting and pair ownership, legal partner assists, pin saves and grounded breakups. Crowd chaos must not remove readable control.

### Motion coverage to deliver

Every approved family needs a complete successful, blocked, missed, interrupted, fatigued and recovery path where applicable. Cover compact punches/elbows, low/body/high kicks, knees/sweeps, three running hand entries, three running leg entries, tackle/catch, ordinary and running air branches, front/rear control, inside chains, carry/throw families, ground positions, covers/submissions, corner/perch routes and prop interactions.

Each signature receives a distinct silhouette, rhythm and receiver reaction. Aliases are labeled as variants. Variation must come from measurable posture, trajectory, contact and recovery, not solely a display name. Audit the full existing catalogue before adding entries.

### Headbutts, kicks and throws are first-class work

| Family | Complete movement to author and inspect | Losing/defensive paths required |
| --- | --- | --- |
| Headbutts | Established close control; feet and torso brace; short neck/upper-body loading; forehead-to-appropriate target contact; defender recoil; attacker retraction and regained posture. Keep the explicit Headbutt command (H or More) legible; Guard + Grab retains its context-specific reversal role. | Guarded/deflected attempt, lost grip, out-of-range miss, interruption, exhausted attempt; no head-through-torso correction or long neck snap. |
| Kicks and knees | Distinct chamber, support-foot plant/pivot, hip transfer, knee/boot path, impact, retraction and replant. Separate low check, body/front kick, high/round kick, sweep, knee, spinning and airborne families. | Shin check, caught leg, guard, glancing hit, sidestep, failed spin, missed landing and recovery. Support mechanics must survive both sides and every body scale. |
| Throws and slams | Two-sided hand acquisition, stance/load, weight transfer onto hip/shoulder/chest, controlled lift, resistance, release with velocity, receiver orientation, first landing contact, secondary settling and get-up. | Slip/reversal, blocked lift, exhausted carrier, interrupted carry, invalid surface, missed table, third-party break and rope/post obstruction. Release both actors and all attachments exactly once. |

Their readiness is assessed through the whole sequence at normal speed. Merely reaching a target joint or dispatching a named move does not establish a convincing headbutt, kick or throw.

## 6. Real-time Bayesian intent and tactical reasoning

The implemented repair uses four bounded binary beliefs about the opponent: rush, retreat, shell and pace. Every four ticks, it decays each prior toward 0.25 and applies a likelihood-ratio update from visible velocity, Guard state and committed action instances. Legal neutral strike ranking and limited rush/retreat counterplay use those estimates. Explicit direction, button category, range, state and stamina still take precedence. Target scoring adds direction and hysteresis; it does not inspect private pending inputs.

The likelihoods are hand-authored, not statistically calibrated or trained online. The `observed-v1` selector ranks deterministically. `classic` remains an ablation path. The broader player-intention model below is a planned extension, including calibration, chaotic-input studies and explicit target feedback. No network model call sits in the fighting input loop.

### 6.1 What the system infers

Maintain a small belief distribution over intentions such as close distance, pressure/strike, clinch, defend/counter, disengage/reposition, launch/rush and interact with an object. Maintain target belief separately, so an erratic stick does not repeatedly switch opponents. Feed observations from a short recent window: radial/tangential stick movement relative to opponents, actual velocity, button edges, input regularity, facing, distance, previous accepted actions, contact outcomes, posture, fatigue and nearby affordances.

Conceptually, each update computes:

P(intent now | observations) ∝ likelihood(observations | intent now) × Σ transition(intent now | prior intent) × P(prior intent).

Implement this with a small bounded state table, calibrated likelihoods and reproducible numeric operations. Use fixed-tick observations and pinned parameters. Client and authority can run the same logic; authority owns final selection. Prefer precomputed/quantized values where needed for stable replay. Persist intent decisions or enough versioned inputs/state to reconstruct them exactly.

### 6.2 How inference affects a move

1. Preserve the physical press and its identity.
2. Apply ownership, current state, range, resources and surface legality.
3. Give deliberate button category and strong directional calls priority.
4. Estimate intent and target from the remaining uncertain context.
5. Score eligible variants for fit to intent, contact feasibility, momentum, tactical opportunity, style, readability and recent repetition.
6. Select one variant with a stable commitment boundary. Seeded variety breaks plausible ties; it never invents an attack press.
7. Emit the decision, confidence, chosen target and exact reason for any refusal.

Low confidence should produce a useful conservative action: a short strike, a guarded step or the nearest clearly intended interaction. It must not cause a surprising long animation, arbitrary target jump or automatic finisher. Fast stick reversals use calibrated hysteresis and commitment; purposeful changes remain responsive.

### 6.3 Five presses and chaotic input

The supported close-range scenario is five distinct Punch presses, including a rapid burst, leading to a coherent five-attempt hand-strike sequence when stamina, target and defensive state permit. Short jabs, hooks, body shots, elbows and uppercuts should transition using authored links and shortened legal recovery windows. Every attempt has visible preparation and follow-through. Hits, blocks and misses remain separate outcomes.

Keep a bounded chain intent queue large enough for the supported five-press scenario, with explicit per-state continuation. Do not solve the current expiry problem by allowing seconds of uncontrollable backlog. Guard, Dodge, disengagement, a confirmed opponent interruption, invalidated target and mode changes cancel future intent under declared rules. A cancellation releases control visibly and records which pending actions were stopped. Contact and speed still obey animation and resource limits.

Mixed-button mashing should produce a best-effort sequence with clear category changes and manageable transitions. Simultaneous buttons need deterministic precedence and visible acknowledgement; repeated inputs must not be silently overwritten by one replaceable slot. Repeated Guard must remain defense. An attack held down produces no hidden repeat unless an explicit accessibility mode requests the equivalent capped behavior.

The five-press test spans standing, recovery, front tie, inside chain, grounded states, controller, touch and actual room transport. In states where Punch is currently a throw command, the redesign must communicate and support the intended continuation; it cannot simply label four refusals as normal and call the interaction solved.

### 6.4 Opponent reasoning and retreat-and-charge counterplay

Track separate beliefs about an opponent's observed tactical patterns: pressure, repeated retreat/rush, low attack, head attack, clinch, ground control and object use. Update from visible movement and committed actions with bounded memory and decay. CPU decision latency, awareness and difficulty remain explicit; the CPU cannot inspect future human input.

Repeated retreat-and-charge should invite credible responses: maintain distance, angle off, intercept a committed approach, brace/parry, catch a leg/body, take ring position, threaten the retreat path or exploit launch recovery. Sprinting consumes stamina; turning and braking have momentum; repeated committed rushes become readable. Preserve successful mobile play and genuine escape options. Avoid invisible damage bonuses or forcing a different winner just to create variety.

Measure prediction calibration, intent-switch frequency, rejected choices, target switches, button/category agreement, recurrence of selected moves and human override satisfaction. Compare inference against the existing resolver on matched seeds and actual player input recordings. Bayesian complexity must produce a better observed experience.

## 7. Ordered end-to-end execution program

The phases define the complete program. Existing releases and this repair implement parts of several phases; Section 8 identifies that bounded delivery. A phase is complete only when its own exit evidence is available. One approved program can use several reviewable implementation branches and internal gates. Phase 10 is reserved for open world. Targeted mechanism checks run during development; the complete compatibility/device/network/soak suite runs on the frozen candidate.

### Phase 1 — Contain regressions and establish a trusted baseline

**Owners:** gameplay lead, technical animator, rendering engineer, release engineer. **Dependencies:** plan approval and available source/art/validation environment.

Freeze source, assets, rules, dependencies, renderer settings and replay descriptors for the reviewed prior releases through 0.30. Reconcile the divergent historical branch. Retain current production identity and an executable rollback path. Hold further production promotion while severe input/pose regressions are isolated. Re-establish working acceptance infrastructure without silently changing billing or spending settings.

Create two comparison lanes. The first replays the same actual inputs under each release's own rules. The second feeds equivalent semantic render states—cover approach, settled cover, each escape tap, bridge, kick-out and recovery—into each presentation build. Match fighters, camera, lighting, quality and assets, and distinguish chronological playback from seeking.

For the reported cover, capture stage diagnostics: base press pose, transition/foot support, ground fitting, receiver bracing, owner support and grip, final motion filters, deck displacement, skinning and camera/material output. The new escape pulse changes pressure/bridge, and bridge affects fitting/grip weights; isolate that interaction without assuming it caused the image. Compare skeleton/proxies, skin, sportswear, sweat, light and camera separately.

Use five-Punch recordings as another first-class baseline. Trace physical edge → queue → authority decision → action start → visible pose → contact outcome. Existing cover tests use the yard, omit escape taps and measure joint centers; add ring-deck, rendered-surface and full-speed coverage.

**Exit:** exact cause or bounded causes for each blocking regression; stable correction/rollback candidate; a readable cover and five-press flow in controlled review; no unverified “known-good” label on an old version. Retain the best proven behavior for every changed subsystem.

### Phase 2 — Repair input flow, fairness and intent

**Owners:** gameplay/network engineer, controls designer. **Depends on:** Phase 1 fixtures.

Implement the four shared contracts, a current-rule action registry and staged simultaneous arbitration. Fix D01–D05, D10 and D11 with per-press evidence. Replicate action-instance IDs and start/transition ticks; never blend one attack's age backward into another or retain a previous attack after the next begins. Apply ownership gating across devices, explicit neutral/release events, a coordinated held-input heartbeat/lease, bounded queues and clear terminal outcomes. Generate current instructions from reachable routes.

Build the Bayesian intent/target layer described in Section 6 behind a reversible feature flag. Calibrate it on simple deliberate play, chaotic mashing and retreat/rush recordings. Preserve explicit category/direction calls and freeze decisions at commitment. Add limited cancellable local anticipation for online commands; final position, contact, grapple and result remain authoritative.

**Exit:** all supported five-press scenarios preserve readable intention; mirror-swapped equal-time contests are symmetric; no stuck controls after hide/menu/disconnect; every displayed combo is executable; every refusal states the actual reason; old rules remain reproducible.

### Phase 3 — Make every strike and locomotion transition convincing

**Owners:** combat designer, animator, rigging engineer. **Depends on:** Phase 2 contracts.

Author/clean the complete standing and running palette, including strike stance, lead-foot loading, hip/shoulder rotation, hand/foot acceleration, contact, receiver reaction, recoil and supported recovery. Rework the wide neutral guard into readable style-specific stances. Add starts, stops, pivots, side/back steps, circling, sprint acceleration/braking and loaded carrying gait.

Preserve and refine the eleven shipped flight profiles. Unify ordinary jump, running launch, top-rope and recovery attacks under takeoff/flight/landing contracts, including actual height/zone checks, swept obstruction, limited pre-commit steering, deliberate misses and landing vulnerability. Define eligible Jump→Grab/crossbody/catch routes explicitly.

Use pressure and defensive reads to choose coherent combinations. A five-press sequence should have readable rhythm and changing side/level rather than five disconnected resets. Separate head recoil, body compression, blocked limb response, off-balance steps and knockdown reactions. Causal microresponses include breathing, gaze, guard adjustment, pre-impact brace, flinch, hand recovery and fatigue; they obey support/grip priorities rather than random twitch loops.

**Exit:** reviewers can identify and count attacks and distinguish hit/block/miss with the event feed hidden; no forward collapse before an ordinary punch; no unexplained airborne immunity; full-speed motion remains coherent across short/tall/heavy builds and both attack sides.

### Phase 4 — Complete grapples, ground fighting, pins and reversals

**Owners:** combat designer, pair-animation engineer. **Depends on:** Phases 2–3.

Create pair ownership and a position graph for front/rear clinch, over/under control, waist/neck/arm control, carry, throw, mount, side/seated control, pin and submission. Connect the existing inside-three and throw paths to it. Allow player direction, technique, fatigue, grip quality and balance to affect the contest visibly.

Keep tap/mash effort meaningful and bounded. Add timing/leverage bonuses and an equivalent hold/assist option. Freeze a contest's target at the correct authority moment so successful effort is not invalidated by moving thresholds. Communicate critical exhaustion and reserve escapes. Attackers adjust pressure or position; defenders bridge, turn, peel, roll, reach for ropes or counter. Each response visibly alters the pair.

Repair D12 by budgeting an ordinary contest from its first usable cue through the earliest irreversible throw. Second Wind now uses 32 ticks from acquisition, including 22 ticks after the hands settle at tick 10. Preserve that improvement. Human reaction, display time and network delay still need measurement; a simulation window alone is not proof of fairness. Buffer the attacker's throw during hand acquisition, preserve genuine earned immediate counters, and give fresh defenders a practical opportunity to act.

Extend ground moves to four-fighter play through explicit pair membership and legal third-party breakup/assist rules. Preserve deliberate mounted blows, hair control and boot/apron extraction. Add ground transitions, continued offense, disengagement and recovery with distinct silhouettes. Add rope-break/no-break policies per match rules; ensure only one legitimate count/result owns a contest.

**Exit:** no orphaned holds, duplicated counts or ambiguous participant ownership; all grip/ground/pin states have legal exits; cover, lift, release and escape remain supported throughout their motion; the five-press scenario behaves coherently inside a tie.

### Phase 5 — Introduce stable articulated response and complete collision coverage

**Owners:** physics engineer, gameplay engineer, technical animator. **Depends on:** action/pair contracts and a stable two-fighter reference slice.

Qualify a WASM articulated-physics candidate, with Rapier as the initial candidate. Measure browser initialization, fixed-step cost, joint motors, collision stability and replay/checkpoint behavior. If authoritative proxy physics uses WASM on Cloudflare, validate the actual supported module-loading path, single-thread constraints, startup and room CPU budget first. Pin the engine/version and initialization order.

Start with a 12–16-body athlete proxy and anatomical joint frames/limits. Use motor targets to retain authored fighting intent. Apply resolved impulses to free limbs/torso with appropriate stiffness; preserve gripping hands and supporting feet. On release, carry linear/angular momentum into articulated falls with continuous collision checks, friction and controlled settling. Choose face-up, face-down, side, seated or kneeling recoveries from the actual support state.

Solve paired contact as one bounded interaction island. Integrate sole/heel/toe/palm/knee markers, surface normals and deck motion. Measure contact residuals and penetration. Keep authoritative collision proxies responsible for every interaction that changes damage, trajectory, breakage or result; richer cosmetic debris/hair cannot invent gameplay.

Add a complete scene collision registry for deck/apron/floor, ropes/posts/pads, rails/tables/pallets and portable props across standing, prone, airborne, carried and paired states. Replace broad state exclusions with declared per-phase exceptions.

**Exit:** credible release/impact/settling with no solver explosions, joint inversions or sustained unsupported bodies; obstruction-aware recovery; deterministic outcome parity across quality tiers; continuous seeking/resync through physics checkpoints; observable bounded fallback when presentation physics exceeds budget.

### Phase 6 — Make objects, ringside and multi-person chaos enjoyable

**Owners:** combat/environment designer, physics/animation engineer. **Depends on:** Phases 2, 4 and 5.

Build an object affordance registry with grasp points, weight class, reach, material, durability, ownership, lift/throw/swing paths, break conditions and recovery. Approach and pickup must be obvious, quick and physically connected. A player should understand what Action will do before pressing it. Ensure an object cannot unexpectedly steal a clear cover or escape command.

Deliver a complete loop for each existing prop family: approach → pick up → carry/reposition → strike/block/throw/place → collision/reaction → drop/break → recovery. Light objects can be picked up and used quickly; heavy furniture requires a visible setup. Both opponents can react: interrupt pickup, contest possession, dodge, guard, disarm or use a counter. Give chairs, bins, tables, rails and pallets distinct swing, sound and impact behavior.

Add environmental wrestling setups: carry toward a valid surface, whip/drive into a corner or rail, table slam, post wrap/counter, rope rebound, climb/perch dive and interrupted landing. Destruction uses authored break points/stress thresholds and capped physical debris. Props tip, slide, roll and settle with material response; significant trajectories and collision events are authoritative.

For four fighters, add readable interference, tandem assists, pin saves and bounded pileups. Maintain stable targets and legal pair ownership. The environment should create tactical opportunities without turning every nearby touch into an unavoidable cinematic.

**Exit:** a new player can intentionally pick up, use, throw and discard an object without explanation; each object has defensible/counterable utility; no duplicate ownership, teleporting hands, obstructed cover, silent damage or unbounded debris; ordinary combat remains enjoyable without props.

### Phase 7 — Rebuild visual identity, crowd life, audio and renderer quality

**Owners:** art director, character/environment artists, animator, rendering/audio engineer. **Depends on:** the stable reference slice and motion/contact contracts.

Produce per-fighter identity and gear references, standardized rigs, skin-weight corrections, joint/contact markers, corrective shapes, expressive faces and collision-aware hair/cloth where the silhouette benefits. Preserve established likeness/costume identity. Improve material maps for skin, sweat, fabric, leather, canvas, metal and wood. Treat sportswear/material changes as separate reversible changes.

The motion coverage board spans every catalogue entry and all 23 fighters/five venues. Approve a two-body-type/one-venue slice first, then propagate with retarget cleanup and pair-fit checks. Source art, export settings, licensing/provenance, LODs and checksums belong in the asset pipeline. A real asset/animation pass is a production dependency; procedural code alone cannot supply missing anatomy or performance.

Make the crowd perceive the fight: individual attention targets, anticipation of carries/perches/weapon setups, local flinches at nearby impacts, staggered reaction waves, wrestler allegiances and short-lived emotional memory. Mix quiet observation, leaning, conversation, chanting, surprise and cooldown. Break uniform timing, silhouettes and clothing. Near spectators receive richer behavior; distant sections use aggregate state and instancing. Crowd intensity follows a readable dramatic arc, not constant cheering.

Add event-anchored blood/sweat/bruising and wound/wear progression with bounded stains and cleanup. Keep blood/reduced-motion settings. Use body/boot/cloth/mat/rope/wood/metal foley, spatial placement, occlusion where useful, a shared dynamics bus and a controlled mix. No voiceover.

Calibrate lighting, exposure, shadow contact and camera visibility. Close play needs visible hands/faces and stable orientation; dramatic cuts belong where they do not hide defense windows. Improve referee support and reactions using the same contact rules.

Modernize rendering as a separate reversible workstream: compressed texture/geometry pipeline, asset/actor/physics LOD, asynchronous loading and a TSL material parity scene. Port custom shader paths before enabling WebGPURenderer. Qualify WebGPU and its WebGL 2 backend; retain the existing renderer as a supported fallback until parity and measured benefit are established.

**Exit:** no material/identity regression; full-speed paired combat is readable; crowd observers can explain what caused a reaction; audio distinguishes hits/blocks/misses and surfaces; visual tiers preserve gameplay; no backend switch is promoted solely because it is newer.

### Phase 8 — Build a living federation and a useful improvement pipeline

**Owners:** AI/gameplay engineer, service engineer, designer. **Depends on:** stable mechanics and observable events.

Give CPU wrestlers style, perception delay, tactical beliefs, resource management and bounded memory. Use the same legal actions as humans. Learn from visible retreat/rush patterns and repeated openings, while preserving uncertain outcomes and credible mistakes. Distinguish fighter behavior through movement/choices and animation, not just altered numbers.

Keep the shared show durable and continuous. Repair obsolete-epoch scheduling using object identity; inventory historical named channels, retire alarms safely and prevent resurrection. Bound booking CPU, retries and outstanding jobs, and preserve a useful local fallback. Prepare catch-up checkpoints so restoring a tab does not stall the game. Browsers may suspend hidden rendering; the authoritative schedule advances and clients resynchronize.

Expand Fight Lab across actual formats, roster/build extremes, venues, duration bands, defensive styles and object use. Freeze holdouts, retain experiment identity, run matched comparisons, track uncertainty and inspect regression tails. Measure physical plausibility/contact quality separately from move-ID diversity. Add human feedback and actual-input recordings to the analysis corpus with deliberate privacy limits.

The continuous improvement loop is: observe a failure → save minimal seed/input/rules/context → reproduce → classify → propose a bounded change → evaluate against baseline/holdouts → human-quality review → normal release gates. Automated policy promotion is limited to approved parameter ranges, with canary and rollback. Generated source changes become reviewable branches with evidence; no self-modifying production code.

Carry forward the newly committed grip and CPU studies as regression baselines. Submission tuning must measure legal opportunities, state-entry filters and repeated decision opportunities separately from escape difficulty. The committed proposal's 24 reference actions can organize the first quality slice; its possible 96 additions are a content capacity proposal, not a release requirement or substitute for repairing existing moves.

Complete the return-to-play loop: understandable result summary, relevant drill/rematch/daily/rivalry suggestion, readable progress and useful replay. Clarify knockdowns versus pinfalls. Add versioned local saves, visible failure, export/recovery and optional guest-to-account sync. Shared competitive records require server-verified results; local practice remains clearly personal.

**Exit:** one active canonical show channel, fresh Lab health, bounded work/cost, reproducible evaluation, no protected human/ranked-rule drift, meaningful CPU counterplay and measured human willingness to play another bout.

### Phase 9 — Qualify the complete fighting game, release and observe

**Owners:** release/QA, gameplay/network/rendering engineers, art/design reviewers. **Depends on:** Phases 1–8.

Complete room durability, admission/security, metrics, save/schema migrations, moderation/retention and deployment gating described in Sections 9–11 below. Preserve active match continuity across reconnect/restart/deploy with a tested checkpoint/journal or explicit drain policy. Finish exact-source build identity, artifact manifests and migration-aware rollback.

Freeze the candidate. Run complete engine/rig/card/archive/art/room/browser checks, current and historical replay corpora, mirrored arbitration, five-press scenarios, every advertised route, physical-device/controller sessions, network impairment, visual review and prolonged spectator/room soak. Use named reference devices and measured budgets. A failed core quality gate blocks promotion.

Promote one immutable tested artifact through one controlled deployment owner. Verify the real release identity, both entry pages/assets, rooms, daily/save behavior, fresh Lab, show boundaries and optional-service fallback. Create release notes, formal version/tag/release evidence and explicit remaining nonblocking limitations. Observe the first scheduled Lab cycle and multiple show boundaries after rollout.

**Exit:** the fighting game demonstrably feels and behaves better, with zero unresolved critical input/contact/fairness failures and evidence tied to the deployed artifact. This is the entry gate for Phase 10.

### Phase 10 — Open world, after combat earns it

**Owners:** world/gameplay design, environment art, AI/network/streaming engineers. **Depends on:** Phase 9 quality and operating gates.

Start with one connected, authored federation district: venue entrances, backstage/service corridors, a yard/parking area and social gathering space connecting the existing wrestling destinations. Establish a believable place with routes, sightlines, sound zones, time-of-day lighting and activity schedules. Confirm its physical scale through an art/performance prototype rather than promising an arbitrary map size.

Retain immediate access to a good match. Players can walk to venues, encounter rivals, practice, accept bookings, watch bouts, find environmental opportunities and enter a staged street/ringside encounter. Promoters, staff, wrestlers and fans have limited roles, schedules, attention and memory. Rivalry outcomes feed later encounters; every persistent effect has an explicit scope.

Stream districts/cells, geometry, textures, audio and actors. Use spatial interest management and strict active-AI/physics budgets. Nearby agents simulate richer behavior; distant agents use schedule/aggregate state. Collision, traversal and object affordances use the already qualified combat contracts. Shared object transfers and cross-cell actor ownership require explicit handoff, leases and idempotency; no actor is simultaneously authoritative in two cells.

Keep session combat authority in bounded instances/cells. Partition persistence and public presence only when measured demand justifies it. Durable Objects can own active encounters/cells and coordinated handoffs; queues handle off-path persistence/evaluation; immutable assets and replay blobs use object storage. A world layer must not turn the 60 Hz combat loop into a global database transaction.

Build a complete first district loop: arrive → encounter/social context → booking or emergent challenge → combat → consequence/reward → return to the district. Test navigation, spawn/recovery, save migration, streaming stutter, handoffs, reconnect and exploit cases. Add world content only after this loop preserves the same input/contact/fall quality and budgets as the arena.

**Exit:** a connected place with purposeful activities and durable consequences, stable streaming and bounded multiplayer authority. Open world expansion cannot be used to conceal unfinished fighting.

## 8. Candidate implementation and ownership

The current combined repair is **0.5.1 / rules 39**, integrating PR15 through PR #24 and the later Full Contact, Breakneck, Ultra and Block Party source through 05cb6b72. It retains per-press receipts, dated motion histories, category-stable inside Punch/Kick, explicit Headbutt and Throw, symmetric contacts, 3D/prone-aware props, supported covers/lifts, crowd reactions and awaited room authority. Roughhouse direct calls, hauling, acceleration, Open Gym and arena dressing are retained. Exact published 30–38 simulation, codec and Arena modules preserve the selected historical cards; canonical 38 is latest05. Unknown unstarted invitation epochs receive a specific 409 rather than an invented version.

The current combined source is being revalidated. Its [0.5.1 record](evidence/0.5.1-validation.md) separates current checkpoint receipts from the pending final source freeze and gates. Earlier 431-test/252-bout results, failed 460-test runs, browser crashes, later focused checks and incoming release reports remain separate historical receipts. None establishes current production readiness.

| Workstream | Concrete candidate work | Verification obligation |
| --- | --- | --- |
| Input and authority | Press identity, bounded receipt ledger, recovery and inside-grip continuation, explicit Headbutt/Throw, reachable recipes, truthful refusal, neutral cancellation, symmetric arbitration and local intent inference. | Five presses in ready/recovery/grip contexts, both seats, hits/blocks/misses; all device paths; mirror fairness; released rules 1–37 snapshots, exact public 30–38 authority/codec dispatch and deliberate signature pursuit. |
| Motion and contact | Smaller readable guards, fitted supporting grips, head/trunk clearance, cover posts, anatomical limits and bounded articulated settling. | All eleven defect screenshots plus the six additional visual references; actual rig surfaces, extreme pairs, rotated cover with escape pulses, replay/seek and reduced motion. |
| Objects and presentation | Interruptible acquisition, distinct chair/bin handling, staged releases, swept projectile contact, fixture occlusion, guarded drop/set-down, deterministic settling, action-instance-aware interpolation and event-side effects. | No damage before release; one hit per projectile; block/miss/interruption; floor and obstacle contact; compact-frame boundaries. |
| Living venue and operation | Crowd anticipation and distinct event responses on top of the existing terrace and Second Wind anticipation work; neutral input lease; old scheduler retirement; fresh health; streamed request and admission budgets; explicit interrupted-room recovery. | Existing show/room behavior plus stale/no-input, old-epoch, oversized/chunked request and restart cases; measured crowd cost. |

Implementation status and exact counts belong in the candidate validation report. A module named “ragdoll” is not evidence of a full rigid-body character simulation. This candidate's constrained secondary response must be described according to what it actually does. Likewise, a local probabilistic selector is not an online-trained neural model, and bounded Fight Lab evaluation is not autonomous source-code repair.

### 8.1 Disposition of every baseline finding

“Implemented” below describes a bounded code correction and its recorded stage-specific regression coverage; it does not imply final rules 39 qualification. The pre-PR15 `cc934bf` stage passed 431 Node tests, 252 bouts and local Worker checks, while incoming PR15 has its own exact source report. The new combined source is being revalidated. Static review remains bounded; browser, normal-speed visual, physical-device and publication gates remain separate. The full baseline requirements remain visible where the delivered mechanism is partial.

The earlier `cc934bf` geometry checks covered representative then-candidate rules-30 cases; they do not qualify the newly merged rules-30 implementation or the later rules 39 combination. Historical eight-release/carry, low-throw and bin matrices remain pinned to rules 25. The separate pre-PR15 bin diagnostic repeated two original pairings/placements with legal Grab→Throw timing and nonnegative joint/radius clearance; it was not a full-mesh sweep. Five-press evidence is layered across authority, packets and seeded poses. Both normal-mouse probes recorded five inputs and alternating excursions/returns, but neither met the unchanged four-samples-per-cycle gate; browser attempts also retained crashes. Fresh guard/cover tools and new-source compatibility checks are being bound to the next freeze. The [current record](evidence/0.5.1-validation.md) links every historical attempt without treating it as new acceptance.

| Baseline IDs | Candidate disposition | What still remains |
| --- | --- | --- |
| D01–D04 | Implemented: symmetric simultaneous exchange, held-input ownership/lease, inactive-device gate and reachable category-preserving recipes. | Broader human/network fairness and device qualification. |
| D05 | Partial: structured refusals identify the tested stamina, state, queue and context failures. | A single registry for every action and every UI/authority boundary. |
| D06–D08 | Implemented: resolved inside contact side, immutable scheduler retirement and clock-relative freshness checks. | Production obsolete-object inventory and long-running operational observation. |
| D09 | Partial: comparable pose fixtures, fitted support fixes, normal-input cover/escape and released-rule parity. Eighteen static captures passed health checks; improved support and remaining occlusion/authored trunk limits are recorded. | Full-speed perceptual approval; the original images do not identify exact seeds, actions or commits. |
| D10–D11 | Implemented for the supported states: five-press continuation, inside hand/knee grammar, action-instance transitions and paired packet boundaries, checked in layered authority/packet/seeded-pose tests. Normal-input probes retain their insufficient-sampling outcomes. | End-to-end normal-input browser cycle qualification, physical input-to-visible-start timings and complete state/device coverage. |
| D12 | Historical acquisition timing is preserved in archived rules; current Roughhouse timing releases no earlier than tick 23 from acquisition. Last-tap defense and simultaneous acquisition remain explicit tests. | Human reaction and WAN fairness, measured from the displayed cue. |
| C01 | Implemented bounded press identities/receipts through capture, queued offense, mat/carry continuations and reconnect. | Full field diagnostics and a unified interaction registry. |
| C02–C03 | Partial: explicit grip grammar, directional target selection and hysteresis. | Complete shared context registry, target indicator and deliberate target override. |
| C04–C05 | Existing air branches retained and fitted profiles checked. | Unified 3D air/world collision and explicit Jump→Grab/catch contracts. |
| C06 | Second Wind paced escapes retained. | Physical dexterity/device/WAN equivalence and any hold-assisted accessibility mode. |
| C07, C09–C10 | Existing grips, counts, inside choices and corner options retained with clearer release ownership. | Deeper contested position graph, rope breaks, attacker pin pressure and complete perch/air unification. |
| C08 | Second Wind ground pickup and third-seat saves retained; paired receipt/cancellation corrected. Crossfire mounted head/body choice and the timed bridge are included in focused contact checks. | Remaining browser validation, general ground-position transitions and four-body ownership/collision coverage. |
| C11–C12 | Partial: action receipts and exact packet transitions improve visible agreement. | Shared volumetric contact descriptors, safe local anticipation and measured reconciliation. |
| C13–C14 | CPU release budgeting and resumption of its selected acquisition corrected, including full hype. The unchanged fixed Fight Lab card met its two-family mean at `cc934bf`; its corrected Node suite and 252-bout card passed. The new combined-source gate is pending. The 0.27 roster study remains evidence for that version. | Remaining browser integration, human fun/readability/rematch study and broader current-version balance sample. |
| V01–V02 | Partial: articulated secondary joints, lengths/flex limits, gravity/friction, torso exclusion and final support/contact solves. | Motorized full-body ragdoll, calibrated mass/inertia and complete contact-priority residual solver. |
| V03 | Compact resting support and existing locomotion preserved. | Full heel/toe/terrain/turn/brake loading and dynamic balance. |
| V04–V05 | Partial: staged portable props, swept target/fixture contacts, floor settling and tested standing/carry clearance. | State-complete volumetric collision and arbitrary fixture destruction; airborne paired prop cases remain excluded. |
| V06–V08 | Original costume preserved; bounded eye/hair adjustments and incoming motion profiles retained. | Reviewed topology, weights, corrective faces/grooms/cloth and a complete authored motion library. |
| V09 | Incoming sightline/camera work retained. | Full occlusion and four-body framing; screenshot crop cause remains unresolved without the original replay. |
| V10–V11 | Event-sensitive crowd and incoming official/surface response preserved; resolved effect side and object sounds added. | Broader crowd art, surface-accurate effects and complete spatial licensed/original foley mix. |
| V12–V13 | Current renderer and reduced-detail fallback retained. | Physical GPU/thermal/memory tiers and separately qualified WebGPU migration. |
| V14 | Exact sampled pose comparisons through rules 29, including the final Follow Through fixture study, plus legacy authority/packet fixtures and named static capture identity/settings. | Exhaustive asset/version visual baselines across the complete catalogue and all camera states; remaining browser and normal-speed rendered review. |
| O01–O03 | Bounded policies, scheduler identity/backoff/freshness and incoming show variation retained. | Wall-time CPU deadlines, full holdouts, resumable expensive work and suspended-browser qualification. |
| O04–O05 | Explicit interrupted-room recovery and application-level stream/admission budgets implemented. | Seamless checkpoint/journal recovery and verified account-level protection/capacity. |
| O06–O08 | Existing browser-capability identity and local progression retained. | Recoverable identity, trust/latency-aware matchmaking, durable sync and trusted daily submissions. |
| O09 | Incoming result timeline, same-seed retry and Encore goals retained; score labels preserved. | Durable history and broader derived player coaching/metrics. |
| O10–O11 | Health/compute/status visibility improved. | Full moderation/recovery workflow, retention, production SLO/cost/capacity and recovery evidence. |
| O12–O13 | Historical source manifests preserved, compatible state additions and documented recovery; a new combined freeze and integrated release checks are pending. | Final tested publication/deployment receipt, automatic full promotion gate and rehearsed code/data restoration. |
| O14 | Open; explicitly reported. | Physical phone/tablet/controller, WAN, sustained thermal, real 24-hour show and human-quality qualification. |

## 9. Measurable quality gates

These are proposed acceptance targets unless a validation report explicitly records a measurement. Preserve separate results for automated correctness, rendered evidence, physical hardware and human preference.

### Input, contact and fairness

- Five deliberate legal presses at the tested 50/100/150/250 ms cadences produce five distinct starts through the supported states. Five hits are not guaranteed: guards, misses, dodge, depletion and interruption have their own recorded outcomes. A rejected or canceled press must retain its reason.
- Guard, Dodge, explicit neutral, incapacitation and leaving the committed target's valid context terminate pending offense according to the action contract. A late input must not execute minutes later or silently target another wrestler.
- Repeated actions have distinct instance IDs and monotonic start ticks. Local play, room samples, replay and seeking agree on which instance is visible; age never blends backward into a new punch.
- Equal-time eligible attacks are evaluated from the same pre-contact state. Mirrored player order must not change the winner of a symmetric case. Ties, trades and costs have explicit rules.
- Initial responsiveness target: visible motion begins within 50 ms p95 on a stable 60 Hz local device, or 100 ms on a stable 30 Hz device, for an immediately eligible input. Measure recovery waiting and network delay separately; do not report animation wind-up as input loss.
- No NaN pose, duplicate damage, orphaned paired state, stale input ownership or physically impossible hit is acceptable in the regression corpus.

### Motion and visual review

Maintain a registry by action family and state: anticipation, loaded entry, contact, block, miss, interruption, hold, release, landing and get-up. Test all 23 fighters across five venues with targeted extreme pairings and randomized measured coverage. Include guard, Punch, Kick, Headbutt, Grab, Throw, Jump follow-ups, corner attacks, pin, mount, dragging and objects.

Use two levels of evidence. Numerical tests measure limb lengths, joint ranges, supported soles, grip residuals, collision envelopes and deterministic seeking. Rendered review examines mesh intersections, apparent weight, fingers, costume, hair, face, silhouette and camera. A 200 mm bone-to-bone metric cannot certify a convincing hand contact.

Starting engineering thresholds are 20 mm p95 supported-foot drift, approximately 30 mm grip residual, and no persistent hard penetration over 25 mm for more than two ticks. Fit these tolerances to measured rigs and contact types; soft tissue/clothing overlap is not identical to a rigid joint intersection. The final judgment must include normal-speed review. Escapes, forced reversals and result poses must pass, not only ideal move demonstrations.

### Performance and devices

Keep authority at its versioned fixed rate. Visual quality may adapt without changing collision, damage, input fairness or match outcomes. Measure a 20-minute sustained match/show session, including loading, thermal behavior and memory growth.

Proposed reference budgets: 60 fps on capable desktop/mobile with frame p95 ≤20 ms and p99 ≤33 ms; stable 30 fps on a declared lower tier with p95 ≤36 ms and p99 ≤50 ms. Include the actual device, OS, browser, resolution, quality tier and temperature context. SwiftShader timings do not certify GPU performance.

Cover keyboard/mouse, phone single/multiple touch, tablet orientations, connected controllers, disconnect/reconnect, remapping, keyboard focus, dialogs, browser blur/visibility and app switching. Automated Chromium emulation is useful evidence for layout and input dispatch; it is not a physical iPhone, iPad, Android or Safari test.

Network cases should cover 0/60/120/200 ms added delay, jitter, packet interruption, abrupt disconnect, reconnect and an actual Worker restart. Record input-to-receipt, input-to-visible-start, reconciliation error, bytes per second and result consistency. Bound action histories and transmit deltas so observability does not create excessive mobile traffic.

### Liveness and fun

Run a 24-hour unattended show test with multiple rollover boundaries, stale generation, transient failure and a rules upgrade. Only canonical scheduler objects may schedule future work. Repeating a viable tactic should affect observed opponent behavior without granting it access to private pending button presses.

Use a blinded A/B play session with at least 12 people as an initial directional study, not a statistical guarantee. Proposed goals: at least 10 learn the basic loop unaided, at least 8 prefer the candidate's combat, and no participant encounters an unresponsive-button, unreadable-pin or unrecoverable room failure. Record why players stop, whether they voluntarily rematch and which moves they repeat. Do not optimize synthetic variety at the expense of player agency.

## 10. Infrastructure and release sequence

1. **Refresh the repository.** Pin main, enumerate open PRs and active branch deltas, and incorporate concurrent changes semantically. Keep separate historical rule fixtures. The local snapshot root commit is not a substitute for the real GitHub ancestry.
2. **Integrate a candidate.** Preserve originals and archive provenance; do not publish absent historical media as deletions. Retain explicit file ownership while developing and review all overlap resolutions.
3. **Run exact-source checks.** Node behavior/rig tests, seeded match card, art/archive verification, production build, Worker dry-run, room integration and focused real-page browser scenarios. Expand a test only to resolve a concrete risk. Record command, source identity, environment and result.
4. **Review visible defects.** Inspect all eleven defect cases, the six visual-reference targets and the real five-Punch sequence at normal speed. Keep screenshots local. Retain textual measurements, fixture descriptions and replay identities in the repository.
5. **Publish the concrete payload.** Source, tests, documentation and text validation reports only, to mbarbine/plathorm-FRWF-2. Open a PR, inspect checks against its exact head, and merge only the tested candidate. The user has explicitly authorized this destination and Cloudflare integration.
6. **Verify deployment separately.** Compare the merged commit, Workers Builds receipt, Worker version and public release metadata where accessible. Check both game and ringside entry bundles plus rooms, show rollover and fresh Lab. If an environment blocks a destination, state that limitation; do not describe a build receipt as a live playtest.
7. **Observe and recover.** Watch exact-version errors and service freshness. Roll back to a recorded good Worker for code regressions; use the documented data recovery procedure for state/schema incidents. Do not silently alter billing, global WAF, credentials or disabled CI settings.

Both retained workflow artifact uploads are restricted to `.txt`, `.log`, `.json` and `.md` files, with YAML validation recorded for the corrected freeze. Gameplay screenshots stay local. This does not enable repository Actions or count as a completed CI run.

Use additive schema changes and compatible readers. Cloudflare code rollback does not reverse Durable Object storage changes. Old scheduler epochs should retire by canonical identity even if a prior upgrade already overwrote their stored rules. An expired input lease must use server receive time, not a client clock. A room that lost its in-memory bout must either recover from a verified checkpoint/journal or explicitly report interruption; recreating the fight under the old invitation is unacceptable.

Measure cost per match-minute, channel-day, Lab evaluation and concurrent viewer. Active 60 Hz objects do not benefit from idle WebSocket hibernation while their timers keep them awake. Bound expensive requests before object allocation, cap streamed bodies and preserve legitimate reconnect. Keep cloud inference and evaluation away from the frame-critical input loop. [Cloudflare WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) · [Alarm behavior](https://developers.cloudflare.com/durable-objects/api/alarms/) · [Rollback scope](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## 11. Remaining production dependencies

The current browser engine, archived rigs and custom shaders support useful improvements, but they do not remove the work of producing reviewed topology, skin weights, corrective shapes, groom/costume assets, animation coverage and foley. Asset provenance and licensing remain required. Reuse and procedural fitting should improve quality where measured; they must not be presented as equivalent to a fully authored animation library.

A full active ragdoll requires articulated collision bodies, joint limits/motors, controlled animation-to-physics transitions, contact/friction, mass/inertia calibration, recovery and deterministic authority strategy. The immediate bounded secondary solver is an intermediate step. If a physics engine is adopted, preserve initialization order/version and keep nondeterministic visual motion out of match outcomes until cross-runtime replay is qualified. [Rapier determinism guidance](https://rapier.rs/docs/user_guides/javascript/determinism/)

WebGPU is a separate migration with visual parity and fallback gates. Current onBeforeCompile/ShaderMaterial custom work requires equivalent node/TSL materials; changing the renderer import alone is insufficient. Keep the existing renderer while repairing visible contact and input unless measurements justify the migration. [Three.js WebGPU migration guidance](https://threejs.org/manual/pages/webgpurenderer)

Physical-device testing, WAN tests, prolonged production observation and human preference remain external evidence requirements. They cannot be manufactured from unit-test counts. Phase 10 starts only once the fighting game meets the agreed quality standard; its district, streaming, persistence and encounter work remains a distinct future implementation milestone.

## Sources and reproducibility

Pinned links below describe the reviewed 0.26 baseline; the concurrent [0.27 source](https://github.com/mbarbine/plathorm-FRWF-2/tree/f4f04a333f816de916649e7753fb9e8eb3c007fb), [0.28 source](https://github.com/mbarbine/plathorm-FRWF-2/tree/cb4ee59ab0f7ca9085198d5eabfd05776489f644), [0.29 Crossfire source](https://github.com/mbarbine/plathorm-FRWF-2/tree/163d40fd231f529bae7048153aae6385f1d0ee43) and [0.30 Follow Through source](https://github.com/mbarbine/plathorm-FRWF-2/tree/9a759a243e1d7856172c68eeb342637c0f03ab57) are retained. The incoming [0.31 source record](evidence/0.31.0-validation.md) is preserved exactly. The [historical 0.39 repair record](evidence/0.39.0-validation.md), [current 0.5.1 qualification](evidence/0.5.1-validation.md), [latest source reconciliation](051-source-reconciliation.md) and [PR15 reconciliation](pr15-reconciliation.md) distinguish earlier measurements from pending new integration. User-provided screenshots are referenced by timestamp above and are intentionally not reproduced.

[S1]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/README.md
[S2]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/actors.js
[S3]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/simulation.js
[S4]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/input.js
[S5]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/ringside.js
[S6]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/edge/fight-lab.js
[S7]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/breakaway.js
[S8]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/fight-sense.js
[S9]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/ensemble.js
[S10]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/athlete.js
[S11]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/arena.js
[S12]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/daily.js
[S13]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/edge/worker.js
[S14]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/cloudflare-deploy.sh
[S15]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/card-lab.js
[S16]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/docs/branch-review.md
[S17]: https://github.com/mbarbine/plathorm-FRWF-2/blob/4dad2bb42690943c1e8320267ed1ed0a1fb58870/src/broadcast.js



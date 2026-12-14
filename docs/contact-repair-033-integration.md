# Contact Repair 0.33 — integration and release contract

**Archived proposal from [PR 19](https://github.com/mbarbine/plathorm-FRWF-2/pull/19).** The merge added this checklist. For delivered behavior see [Breakneck](breakneck.md) and [the branch review](branch-review.md). The proposed gates below remain a historical record and do not certify visual approval.

## Why this change is needed

The user supplied eleven screenshots showing unsupported lifts, intersecting guards and covers, rigid releases, implausible stances, flat hair and repetitive spectators. They also reported that five physical Punch presses can look like a single strike. The required outcome is readable, responsive close wrestling combat: inputs, animation, contact, reactions and recovery must agree.

PR16 First Bell merged while this work was being qualified. The current baseline is **42152da6f77de0442554c8d50f4efe0c04cd6eb9**, tree **56896815c7e5f0f8ef80370560677b67c6f4fc35**, publishing **0.32.1 / rules31**. Its 51 changed text files were retrieved and verified against their Git blob bytes. Its Cloudflare check reported Worker **182a2064-d702-42b1-999c-e423dfcae50a**. That receipt belongs to First Bell. PR17 and PR18 subsequently added named move shortcuts and presentation work, then fixed a duplicate HUD declaration. Those newer changes are included in the reconciliation; their deployment is a separate observation.

The integrated repair will use **0.33.0 / rules32**. Exact published rules30 and rules31 authority, packet formats, presentation and contextual guidance remain separately dispatched. A previous local candidate also called itself 0.32/rules31; its test results are historical and do not qualify this integration.

## Individual screenshot obligations

| Screenshot, December 13 | Observed defect | Implementation and acceptance requirement |
| --- | --- | --- |
| 1:18:07 PM | Wide crouched guard, mirrored hands, repetitive spectators | Compact stance, readable face and hands, independent spectator attention and reactions; review both leads at normal speed. |
| 1:18:10 PM | Receiver projects beyond the carrier's base | Establish load-bearing hips/feet and separate torso/leg grips; inspect the complete lift. |
| 1:18:16 PM | Horizontal plank-like release and cropped head | Articulated release, floor support and complete framing; retain the authored torso limitation explicitly. |
| 1:18:21 PM | Carrier crown enters receiver torso; merged forearms | Solve head/trunk clearance before hand targets; inspect actual surfaces through gather and release. |
| 1:18:33 PM | Wide guard, flat hair sheet, claw-like fingers | Separate neutral guard from stride, improve hand closure and constrained hair silhouette while preserving identity. |
| 1:18:35 PM | Lift appears supported mainly at knees | Apply shared support constraints to tested families and both heavy/light roles; distinguish untested families. |
| 1:18:39 PM | Crowded wrists, knees and boots | Preserve combat range while enforcing joint and contact limits; numerical landmarks do not establish full mesh clearance. |
| 1:18:41 PM | Seated receiver obscures the carrier's head | Correct seat height, leg spread and hand support; review steering, escapes and face/hair occlusion. |
| 1:18:49 PM | Pin hook, posting arm, head and hair tangle | Separate hook and floor posts, retain pressure through genuine kick-out effort, inspect entry/count/bridge/exit. |
| 1:19:02 PM | Exaggerated lunge and weak close materials | Separate resting stance and locomotion, preserve footing, improve bounded material/contact shading. |
| 1:19:15 PM | Deep unsupported clinch and embedded hands | Defined support grips, bounded elbows/wrists, inside hand/knee strikes, explicit Headbutt exit, pivot, release and escape. |

Earlier bin/boot penetration, stale guard-through-hit and overhead pin images remain required regressions. The supplied screenshots stay local and will not be uploaded.

## Ordered execution

1. **Preserve concurrent work.** Reconcile every PR16 file against the exact PR15 baseline and the existing repair. Retain First Bell's compact strikes, ten-press capture, selectable disciplines, flying catches, mounted combinations, drills and timings.
2. **Keep input intent accountable.** Preserve press IDs and terminal receipts through standing, grip, landing and mounted queues. Ten captured presses and nine pending standing attacks must remain bounded. Guard cancellation, interruption, target changes and insufficient stamina have explicit outcomes. A started attack need not land.
3. **Unify selection and commitment.** Punch and Kick remain hand/leg attacks in ordinary exchanges and owned ties; Action/Throw controls release. CPU choices must preview the legal command actually committed and its cost. Weighted assistance uses visible state and authored priors; it does not inspect hidden queued inputs or force a winner.
4. **Integrate motion and contact.** Retain action instances and dated transitions, fair same-tick contacts, supported lifts, covers, final joint constraints, object sweeps and secondary limb response. Add the incoming aerial and mounted continuations without dropping input ownership or reviving stale poses.
5. **Preserve released play.** Archive public30/31 bytes and dispatch their simulation, codec, rendering and guidance correctly. New rooms and ranked tickets carry rules32. Unstarted invitations whose historical rules cannot be established must return a clear recreate message rather than run the wrong authority.
6. **Qualify one frozen source.** Run the full Node/card suite, actual-rig contact checks, independent legacy fixtures, build/Worker dry run, real local room tests, browser controls and visible input checks. Record exact source, configuration, passes and failures. No thresholds, seeds or sampling requirements are lowered to obtain a pass.
7. **Publish and observe.** Keep the PR draft while qualification is incomplete. Inspect any Cloudflare preview separately. Merge only after the required checks pass; then verify the merged commit, deployment receipt and live behavior independently.

## Current evidence boundary

The earlier combined source's full Node run had **457 passes and three failures out of 460 tests**. Two pursuit-trace failures were subsequently corrected and their original assertions passed. A four-test ranked-epoch migration fix and four-test actual-command CPU preview correction were also made. The fixed Fight Lab card still measured **1.88** mean landed throw families against an unchanged **2.0** requirement before First Bell integration.

Two isolated renderer-migration attempts were killed during the initial old-rules load. Neither reached the old/new/old handoffs. Target-killed events coincided with increasing global OOM counters; that supports a resource-pressure explanation without proving the exact process limit. These are failed or unqualified checks, not browser passes.

The new rules32 integration requires its own complete results. A preview build is not production acceptance. The current GitHub workflows report active, but the previous observed jobs failed before running steps; branch protection was not enforcing required checks. No administration or billing settings are changed by this work.

## Explicit remaining scope

This repair does not claim a full active ragdoll, complete skin/cloth/hair collision, production-quality character topology or a finished animation library. Physical phones/tablets/controllers, Safari, real GPU/thermal budgets, WAN impairment, long-duration production operation and human enjoyment still require separate evidence. The broader ten-phase program remains in [the repair plan](combat-repair-plan.md), with open world in Phase10 after combat qualification. No voiceover is included.

This initial draft commit establishes the integration contract and version reservation. Runtime changes and final validation receipts will follow on the same branch.

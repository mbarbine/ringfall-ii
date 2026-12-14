# What reached Ringfall II

**Contact Repair · 0.5.1 · rules 39**

## Current source and concurrency boundary

| Source | Role in 0.5.1 |
| --- | --- |
| [Block Party `05cb6b72`](https://github.com/mbarbine/plathorm-FRWF-2/commit/05cb6b72ca224acf25be5a36b9a68ca2b68337c7) | Frozen rules 38 replay and room compatibility reference |
| [Main through `75a5a692`](https://github.com/mbarbine/plathorm-FRWF-2/commit/75a5a69279adc0535ffa30df0b7cf814a897bfd6) | [Changes after Block Party](https://github.com/mbarbine/plathorm-FRWF-2/compare/05cb6b72ca224acf25be5a36b9a68ca2b68337c7...75a5a69279adc0535ffa30df0b7cf814a897bfd6) to first inputs, replay links, sound, controller feedback, hair, crowd and resource cleanup |
| Contact Repair `d9b9a70` plus the separately captured room edits | Rules 39 simulation, per-press receipts, supported contact, room protocol, Worker and historical dispatch |

Main had already adapted GPU cleanup, hair clearance, crowd and controller focus work from `a1b5837`, `31f7942` and `d9b9a70`. Its later changes cover interrupted loads, returning to the desk, moving hair ribbons and the first touch during entrances. The 0.5.0 tag stays fixed.

The separate session remained on `d9b9a706abd840a72833e235ed12c3e7fbeeb91c` at capture. Two additional inputs came from its working copy. The SHA-256 values below identify the inputs before integration.

| File | SHA-256 |
| --- | --- |
| `edge/worker.js` | `d073fabc6411ec6e697f8396847bdea99a21a405c9f01cd6feaa779b3148be1d` |
| `src/broadcast.js` | `ad157618b81e1fa5cc2d27452dcb9ebf8b8eab1bffd4517a7bfe4a0f37996f03` |

Integration took place in a separate working directory. Keep that session intact. Before publishing, compare the proposed parent with the live main head and reconcile any newer commits. Publish from the repository’s real history. The local reconstruction commits are for comparison only.

## Overlapping edits

| Area | Resolution |
| --- | --- |
| `src/athlete.js`, `src/closeup.js` | Keep fitted bodies, hair clearance and moving shadows together with the revised material, face and wear work. |
| `src/cinema.js`, `src/ringside.js` | Retain subject-aware focus, recoil and audience cues. Release private render targets and temporary geometry on replacement. |
| `src/input.js`, `src/main.js` | Retain press identity from the entrance through the first simulation tick. Preserve controller polling, held-input cancellation and manual movement. |
| `tests/gamepad-input.test.js`, `tests/presentation-lifecycle.test.js` | Retain both sets of coverage, including transient controller edges, seeking and disposal. |

The integration also reconciled the browser harness and current guides. GitHub showed 27 branches and zero open PRs at the pre-publication review. All 26 other branch tips had zero commits ahead of `75a5a692`. The branch inventory excludes uncommitted working copies.

## Historical compatibility baseline

Block Party **0.5.0 / rules 38** at `05cb6b72` was committed at **8:23:53 PM EST on December 13 / 01:23:53 UTC on December 14**, tree `40a31a0c8ddb42713fab284d74dcc25e452590b2`. The [Breakneck-to-Block Party reconciliation](051-source-reconciliation.md) covers five commits and 64 changed paths. Its 342 text files, totaling 3,962,075 bytes, matched their Git blobs.

Public rules 30–38 use their archived simulation, packet codec, control guidance and Arena dependencies. The [rules 38 archive](../src/legacy/rules38/manifest.json) covers **145 files / 1,241,553 bytes**, with source SHA-256 `841ee0eab19d41232973b0fa032c9627e2270c22b2bee9b8c12e521e9f76d570`. It reproduces **`05cb6b72`**. [Breakneck `316e4aa3`](https://github.com/mbarbine/plathorm-FRWF-2/commit/316e4aa34096ea84a584797c0cbc6200548fd65c) and later main also used rules 38, so the rules number alone cannot establish exact replay equivalence.

The earlier inventory recorded main at `05cb6b72`, **27 branches and zero open PRs**. The `contact-timing-051` branch at `a8f32366`, dated December 12, contains actor head-clearance and test work already present in the current source. This inventory does not establish that every branch tip is an ancestor of main. The [upstream branch review at the pinned source](https://github.com/mbarbine/plathorm-FRWF-2/blob/05cb6b72ca224acf25be5a36b9a68ca2b68337c7/docs/branch-review.md) separately reports 26 non-main branches with zero commits ahead during its own 0.5.0 review; that remains an upstream dated observation. Its Ultra and Breakneck release work is retained. No branch was removed, reset or force-pushed.

## Qualification and deployment boundary

The earlier compatibility checkpoint passed **70/70 tests in 12.092 seconds** for public rules 30–38, room migration and ranked matching. A separate replay check covered rules 1–37. The first rules 38 run exposed a missing observer wrapper, and the failed log was retained after the correction. See the [0.5.1 validation record](evidence/0.5.1-validation.md) for results and gaps on the combined revision.

The deployment receipt below belongs to **Block Party 0.5.0 at `05cb6b72`**. [Cloudflare check 151327877170](https://github.com/mbarbine/plathorm-FRWF-2/runs/151327877170) completed successfully at **8:25:29 PM EST on December 13 / 01:25:29 UTC on December 14**. It identifies [build `5aab160f-61d3-4cca-86d9-c9cf8c50af8d`](https://dash.cloudflare.com/f1ac50e4b31352abecc790ae1cde443a/workers/services/view/plathorm-frwf-2/production/builds/5aab160f-61d3-4cca-86d9-c9cf8c50af8d) and Worker version `5f0c461a-685f-413d-8023-03ee1b38e2ab`. This verifies the upstream build receipt. No live release/API response was read as part of this receipt, and it does not establish a 0.5.1 deployment.

The earlier **Breakneck `316e4aa3`** [Cloudflare check 151304848309](https://github.com/mbarbine/plathorm-FRWF-2/runs/151304848309), completed at **7:21:45 PM EST on December 13 / 00:21:45 UTC on December 14**, remains historical. It identifies Worker `ba4fc63f-4a20-4afb-a860-9f77d20b3fd2` and build `73461e14-6386-4af7-b044-c01194afd5c0`.

The existing GitHub acceptance and production configurations must run against the final candidate identity. The earlier run failures and active workflow observations below remain scoped to their recorded commits. An upstream historical statement that Actions were disabled is not treated as a current administrative fact. This pass changes no workflow administration, billing, branch protection or Cloudflare settings.

## Historical 0.39 inventory

The following inventory is retained from the earlier Full Contact integration. Its candidate versions, source IDs, CI results and deployment receipts describe that earlier checkpoint and are superseded by the pinned source above.


**Pinned source inventory · 13 December 2026 · candidate 0.39.0 / rules 38**

## Current inventory

The latest verified main source is **Full Contact 0.38.0 / rules 37**, committed directly as [8c8a608d0cba067fedf053777ce4ca9648055940](https://github.com/mbarbine/plathorm-FRWF-2/commit/8c8a608d0cba067fedf053777ce4ca9648055940) at **6:52:08 PM EST / 23:52:08 UTC**, tree `695d4e3963e39019262a9a5c9ddf1b831ab61f68`. Its 27 changed text files and all 313 staged text files match the exact Git blobs. The preceding PRs 21–24 published rules 33–36 and remain separately preserved.

Its parent is [d5bce57c](https://github.com/mbarbine/plathorm-FRWF-2/commit/d5bce57c72e7736ce2ae8ca83a5eabf2012c70d7), the [PR 19](https://github.com/mbarbine/plathorm-FRWF-2/pull/19) merge at **6:47:26 PM EST / 23:47:26 UTC**. That merge added only `docs/contact-repair-033-integration.md` and left Breakfall 0.37.0 / rules 36 unchanged. The inventory after that plan-only merge returned **27 branches and zero open PRs**. Those counts were not re-queried after the Full Contact direct commit; no later ancestry result or PR number is inferred.

The combined repair is **0.39.0 / rules 38** and requires a new implementation PR. Public rules 30–37 keep their exact authority, codec, control and Arena graphs. The [PR 21–24 and Full Contact reconciliation](pr21-pr24-reconciliation.md) accounts for all 141 successive changed-file rows; [PR 16–20 dispositions](pr16-pr18-reconciliation.md) retain the earlier dated inventory.

The archive/room checkpoint `a4870139a89b90a08374ee7356bd098dad9f8d75` passed **49 focused checks** against the integration working tree. This is scoped migration evidence, not a final release qualification. The [0.39 validation record](evidence/0.39.0-validation.md) owns the final source identity, complete gates and limitations. Publication must repeat the expected-head check and preserve intervening work and remote-only assets.

## Current CI boundary

At the earlier **6:03:29 PM EST / 23:03:29 UTC** workflow read, [Game acceptance](https://api.github.com/repos/mbarbine/plathorm-FRWF-2/actions/workflows/verify.yml) and [Live federation](https://api.github.com/repos/mbarbine/plathorm-FRWF-2/actions/workflows/production.yml) both reported **active**. A subsequent observation returned **no Actions runs for runtime commit `afa4475d`**. Actions execution for the later `8c8a608d` source has not been established by this read. No successful candidate Actions gate or current failure annotation is claimed.

The earlier [Game acceptance run 49145266626](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/49145266626), on `88f5404c`, failed its verify job and all three browser shards before any step ran; each reported `runner_id: 0`. That is evidence of an earlier execution failure. It does not establish disabled workflows or a particular billing, account or runner-service cause. The annotation endpoint was unavailable, so no annotation text is inferred.

The earlier [main branch response](https://api.github.com/repos/mbarbine/plathorm-FRWF-2/branches/main) reported `protected: false`. Protection and required-context enforcement were not freshly established for the latest main identity. No workflow administration, billing or protection setting was changed.

The candidate [Game acceptance configuration](../.github/workflows/verify.yml) specifies Node 24, dependency installation, art/archive verification, the Node suite, contact/legacy checks and room integration, plus three Playwright shards. [Live federation](../.github/workflows/production.yml) specifies rollout-aware public API verification and live browser checks. Failure artifacts are restricted to text. The YAML defines required work; it is not an execution receipt.

## Current deployment boundary

The latest observed successful [Cloudflare check 151287487834](https://github.com/mbarbine/plathorm-FRWF-2/runs/151287487834) completed at **6:30:21 PM EST / 23:30:21 UTC** for Breakfall runtime `afa4475d`. It identifies Worker version **`0f69ee47-8bbf-4875-b619-14ed4946541b`** and [build 148d006c](https://dash.cloudflare.com/f1ac50e4b31352abecc790ae1cde443a/workers/services/view/plathorm-frwf-2/production/builds/148d006c-3ba2-4974-86d1-fa96d2dcad0a). This is a deployment receipt for published **0.37.0 / rules 36**. This review has no receipt for later Full Contact `8c8a608d` or the 0.39 repair and does not infer failure or success for either.

Earlier draft publication triggered a Cloudflare preview build. PR 19’s [preview check 151275083010](https://github.com/mbarbine/plathorm-FRWF-2/runs/151275083010) succeeded at **5:53:18 PM EST / 22:53:18 UTC** on documentation-only head `1d62a167`. The [bot comment](https://github.com/mbarbine/plathorm-FRWF-2/pull/19#issuecomment-7682044254) exposed [a preview URL](https://299b152d-plathorm-frwf-2.phear.workers.dev) for deployment `299b152d-ee0e-46f4-839d-82f002d41e07`; that URL was not visited or qualified. Its embedded metadata and displayed URL disagreed about availability. That old preview is not a current candidate receipt.

A new implementation draft needs its own exact-head preview build and URL. Keep it unmerged with auto-merge off until final candidate gates are resolved, and disclose unresolved gates in the draft. The checked repository files and receipts do not expose every Cloudflare administrative branch filter. This review changed no deployment settings and performed no deployment.

## Historical review record

The following sections retain their original dates, source identities, branch counts and candidate version labels. They describe earlier stages and do not override the pinned 0.39 candidate or latest published 0.38 source above.

## Contact Repair integration refresh

During the earlier verification, [PR 10](https://github.com/mbarbine/plathorm-FRWF-2/pull/10) merged Second Wind 0.27.0 / rules 26 at [f4f04a33](https://github.com/mbarbine/plathorm-FRWF-2/commit/f4f04a333f816de916649e7753fb9e8eb3c007fb), December 13 at 2:18:33 PM EST. That refresh found no open PRs. All 77 changed files were fetched and checked against Git blob hashes, preserving its gameplay, evidence, tooling and Cloudflare preview configuration.

The next refresh incorporates [PR 11 — Aftershock](https://github.com/mbarbine/plathorm-FRWF-2/pull/11), reviewed at head `41994d0`, with all 23 changed files verified. Its 0.28.0 / rules 27 behavior and [validation record](evidence/0.28.0-validation.md) remain intact. The history-only reconciliation below is preserved; no older source snapshot replaces the newer work.

[PR 12 — Crossfire](https://github.com/mbarbine/plathorm-FRWF-2/pull/12) then merged as [163d40fd](https://github.com/mbarbine/plathorm-FRWF-2/commit/163d40fd231f529bae7048153aae6385f1d0ee43), tree `f9690eb1b76311e60fb502143ce8e72627d2c768`; all 38 changed files were fetched and hash-verified. Crossfire owns published 0.29.0 / rules 28, and its [validation record](evidence/0.29.0-validation.md) remains unchanged.

[PR 13 — Follow Through](https://github.com/mbarbine/plathorm-FRWF-2/pull/13) merged as [9a759a24](https://github.com/mbarbine/plathorm-FRWF-2/commit/9a759a243e1d7856172c68eeb342637c0f03ab57) at 3:28:44 PM EST. Its reviewed head `3fe21666388d04bf28a9b009de7dc809aecca1c4` shares the merge tree `b2b8795f98dca6775e7cf97b3631cc46398a0c3f`; all 27 changed files were fetched and hash-verified. Follow Through owns 0.30.0 / rules 29. At that stage the unpublished repair used **0.31.0 / rules 30**, preserving the incoming release notes and exact [0.30 validation record](evidence/0.30.0-validation.md). Its earlier results now remain in the [pre-PR15 historical report](evidence/0.31.0-pre-pr15-cc934bf-validation.md).

[PR 14](https://github.com/mbarbine/plathorm-FRWF-2/pull/14) merged **the plan only** at 3:45:21 PM EST, advancing main to [06777d1f](https://github.com/mbarbine/plathorm-FRWF-2/commit/06777d1f57343d623fadb1820f8851f7d6cd94cc), tree `f7087c7b17be3ce0b9fe6447ba5ec981e931e6dd`. It adds the 608-line repair plan and no runtime changes. That plan-only merge retained Follow Through 0.30.0 / rules 29; it did not publish either repair implementation.

## PR15 source refresh and new combined candidate

[PR15](https://github.com/mbarbine/plathorm-FRWF-2/pull/15) merged on December 13 at 4:40:11 PM EST as [d1a428f7](https://github.com/mbarbine/plathorm-FRWF-2/commit/d1a428f7b584645a2741faa5253c44ddc3086dda). Reviewed runtime `a35ce1e` and documentation-only head `708faa4` contain 47 changed files, all verified by Git blob and UTF-8 size. The resulting 281-file text snapshot has zero mismatches. Incoming **0.31.0 / rules 30** owns its source contract; the combined repair moves to **0.32.0 / rules 31** and requires a new PR on latest main.

[The all-file reconciliation](pr15-reconciliation.md) records unique work, alternate semantics and selected contracts. Published rules-30 authority, compact codec and Arena dependencies remain exact under historical dispatch. [The incoming evidence](evidence/0.31.0-validation.md) is unchanged; [the pre-PR15 report and manifest](evidence/0.31.0-pr15-attribution.md) remain separate. [Current acceptance](evidence/0.32.0-validation.md) is pending a new freeze and revalidation. No source merge alone is called a production deployment.

## Follow Through integration

GitHub merged [PR 12](https://github.com/mbarbine/plathorm-FRWF-2/pull/12) at [163d40fd](https://github.com/mbarbine/plathorm-FRWF-2/commit/163d40fd231f529bae7048153aae6385f1d0ee43). All 14 other heads had zero commits ahead and all 12 pull requests were merged. Follow Through builds on the exact merged tree. The live release endpoint reported Crossfire 0.29.0, rules 28 and Cloudflare version `420b2971-be4a-448b-807f-34ddf329b3ff`.

## Crossfire integration

At [cb4ee59a](https://github.com/mbarbine/plathorm-FRWF-2/commit/cb4ee59ab0f7ca9085198d5eabfd05776489f644) all 13 other remote heads returned zero commits ahead of main, including the former contact-timing exception. GitHub recorded [PR 11](https://github.com/mbarbine/plathorm-FRWF-2/pull/11) and all ten earlier PRs as merged. Crossfire starts directly from that tree. The branch names remain available.

## Aftershock integration

All ten PRs were merged at [f4f04a33](https://github.com/mbarbine/plathorm-FRWF-2/commit/f4f04a333f816de916649e7753fb9e8eb3c007fb). Of 13 heads including main, 11 other heads were ancestors. The exception was contact-timing-051 at a8f32366, two commits ahead of its common ancestor and 52 behind main. The older timing work is covered by the changes described below. [History reconciliation](https://github.com/mbarbine/plathorm-FRWF-2/commit/8e6f2e64fdd1849a8e71f85cd85ef2c41de3fcd5) retains the entire main tree. GitHub compared it to main with zero changed files. No branch was force-pushed or removed.

## Integration review for Second Wind

The reviewed [main revision](https://github.com/mbarbine/plathorm-FRWF-2/commit/4dad2bb42690943c1e8320267ed1ed0a1fb58870) includes [PR 9](https://github.com/mbarbine/plathorm-FRWF-2/pull/9). The pre-integration scan found twelve branch heads and zero open PRs. The previously reviewed alternate history below still supplied no missing implementation. The 0.26.0 build already contained the scoreboards, direct Cloudflare wrapper, recovered roster, tap queue and rehearsal routes. The new work extends those paths. No branch was deleted, rewritten or transplanted. Earlier notes described Actions as disabled; the current endpoint and execution observations above supersede that blanket status claim.

One change arrived during the review. [441f0ef4](https://github.com/mbarbine/plathorm-FRWF-2/commit/441f0ef4ff83c1a49804e2e544f3bd296bef642f) moves PostCSS from 8.5.34 to 8.5.35 in the pnpm lockfile, matching the npm lockfile and installed version. That commit is the new release parent. Its file is retained byte for byte.

## Earlier review for Breakaway

**Base · [main at 865e93bc](https://github.com/mbarbine/plathorm-FRWF-2/commit/865e93bc765072eff39ed38477cc478ae14c7976) · 0.25.0 · rules 24**

All seven release PRs were merged. Before opening the documentation branch, the repository had ten branch heads including main and no open PRs. Eight non-main tips are ancestors of the base. The remaining tip contains two commits whose behavior was integrated separately. No unique gameplay change was found to transplant. No source branches were deleted or rewritten.

[Current roadmap](../ROADMAP.md) · [Detailed proposal](next-phase.md) · [Release record](evidence/0.25.0-validation.md)

## Earlier execution refresh against 0.26.0

The active source baseline advanced to [PR 9 / 4dad2bb4](https://github.com/mbarbine/plathorm-FRWF-2/commit/4dad2bb42690943c1e8320267ed1ed0a1fb58870), then [441f0ef4](https://github.com/mbarbine/plathorm-FRWF-2/commit/441f0ef4ff83c1a49804e2e544f3bd296bef642f). The latter changes only the pnpm PostCSS lock entry. Its bytes and the complete 44-file PR 9 delta were verified against Git blob hashes and retained in the candidate. No open PRs were present at the refresh. Twelve branch heads included main; ten non-main heads were ancestors. `contact-timing-051` remained two commits ahead and 48 behind, with the same already-reconciled 0.5-era changes below. No additional source port was identified.

The [execution plan](combat-repair-plan.md#22-branch-inventory) contains the refreshed per-branch counts. The tables below are historical, explicitly pinned to their older base. Recheck refs immediately before candidate publication; do not publish a snapshot that replaces concurrent main changes. No historical topic branch is deleted or reset by this repair.

## Follow-up before 0.26.0

[PR 8](https://github.com/mbarbine/plathorm-FRWF-2/pull/8) merged the documentation, prior-release studies and proposal at [88f5404c](https://github.com/mbarbine/plathorm-FRWF-2/commit/88f5404cb1386eef96a78089bf2e2d3b91e5eca6). The follow-up inventory counted eleven heads including main and the merged documentation branch. No pull requests were open. The source dispositions below still apply. Actions jobs at that commit failed before runner steps; both workflow records now report active, as distinguished above. Independent Workers Builds supplies its own deployment receipts and does not replace acceptance evidence.

## Branch disposition

Ahead and behind count commits against the pinned base. A zero in the ahead column means that the branch tip is already included. It does not certify every feature or test.

| Branch | Head | Ahead / behind | Where the work landed |
| --- | --- | --- | --- |
| `fight-night-05` | `69dce734` | 0 / 44 | Early fight cues and live checks, included before 0.5.0 |
| [contact-timing-051](https://github.com/mbarbine/plathorm-FRWF-2/compare/865e93bc765072eff39ed38477cc478ae14c7976...a8f32366e00048f2dbb96b2098eeab16bccdf0c7) | `a8f32366` | 2 / 43 | Reconciled below. Retain its history, skip the stale version change |
| `combat/step-outside-020` | `0410fa40` | 0 / 15 | [PR 1](https://github.com/mbarbine/plathorm-FRWF-2/pull/1) · `c297f848` · evasion and counters |
| `upgrade/ground-show-021` | `72032906` | 0 / 12 | [PR 2](https://github.com/mbarbine/plathorm-FRWF-2/pull/2) · `bb8b3020` · mat play, show scheduler, bounded policy evaluation and running contacts |
| `upgrade/combat-response-022` | `12f09f03` | 0 / 10 | [PR 4](https://github.com/mbarbine/plathorm-FRWF-2/pull/4) · `be80bc6e` · integrated into Ringside, then main through PR 3 |
| `upgrade/ringside-023` | `b9473e30` | 0 / 7 | [PR 3](https://github.com/mbarbine/plathorm-FRWF-2/pull/3) · `895ad17d` · style selection, grip fit, crowd, official, light and head clearance |
| `fix/turnbuckle-cover-0231` | `192540e9` | 0 / 5 | [PR 5](https://github.com/mbarbine/plathorm-FRWF-2/pull/5) · `83377643` · corner lesson prioritizes Cover after a splash |
| `upgrade/inside-track-024` | `fde782e1` | 0 / 3 | [PR 6](https://github.com/mbarbine/plathorm-FRWF-2/pull/6) · `8df38531` · close chains, counters, scoring, daily goals, release script |
| `upgrade/breakaway-025` | `9d64ff43` | 0 / 1 | [PR 7](https://github.com/mbarbine/plathorm-FRWF-2/pull/7) · `865e93bc` · jump, sprint and recovery profiles, struggle meter, fitted kit and wear |

The merge order matters. PR 4 landed inside the PR 3 history. Counting its changes again as an outstanding port would duplicate work. PR 5 supersedes the corner prompt from those two branches. PR 7 changed live escapes after the PR 6 tie instructions were written. Older precision drills still use their own timings.

## The diverged timing branch

The common ancestor is [40a76e09](https://github.com/mbarbine/plathorm-FRWF-2/commit/40a76e090adee71f06f50696692a79c1a5e605a6). The branch changed 16 paths. Compare [cc2441ca](https://github.com/mbarbine/plathorm-FRWF-2/commit/cc2441cac874d9debca52dc22e40e3e2b60713a0) against [0.6.0](https://github.com/mbarbine/plathorm-FRWF-2/commit/1675abc9ef738cefc0b59878dabba31514573101) and [a8f32366](https://github.com/mbarbine/plathorm-FRWF-2/commit/a8f32366e00048f2dbb96b2098eeab16bccdf0c7) against [0.6.1](https://github.com/mbarbine/plathorm-FRWF-2/commit/893bbe14870177fab0ed7e8d89b867ff858dae04). The comparison covered added lines in both patches and the current implementations where lines differed.

| Earlier change | Disposition in rules 24 |
| --- | --- |
| `index.html`, `src/input.js`, `src/main.js`, `src/league.js`, `src/strike-timing.js` | Training timing drill, direction at press, queue readout, misses and median are present. Rules 21 also added the shared command queue. |
| `src/actors.js`, `src/performance.js` | Headless constructor, shared throw stage, height adjustment and the second commit’s close-lean limit remain. |
| `src/arena.js`, `src/contact.js` | Target fallback now lives in `src/ensemble.js`. Foot planting and travel history evolved for gait, planted strikes and ties. Restoring the two old state lines would drop newer support information. |
| `tests/browser/game.spec.js`, `tests/strike-timing.test.js` | Fast key-up, timing, miss, reset and queue scenarios remain. The timing tests have expanded. |
| `tests/rig-contact.test.js` | Both hooks, custom builds, shared timing and all-pair cold seeks remain. The current fixture poses the ensemble and compares local, compact room and highlight state. The release log shows 2,116 samples with a 295 mm minimum head-joint separation. |
| `package.json`, `package-lock.json` | Preserve 0.25.0. The old branch only advanced those versions to 0.5.1. |
| `README.md`, `ROADMAP.md` | Keep the [original benchmark](https://github.com/mbarbine/plathorm-FRWF-2/blob/a8f32366e00048f2dbb96b2098eeab16bccdf0c7/ROADMAP.md) as historical evidence. Its 300 mm minimum applied to that fixture. Current results belong to the current release. |

A [later moving-contact pass](https://github.com/mbarbine/plathorm-FRWF-2/commit/5a4099ab02bed5437826a786d5250572294fca3e) covered movement and guards. The original branch’s open questions about actual hardware, latency, interruptions and mesh clearance are still relevant. They are part of the [acceptance plan](next-phase.md#release-evidence).

## Legacy repository boundary

[FRWF main](https://github.com/mbarbine/platphorm-frwf/commit/7b11c651b4d881f51f0581bfc4b0b412e327d2b7) still matched the preservation pin at review. The separate repository had no open PRs. The 871 branch names returned there are a historical inventory. This review did not compare every legacy fork or authorize bulk imports. The branch reconciliation above covers the active Ringfall II repository. The preserved roster, poses, hand helpers, corrected crowd assets, venue props and provisional Holly rig are documented in the [recovery record](evidence/0.23.0-validation.md#recovery-from-frwf). Check provenance, runtime cost and fitted motion before admitting any additional asset. Keep the source archive intact.

## Repeat at integration

From a regular clone with access to the private remote, fetch current refs first. Inspect newly ahead commits and any new PRs before merging work based on this review.

```sh
# Repository root
git fetch origin
git branch -r --no-merged origin/main
git rev-list --left-right --count origin/main...origin/contact-timing-051
git log --right-only --cherry-pick --oneline origin/main...origin/contact-timing-051
git diff --stat origin/main...origin/contact-timing-051
```

The count command prints main-only commits first. A three-dot diff shows branch work since the common ancestor. A rewritten or split implementation can survive patch comparison as apparently unique. Check the current call sites, tests and release evidence before moving it. Record the two SHAs used in each future comparison.

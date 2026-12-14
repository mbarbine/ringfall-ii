# What reached Ringfall II

## Ultra integration

The post-release pass adapted the parallel Contact Repair work on GPU resource ownership, hair clearance, spectator reactions and controller focus. Local reference points were `a1b5837`, `31f7942` and `d9b9a70`. Main extends that work to interrupted card loads, the return to the desk, moving hair ribbons and the first touch during entrances. The 0.5.0 tag remains fixed. This pass retains rules 38 and leaves the 0.5.1 simulation, room protocol and Worker changes in their separate integration.

The presentation changes build directly on [Breakneck](https://github.com/mbarbine/plathorm-FRWF-2/commit/316e4aa34096ea84a584797c0cbc6200548fd65c). See [Ultra](ultra.md) for the renderer, controls and replay changes.

During the 0.5.0 release review, all 26 non-main branches were zero commits ahead. The open pull request list was empty. The release commits went directly to main. No branch history was rewritten or removed. The last contact pass follows [44819cc](https://github.com/mbarbine/plathorm-FRWF-2/commit/44819ccd5fa19f6a4c59fdc8fc74ebc9fdb0f618).

## Breakneck reconciliation

[PR 19](https://github.com/mbarbine/plathorm-FRWF-2/pull/19) brought in the Contact Repair integration document. [Full Contact](https://github.com/mbarbine/plathorm-FRWF-2/commit/8c8a608d0cba067fedf053777ce4ca9648055940) then updated the game. Before Breakneck, all 26 non-main heads compared at zero commits ahead of that revision and the open pull request list was empty. No branch needed a second merge. See [current release](breakneck.md).

**Review date · 13 December 2026**

## Contact Repair baseline

Main was [06777d1f](https://github.com/mbarbine/plathorm-FRWF-2/commit/06777d1f57343d623fadb1820f8851f7d6cd94cc) before the implementation. GitHub Release [0.0.1](https://github.com/mbarbine/plathorm-FRWF-2/releases/tag/0.0.1) and [0.0.2](https://github.com/mbarbine/plathorm-FRWF-2/releases/tag/0.0.2) both point to this exact commit. The production endpoint reported game 0.30.0, rules 29 and Worker `538a2b41-1d9d-4572-b47d-49bfec0d1ff9`. PRs 1 through 14 were merged. [PR 14](https://github.com/mbarbine/plathorm-FRWF-2/pull/14) changed only the repair plan. Its title overstated delivery.

Every non-main head was compared with this commit. All were ancestors, including the old contact-timing history. No branches were deleted or rewritten. Counts below belong to this baseline and supersede earlier snapshots in this document.

| Branch | Ahead | Behind |
| --- | ---: | ---: |
| `upgrade/contact-repair-030` | 0 | 1 |
| `upgrade/follow-through-030` | 0 | 4 |
| `upgrade/crossfire-029` | 0 | 6 |
| `upgrade/pressure-028` | 0 | 8 |
| `upgrade/second-wind-027` | 0 | 14 |
| `upgrade/ringside-rhythm-026` | 0 | 19 |
| `docs/rules24-next-phase` | 0 | 21 |
| `upgrade/breakaway-025` | 0 | 23 |
| `upgrade/inside-track-024` | 0 | 25 |
| `fix/turnbuckle-cover-0231` | 0 | 27 |
| `upgrade/ringside-023` | 0 | 29 |
| `upgrade/combat-response-022` | 0 | 32 |
| `upgrade/ground-show-021` | 0 | 34 |
| `combat/step-outside-020` | 0 | 37 |
| `contact-timing-051` | 0 | 63 |
| `fight-night-05` | 0 | 66 |

## Follow Through integration

GitHub merged [PR 12](https://github.com/mbarbine/plathorm-FRWF-2/pull/12) at [163d40fd](https://github.com/mbarbine/plathorm-FRWF-2/commit/163d40fd231f529bae7048153aae6385f1d0ee43). All 14 other heads had zero commits ahead and all 12 pull requests were merged. Follow Through builds on the exact merged tree. The live release endpoint reported Crossfire 0.29.0, rules 28 and Cloudflare version `420b2971-be4a-448b-807f-34ddf329b3ff`.

## Crossfire integration

At [cb4ee59a](https://github.com/mbarbine/plathorm-FRWF-2/commit/cb4ee59ab0f7ca9085198d5eabfd05776489f644) all 13 other remote heads returned zero commits ahead of main, including the former contact-timing exception. GitHub recorded [PR 11](https://github.com/mbarbine/plathorm-FRWF-2/pull/11) and all ten earlier PRs as merged. Crossfire starts directly from that tree. The branch names remain available.

## Aftershock integration

All ten PRs were merged at [f4f04a33](https://github.com/mbarbine/plathorm-FRWF-2/commit/f4f04a333f816de916649e7753fb9e8eb3c007fb). Of 13 heads including main, 11 other heads were ancestors. The exception was contact-timing-051 at a8f32366, two commits ahead of its common ancestor and 52 behind main. The older timing work is covered by the changes described below. [History reconciliation](https://github.com/mbarbine/plathorm-FRWF-2/commit/8e6f2e64fdd1849a8e71f85cd85ef2c41de3fcd5) retains the entire main tree. GitHub compared it to main with zero changed files. No branch was force-pushed or removed.

## Integration review for Second Wind

The reviewed [main revision](https://github.com/mbarbine/plathorm-FRWF-2/commit/4dad2bb42690943c1e8320267ed1ed0a1fb58870) includes [PR 9](https://github.com/mbarbine/plathorm-FRWF-2/pull/9). The pre-integration scan found twelve branch heads and zero open PRs. The previously reviewed alternate history below still supplied no missing implementation. The 0.26.0 build already contained the scoreboards, direct Cloudflare wrapper, recovered roster, tap queue and rehearsal routes. The new work extends those paths. No branch was deleted, rewritten or transplanted. Repository Actions remain disabled.

One change arrived during the review. [441f0ef4](https://github.com/mbarbine/plathorm-FRWF-2/commit/441f0ef4ff83c1a49804e2e544f3bd296bef642f) moves PostCSS from 8.5.34 to 8.5.35 in the pnpm lockfile, matching the npm lockfile and installed version. That commit is the new release parent. Its file is retained byte for byte.

## Earlier review for Breakaway

**Base · [main at 865e93bc](https://github.com/mbarbine/plathorm-FRWF-2/commit/865e93bc765072eff39ed38477cc478ae14c7976) · 0.25.0 · rules 24**

All seven release PRs were merged. Before opening the documentation branch, the repository had ten branch heads including main and no open PRs. Eight non-main tips are ancestors of the base. The remaining tip contains two commits whose behavior was integrated separately. No unique gameplay change was found to transplant. No source branches were deleted or rewritten.

[Current roadmap](../ROADMAP.md) · [Detailed proposal](next-phase.md) · [Release record](evidence/0.25.0-validation.md)

## Follow-up before 0.26.0

[PR 8](https://github.com/mbarbine/plathorm-FRWF-2/pull/8) merged the documentation, prior-release studies and proposal at [88f5404c](https://github.com/mbarbine/plathorm-FRWF-2/commit/88f5404cb1386eef96a78089bf2e2d3b91e5eca6). The follow-up inventory counted eleven heads including main and the merged documentation branch. No pull requests were open. The source dispositions below still apply. GitHub Actions was disabled for this repository after the review. Independent Workers Builds remains the release path.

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

# Match desk recovery and Kinetic timing

## December 22, 2026 · deployment and browser startup

The reported page had empty player, opponent and venue selectors and no daily bout. On a local build from `ef60d34ea5fe3e10d6af6a5c626b7a4f4e71f917`, aborting the entry module, removing ResizeObserver or denying the Audio constructor each reproduced the empty selectors. A 403 challenge on the release API alone does not identify which resource failed in the affected browser.

From one connection to frwf2.ja1.io, Worker `c682d1a2-7703-4058-a7f1-211abf48f015` returned all 231 public files, including 44 GLBs, with 128,042,985 bytes matching the local build. Both public origins returned the same default portraits and desk dependencies. A fresh Chromium session on each origin had 21 choices per wrestler and five venues.

Startup repair `7f012184773ce5db787ba3832cb221af29629162` passed five browser checks, including a missing dependency, persistent 403 and manual recovery, restricted features, Quick match and native Web Audio mute. The one retry preserves the URL parameters and fragment, respects saved data and runs only at startup. A persistent block still needs the resource to become available.

The [deployment verifier](../TESTING.md#fast-deployment-and-cloudflare-challenges) at `909633daab0b05a17cd63d06b6934017d8f7106a` checked that repaired build on frwf2.ja1.io. Worker `ea756507-f64b-4f42-9bd6-774d28272df1` matched before and after all 231 files, 128,045,368 bytes, inventory SHA-256 `8e3dde9f944372c3c02e0f6744075f4000fbe93e117c2a07e393e6119dd02a03`. The fast deployment dry run passed 26 tests and bundled the Worker. No manual publication or Cloudflare configuration change was made in this pass.

## Rules 39 · local timing

Runtime `9d04a29c63224d7bc24fc5876d33190211445272` uses `timing-v3` for new local singles, gauntlets, tag and battle royals. A missed standing Grab can hold one plain Punch or Kick for the final six ticks. A real reach started on tick 1, missed on 19 and released on 44. The late tap started once on 44. The [timing tests](../../tests/kinetic-timing.test.js) also cover cancellation, duplicate delivery, CPU reaction delay, exhausted movement and braking on landing.

Compared with ef60d34, unmarked, `recovery-v1` and `response-v2` matches retained identical serialized state at each of 43,200 ticks. Each policy covered four modes, seeds 17 and 83, both seats, and 900 ticks per run. Another 14,400 ticks matched after a JSON round trip with the new policy. These checks covered simulation state. The updated shoulder paths also appear on responsive replays.

Run `node tools/kinetic-balance.mjs` to compare the same first 30 seconds of 48 CPU matches per policy. The test also runs eight normal matches per policy through a finish. All 32 finished. A low-reserve sample counts one fighter below ten stamina for one tick.

| Policy | Low-reserve samples | Attacks | Hits | Blocks | Misses | Ripostes | Grips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| response-v2 | 21,305 | 1,218 | 859 | 195 | 105 | 96 | 141 |
| timing-v3 | 20,284 | 1,237 | 895 | 194 | 101 | 89 | 136 |

Low-reserve samples fell 4.8%. Both groups spent at most 190 consecutive ticks with both wrestlers ready. Ripostes fell by seven. More seeds and human play are needed to judge difficulty.

## Motion and rendering

| Event Horizon, tick 64 | Bash Landing, tick 73 |
| --- | --- |
| ![Nova guides Chelsea past the shoulder](rendered/kinetic-timing/nova.jpg) | ![Britt turning Wrecking Ball toward the mat](rendered/kinetic-timing/britt.jpg) |
| ![Both wrestlers visible on the floor beside the apron](rendered/kinetic-timing/floor.jpg) | ![Referee counting beside the pinned shoulders](rendered/kinetic-timing/count.jpg) |

The frames above are from the game's WebGL renderer before the concurrent ringwear update. Review used 130 frames from recorded simulation states with half-tick samples between poses. Both seat orders, reduced motion, a missed Grab, a braced jump, ringside and four-wrestler landings, and a cover were included. The upper body overlaps in the side view of Nova’s lift. The overhead and reverse views show the separation. No spectator covered the sampled landings.

Using `signatureRig` in [the rig harness](../../tools/signature-rigs.mjs), the 460 full-rig traces covered both seats, two targets per owner, five starting contexts and all 23 owners. Start, impact and support sample counts matched the previous sweep. Nova’s minimum head separation from Chelsea on the rear lift rose from 193 to 263 mm. Britt’s front release of Wrecking Ball reduced maximum receiver head travel per tick from 352 to 299 mm and hip travel from 260 to 211 mm. Hand travel for Atlas throwing Wrecking Ball from the front increased by 1 mm in one seat. The lowest remaining head separation was 214 mm for Steve’s rear lift of Chelsea. The largest head step was 345 mm on Holly Claw’s ringside release of Wrecking Ball.

With 12 rope spans and 24 events, reading contacts for visibility and flex used 576 event reads without a rebound, 300 with one and 42 with three in a synthetic sample. Sharing one draw’s contact list used 24 reads in each case, with the same selected contacts. The [rope checks](../../tests/rope-samples.test.js) cover opposed loads, simultaneous corners and a same-tick seek. Those counts measure event work only.

## Verification

The base was refreshed through `4a8f9ea0505b37c81b0c6a6339dbec76bb616391`. The concurrent gear work from `866497a4447de8822d42b3589ddd5b268a9b822a` was integrated at `e33a6a6c3faeb4ea02084e519b9dbd774e457289`. Checks used Node 26.15.1, Chromium 156.0.8078.79 and SwiftShader on Linux. Browser runs used a temporary Vite static preview configuration with a single Playwright worker. Local rooms ran against an isolated Worker.

| Check | Observed result |
| --- | --- |
| Candidate art, archive, modern boundary and historical simulation | Passed. Verified 6,936 archive entries |
| Controls, contact, timing | All 411 controls tests passed. Both contact tools passed. All 1,288 rules 39 timing attempts completed |
| Focused Node checks | 284 passed on rerun. The initial run exposed a stale recovery expectation at 4.9 stamina. `f59b4131edf2b4a4fe680f2bc55fddb0978a9225` checks both the previous and new rate and keeps the rejected-Jump assertion |
| Browser on 9d04a29 | Keyboard and touch opening Kick, CPU interruption, native Web Audio and scheduled mute passed. Quick Match advanced 608 ticks over 66.17 s. The restricted-device match clock exceeded the 20 s wait during concurrent graphics work. Repeating the startup suite twice in isolation passed all six checks without changing the timeout |
| Combined Node checks on e33a6a6 | All 116 passed across ringwear, Kinetic, rope sampling, deployment, arena lifecycle, gamepad and CPU tests |
| Combined browser checks on e33a6a6 | All five passed. The restricted-device match test took 13.6 s. Chad versus Dale advanced 624 simulation ticks over 71.88 s at the 1× setting. No five-second stall or runtime fault was detected. Native audio and scheduled mute passed |
| Local Worker | The integration script passed mixed protocols, four seats, reconnects, a 3,600-tick Sprint, unanimous rematch and server ratings |

The software renderer sustained only 8.68 simulation ticks per wall second. This establishes continued progress in the harness. It leaves hardware frame pacing and real-time input latency open. The full Node suite, full browser matrix, physical devices and long soaks were not run in this pass. The inventory check rejected the working tree before commit and passed on the clean runtime revision.

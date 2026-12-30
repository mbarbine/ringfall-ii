# Local combat studies · December 30, 2026

These studies extend the [earlier measurements](MEASUREMENTS-2026-12-30.md). Each source ID applies only to the work beside it. All game traces use the existing 60 Hz authority. Reproduction details are in the linked runbooks. Private recordings, profiles, per-card JSON, synthetic video and fitted meshes stay outside Git.

## Source and integration

The main worktree reached `0bb7bd2df940d3eff83f3a358a0a277a7742b01c` with the following source history. The last fetched shared head at this checkpoint was `ae4b4bf815e39b4ab1c68dea692a76ffb860dd21`. The connected main branch starts a production Worker build. The push of this batch was blocked before transfer. There was no independent deployment. This entry describes local integration.

| Revision | Result |
| --- | --- |
| `b7e722859110590f64c3f5061984a341932cbdc5` | 632 focused cases and 3,285 controls passed under Node 26. Modern boundary, archive, art, legacy, timing and contact checks passed. Includes the launch input correction on `1e5d0402b3f7cc4de44bd0a24a192af2a07dd533`. |
| `4c0f51919d3af0e5b39f62b5988a2b8e6e75e5b9` | 173 checks passed including the local room integration. The Wrangler dry run reported 5,730.87 KiB uncompressed and 1,293.43 KiB gzip. |
| `32ea60ad7783e9bc89daae895cb1a87f9433bd25` | Build, current-only boundary, archive, art, 344 focused cases, 3,285 controls, legacy and timing passed. The archive verifier compared 6,936 entries with `7ea89ff24b109c988fe3afce9edde899d7d955c2`. Eight Chromium checks passed across GPU Arena, prone pad, Quick Match opening and Holly Claw input. They include WebGL and WebGPU, keyboard and touch emulation, fallback, pause, mute, the first Kick and ten eligible Punches on each control surface. |
| `7dbd6b32fe872016cbe77496aba4dcaa0a9f4d17` | Reconciled private artifact checks from `8f6bd6930f46a3f7e5c2a775921688fde3de4bbd`. Initial inventory run encountered a denied Unix test socket and one ineffective Python 3.12 mock. After the socket was available, only the mock failed. |
| `f6920039e42bab128f3811cde9a80412de409a5b` | Injected the permission error at `Path.iterdir` and checked its cause. Python 3.12 uses `os.listdir` here. All 10 inventory checks, 24 room checks, modern boundary and build passed. No change to production inventory code. |
| `0bb7bd2df940d3eff83f3a358a0a277a7742b01c` | Reconciled the camera near-plane bias and venue probe ownership changes on `ae4b4bf`. All 10 inventory checks, 312 presentation and room checks, modern boundary and build passed. The earlier browser run predates this reconciliation. |

## Open-floor Singles

At `b7e722859110590f64c3f5061984a341932cbdc5` the [clear lanes comparison](CLEAR-LANES.md) replayed all 74 cards with each rule. The candidate is the explicit local development policy `clear-lanes-v1` in `57db461c3430f3dd7e0ab1266d06e8fc70cdc52c`. No ordinary card, hosted room, opponent difficulty or historical tape opts in automatically.

| Observation | Shared default | Local candidate |
| --- | ---: | ---: |
| Total ticks | 294,805 | 295,929 |
| Contacts | 3,684 | 3,744 |
| Misses | 377 | 336 |
| Cover attempts | 85 | 81 |
| Covers spanning intact obstacles | 4 | 0 |
| Ticks in those covers | 670 | 0 |
| Grips spanning intact obstacles | 2 of 317 | 0 of 332 |
| Longest split across an obstacle, ticks | 974 | 0 |
| Longest quiet interval per card, median / p95 / max ticks | 297 / 509 / 3,148 | 297 / 459 / 553 |

The event sequence changed on 24 cards. Ten had a longer maximum quiet interval and eleven had a shorter one. The median did not change. One collision registered the second occupied surface. This corpus can expose obstruction and waiting. It cannot establish overall balance or eliminate the need to watch actual landings.

## Cloth fitting

At `4a6f53af407bbb674be65310ea329171d736ed90` the solver retained the strict order of corners and refitted affected copies of welded vertices. Against `71b03cc014cb814a008d141cc21005298d4c3676` all 362 fitted poses and 19,895 ordered impulse records matched. The isolated four-round mean for 414 calls fell from 1,595.8 to 1,211.2 ms. In a separate 166-pair measurement the total fell from 3,707.3 to 3,355.5 ms and p95 from 40.397 to 30.733 ms.

At `32ea60ad7783e9bc89daae895cb1a87f9433bd25` the fold and support passes retained the previous ordered result for all 542 actor poses, including 90 ticks of ordinary Chad and Dale input at seed 418001. Seventy checks passed. In reversed run order the two complete-pose thread CPU comparisons measured 7,099.4 to 6,762.5 ms and 6,881.1 to 6,485.0 ms. These were reductions of 4.75% and 5.76%. Individual heavy frames still exceeded 170 ms in the fitting harness. These measurements do not establish browser frame rates.

## Endurance and delivery

- `84dbb893d82df8287cece8f6c580b460d2483f6e` completed 1,800,068 active ms of local Sprint rematches on Chrome 159 with ANGLE Metal on the Apple M2 Pro, automatic quality, 960 × 540 and keyboard input. The log recorded 136 cards, 135 rematches, 104,914 active ticks, a maximum gap of 522.5 ms and zero browser errors. There were other concurrent workloads. This is a continuity observation. It does not satisfy a 60 fps budget.
- `d79fa011ef5375bb8bfe0dd33c670841c4d18a50` completed the uninterrupted two-browser Brawl with 36,048 active ticks on both clients in about 620 seconds. Submitted frame rates were 50.63 and 50.71 fps. The longest stalls were 4.633 and 4.631 seconds. Both displays continued drawing at room tick 7,244. Despite passing the original five-second threshold, this interrupted play.
- The [room clock study](ROOM-CLOCK.md) on `096c2908d0d35365795d627f2a0d36f1c72ce2d3` used the same input routine, a fresh room and a local timer observer. The analysis on `c663536ae113b363182bd9bf5e38782d22a70c5c` found six late Worker callbacks. The separate host timer peaked at 122 ms on a 100 ms schedule. All six had both seats connected, with no clock reversal, and matched socket gaps on both clients. The analysis retained a further 12 and 11 unmatched socket gaps of 250 ms or more. The observations identify a local delay. They do not tie it to a hosted production incident or the owner's original freeze.

| Last room tick before stepping | Worker interval, ms | Seat 1 packet interval, ms | Seat 2 packet interval, ms |
| ---: | ---: | ---: | ---: |
| 5,228 | 2,965 | 2,942 | 2,942 |
| 11,637 | 1,837 | 1,817 | 1,819 |
| 15,537 | 2,822 | 2,820 | 2,821 |
| 22,618 | 1,951 | 1,970 | 1,981 |
| 25,251 | 678 | 706 | 710 |
| 29,780 | 2,219 | 2,224 | 2,212 |

A lighter repeat on the same `096c290` revision completed in 608,719 ms without the process sampler. Both seats matched all five late callbacks, 1,687, 1,550, 2,119, 1,727 and 2,362 ms. The host peaked at 135 ms. Nine and eight further gaps were unmatched. The qualification process was still running, so this was not an idle-system measurement.

## Native episodes and fitted motion

On `39e86052a7f964bd5416bc5d528459043f748bef` the fitted context probe evaluated 1,114 branches across the 572 seat rows representing 286 non-standing contexts. Its numeric checks reported zero flags among measured branches. An independent verification run reproduced the exact summary, SHA-256 `4e08eb082dfdca5bea5a6be60aedcac5d7f7b8ecb9e782734166c53b97b85303` including the terminal LF. Fourteen diagnostic holds skipped fitting. The collection includes 80 arranged rows and 80 conditional rows. Only 226 contexts had native runs on both sides and 172 had post-start responses from both sides. These counts describe different subsets. They are not additive.

The [scenery probe](SCENERY.md) at `e94a5e483a6977a46eef986fb215acb49d46eb0c` recorded and replayed 40 conditional interactions from the opening bell using both controllers and normal travel. All 80 seat rows had their expected source event. Twenty included an interrupted carry. A source event alone says nothing about separation between the visible skin and the rendered object. This measurement grants no direct move coverage or browser credit.

## Paired tactical outcomes

The [precommitted paired study](ADVANTAGE.md) ran on `4c0f51919d3af0e5b39f62b5988a2b8e6e75e5b9` with Node 24.24.0. Its identifier `2026-12-31T00:00:00Z` selects seed block 1,666,452,000. The actual plan and training commitments were recorded on December 30 at 21:20:36 and 21:23:49 UTC, respectively, before independent evaluation.

| Commitment | SHA-256 |
| --- | --- |
| Plan | `8367a5da066b2fb61120e9cd39ac3730cd275a078c5ccdc7471ca13b5c4a7dd9` |
| Development pin | `6dafbfdda11f7122baac8cdc236002492b13b359c9d3461a081b56271f2486f5` |
| Model | `4b1b934d531ad808f10e181d4c538148fa5bd39d8a529b20b5132baa46038ec7` |

The 510 development trajectories supplied 790 examples. The proposed changes affected 3,049 of 4,363 tactical **reads**. Those are numerical changes to signals. Some still led to the same action. Fifty-eight of 60 reciprocal validation pairings changed trajectory. The utility change was +0.004325 with 95% paired interval [−0.000903, +0.009785]. Repeat counts increased from 11 of 3,482 opportunities to 13 of 3,554. The longest quiet interval was 495 ticks on each side. The utility lower bound and repetition checks both failed. Retain `brain-v1`. No runtime weight, grant or learned action was installed.

With those pins fixed, the independent action ran 480 bouts and reproduced 510 development trajectories. Report `0f156f3bc38ec531e41fe15f8424f4b36e8cc1e85c2f367c7a4b8e50aa19311b`. A separate replay reproduced the selected 12 bouts. Evaluation with `--gate` exited 1 as intended for a failed study. No learned policy was admitted.

| Partition | Control | Candidate | Paired utility change, 95% interval | Result |
| --- | --- | --- | --- | --- |
| Primary, 90 reciprocal pairs | 97 wins from 180, 8 repeats / 5,688 opportunities | 89 wins from 180, 11 repeats / 5,762 | −0.003519 [−0.007444, +0.000312] | Utility, repetition and development selection failed. Imitation passed on 1,693 samples. |
| Population, 30 reciprocal pairs | 30 wins from 60, worst quiet 445 ticks | 27 wins from 60, worst quiet 510 ticks | −0.008256 [−0.021469, +0.002915] | Two new flags. Utility, pacing, flags and rival-style checks failed. |

The separate accepted-action diversity experiment on `5522cebed2c4e7b3df11c8776ea485ff5d25c44e` committed plan `e832d3c18da3dc6e1a4862a7e4dc8ceb6ec4e2db1cc640d88637030ae9e9d885` on December 30 at 21:48:07 UTC. Seed 1,666,472,000 corresponds to the block identifier `2026-12-31T06:00:00Z`. This plan predates independent evaluation of the paired advantage study. Both studies operate on original game simulations only. Neither reads private player data or supplies weights to the game.

## Concurrent show playback

The profiled repeat of the earlier `096c2908d0d35365795d627f2a0d36f1c72ce2d3` room showed five paired gaps. The Worker clock gaps were 2,135, 4,432, 3,045, 2,108 and 1,426 ms. Local Worker CPU profile samples with a 2 ms target interval and up to 96 ms alignment uncertainty placed 1,150 of 1,182 samples at tick 7,152 in show rotation and booking. Of those, 1,149 were also in `measureBout`. At tick 14,536 the counts were 1,180 of 1,221 and 1,175. The same process was simulating complete spectator candidates synchronously while both players waited. These figures describe the local development process only. Four shorter late callbacks and 16 and 18 further socket intervals did not produce paired timer matches.

At `46b902ef8d515a06a66d472263bc510eaeea06dc` the [scheduled path](ROOM-CLOCK.md) yields after each 32 completed ticks. The focused source checks passed 41 cases. Nine observer checks followed. The original simulation still runs each bout to completion. The stand-alone tool and the scheduled rotation have the same selection, event chronology and retry rules. The two comparison partitions in these checks cover spectator scheduling only. They provide no evidence of a tactical policy improvement.


The watched room on `3731775dcc732f4c28e3a18d28d0fe5cd5e752b2` completed 36,056 active ticks in each browser, from tick 132 through 36,188. Both pages had zero browser errors. The shared measurement window lasted 601,360 ms. The raw maximum socket gaps were 1,250 and 1,246 ms at tick 48, before the active samples. Inside the common window, 10 and 7 complete gaps met the 250 ms observation threshold. Both peaked at 482 ms. Three Worker callbacks took 286, 305 and 291 ms. Only tick 20,315 matched the strict four-tick rule on both sockets, at 349 and 315 ms. This run shared the machine with other tests.

| Confirmed hand-off | Alarm duration, ms | Displayed ticks between interior samples, seats 1 / 2 | Callbacks and packet gaps ≥250 ms during the alarm |
| ---: | ---: | ---: | ---: |
| 5 | 3460 | 132 / 132 | 0 |
| 6 | 2968 | 132 / 132 | 0 |
| 7 | 3407 | 132 / 128 | 0 |
| 8 | 1785 | 64 / 64 | 0 |
| 9 | 1542 | 64 / 64 | 0 |
| 10 | 1768 | 64 / 64 | 0 |

The shared window and hand-offs were analyzed using `13c443b0e94c69a1cea5d1104064f826538aa45a`. Match, clocks and shows digests were `cad8c79067bd0f33112c057bba414a93cb6d6c35299803281496cbc077908be7`, `f652148f3e1637890f417e0478495e2e4a861e3e0296e4b29b53b94754a53645` and `29e0d87e63044677c4d83b1c485abae47d539ca34722c932c85bcb2f047be4f7`. All six rotations overlapped observable wire, displayed tick, submission and pose progress on both seats. None reproduced the multi-second booking pause. Other interruptions still need assessment. No hosted inference or F01 closure follows.

The independent scheduler comparison used `5522cebed2c4e7b3df11c8776ea485ff5d25c44e` as control and `08b7c8ba63b643d1de433daec62287063a65f7db` as candidate with Node 26.15.1. At 1,797,098,400,000 ms with previous winner `pressure`, the 7,266-byte card had identical serialized output using the old API, new API and resumable path, SHA-256 `e3dcefb618af55bf91debcef53ecb1893b00587c23f7f73f25a975ac607da427`. Four successive bookings in classic, counter, pressure and variety used initial seed 3,334,506,225 minus 19,789 per step and the previous picks as history. All four matched exactly. Across all five jobs, 5,948 resumptions used local event-loop turns. This count does not estimate hosted billing or throughput.

## Accepted-action diversity

The separate [investigation](DIVERSITY.md) at `5522cebed2c4e7b3df11c8776ea485ff5d25c44e` used the plan above. At 2026-12-30 22:04:39 UTC before holdout evaluation, the development pin was `3d852367779eea4ba5065bb5d2d73255a52bfc80d8a9f6b74329a8fccd2fa27f` and model digest `d23097d1a8a557ca92ac9355533a31391681ff5d08ec5c579a8a511db2ea9142`. There were 510 development trajectories, including 180 partial trials, 90 teacher bouts and 788 imitation examples. Only eight kick and three grip contrasts had direct accepted starts. Full validation changed 57 action sequences. The learned residual produced zero signal changes against the cloned policy across 4,925 reads. The utility interval [−0.002368, +0.007437] included zero. The clone alone is not evidence of a learned gain.

The independent study reproduced training and ran 480 bouts. Primary repeats decreased from 9 of 5,490 to 7 of 5,604, longest quiet period decreased from 1,191 to 475 ticks and wins changed from 100 to 97 of 180. The primary utility change was +0.000468 [−0.004526, +0.006064]. The population change was +0.001677 [−0.005431, +0.008187]. Both intervals include zero. The utility, development selection and rival-style checks block advancement. Gate exit 1, separate replay of eight bouts passed with report `8883e81f184138dfea47d863b428457cab707a243c619b97eef0fa39ac5fe26c`. Keep `brain-v1`. No live weights were stored or deployed.

## Controls, rooms and replay checks

| Source | Observed result |
| --- | --- |
| `89befe0e3da673e4107a5e5d3d07fe0b55719f7d` and `7715743c9f540e6f34d0d6ac5b7d0f8dbc22c0bd` | Timed the clutch escape against the visible control, exercised native guard slides and retried the optional Arena import. Six browser checks passed. |
| `251cbe1d2d6ac1c37a162f9e2c52bce8b7c8565e` | Released active floor controls before replay and retained timing opt-in in practice. The previous path could read `punch` from an undefined control set. Twenty checks passed. |
| `1f91463c4a904d4aeb194aa8e63d02a7826bed72` to `a632949fccb8d95dc5a1b8c064b3537c8f7b2e36` | Separated phone instructions and scores from controls. Integrated `7850ac9553725df953af18cfbad468c4a4bdebfe` on `b1de3392c3d70e544c27ebd4afc522b2f8537b5e`. Covered all seven practice choices including Walk and Open Mat at `595e756516e0398b008eeb96db6e93b6f3c4fdd1`. The apron coach now offers Grab feet alongside Return. Thirty-nine checks passed on the apron correction. |
| `08b7c8ba63b643d1de433daec62287063a65f7db` | Followed the actual open desk sections in all five launchers. Build, 51 focused cases, 13 browser checks and a second nine-case run including three two-client bookings passed. Local room suite and Wrangler dry run passed at 5,731.70 KiB and 1,293.65 KiB gzip. Archive 6,936 entries, art, current-only boundary, 3,285 controls, legacy, timing and contact passed. Eighteen show rounds across four formats had 140 mat hits, five finish families and zero flagged or avoidable cycles. Both variety policy checks passed. |
| `13c443b0e94c69a1cea5d1104064f826538aa45a` | Separate the first scene upload from stalls in play. Thirteen room checks, 61 focused tests, build, archive and current-only boundary passed. |
| `9070b191c6907f2fd7bd4bf72e1dbad9d7dcac8f` | Distinguish an ended pointer (`NotFoundError`) from a live interrupted capture (`InvalidStateError`). Forty-seven unit checks and 16 browser checks passed, including first bell, WebGPU, fallback and interruption. A further 164 checks covering the guard, sleeves, cloth, scenery and controls passed alongside current-only and contact checks. |
| `c8c009860a5da8cb3c21dc54df0af056521c80f8` | Sixty-four storage cases passed. Five browser cases alternated rules 30, 31, 32, 37 or 38 with rules 39. Each read the migrated recording and its original expiry from IndexedDB before and after the newer match. All five and all three daily scoreboard checks passed. |

These are Chrome desktop and emulated phone checks. Native mobile devices and a deployed multiplayer room remain outside these measurements.

## Fitted strikes, rendering and scenery

At `83f0d6493f96974b17008e87bd5e8857566dd53c` the close guard pole and kick balancing arm use the current timing policy. Across 36 ticks each for Chad/Dale, Dale/Chad, Mondo/Chad, Chad/Mondo and Nova/Brick, peak elbow steps decreased from 488 to 168 mm, wrist from 251 to 139 and palm from 257 to 151. Minimum hand and palm clearances to the head were 114 and 113 mm. The style 2 close wrist offset reached 188 mm. Nova’s elbow peak rose from 39 to 66 mm. The fitted bones and garment fingerprints matched `5522cebed2c4e7b3df11c8776ea485ff5d25c44e` on all 144 historical samples across unmarked rules 39, response-v2 and recovery-v1. Both 32 and 51 case checks, build, art, archive and current-only boundary passed. The fitted CPU sweep covered 1,380 scripted roster strike routes, zero holds, 394.6 seconds. This sample does not cover the full roster cross product.

The two 12-run profiles used both booking orders. Ordinary forward/reverse callback rates were 54.585/47.742 Hz at `08b7c8ba63b643d1de433daec62287063a65f7db` and 54.397/53.428 Hz at `83f0d6493f96974b17008e87bd5e8857566dd53c`. P95 intervals were 25.0/32.0 and 23.4/27.3 ms. Mean simulation cost went from 0.2 to 0.3 ms, arena mean remained 18.1 ms. Cloth, sweep and contact work still accounted for around seven tenths of ordinary CPU samples. The fixed 60 Hz match clock does not guarantee a 60 Hz display.

For each revision, the isolated hardware WebGPU and WebGL 2 renderer used 960 × 540 and 1280 × 720, four runs of 120 frames and twelve screenshots. P95 intervals were 16.7 to 16.8 ms with no late samples under the fixture budget. In the inspected resolution and opening views both wrestlers and the referee were visible. A side-on torso hid the exact grip. The boot angle deserves further inspection. Those fixture timings cannot stand in for the live arena.

At `e94a5e483a6977a46eef986fb215acb49d46eb0c` the from-bell scenery study collected and replayed 160 traces. Thirty-four gaps exceeded 100 mm and four pallet paths substituted another prop. At `64132735619f33fd85bb4af5afc4ae7caeae2a89` the offline recoil study passed 29 and 34 focused checks and reproduced 40 ordinary and 56 angled runs. Five ordinary candidates survived the geometric checks. Door leap gaps of 131.76/131.89 mm decreased to 0.952/0.649 mm, door slam from 67.15/63.68 to 0.805/0.793 and one ladder slam from 3.455 to 0.517 mm. Thirty-five ordinary and all 56 angled cases remain held. For example, case leap from the left edge on seat zero reached 4.516 mm at tick 398 after crossing a boot on ticks 395–397. No scenery correction entered the game.

## Two synthetic camera pairs

At `29baec5966c55992d542fc4f18406065d340edce` both newly rendered synthetic stereo clips ran through decoding, landmarks, calibration, transfer and the fitted counter drill. Left and right yielded 7,798 and 7,854 observations, with 7,771 and 7,780 stereo observations respectively and no manual landmarks. Resuming the first job reproduced its take byte for byte. Thirty-one focused native checks and both browser checks passed, including the MP4 and compiled take comparison. No performer footage, training corpus or game asset was added.

Signed solid-angle checks against the entire indexed skin found enclosed hand landmarks despite triangle separation. On the reference carry, all 14 left and 14 right samples had an enclosed landmark. Triangle tests alone missed six and five respectively. Maximum depths were 98.37 and 96.09 mm. The four-pair transfer on each side exited 1 at its review gate. Of the 112 carry samples, 98 were buried. A valid take and matching replay cannot establish a believable support grip. Keep the clip out of promotion. A candidate correction needs exterior contact, continuous movement and independently reported distance to the original goal.

## Qualification and the obstructed touch control

The complete Node 24.24.0 run at `55fe5dafe39f5612272d2ec5d255939979c145d3` began at 20:30:25 UTC and stopped at 22:22:56 UTC. The detached importer at `ed5cb4d5a4801682556dfca91135f7bfbe8ec862` preserved nine recorded checks from that earlier candidate. Modern boundary, art, archive, 3,285 controls, 12,013 unit checks, legacy, timing, contact and rooms passed. Browser exit 1 after 196 passes and 27 failures in 2,813.6 seconds stopped the wrapper before fight lab, show and gates. The separate evidence desk also exited 1. The earlier control, launcher and replay corrections account for a subset of the browser failures. Rechecks on later revisions remain separate from the failed receipt.

`32f881db23e04937be0c677045473dfe87dde36e` chooses a continuous Freight Front Kick bend from each candidate’s own thigh height. Peak knee travel on blocked Chad bookings fell from 765/774 to 368/368 mm. In the matched 90-tick tape peak thread CPU dropped from 106.3 to 31.0 ms, total from 1,540.6 to 1,410.1 ms, excluding three warm-up ticks. Sweep candidates fell from 13,326 to 1,388. An open hit rose from 336 to 368 mm of knee motion. The upstream approach still showed ankle spikes. The 91 focused checks passed and 216 earlier-policy actor poses matched their original fitted bones and garments. After incorporating the shared highlight-card change `a627ed65a26437f89c165357751a8506450259e7` at `ef8f97eae4240abcb5c70999e4a3e52dfe7081a9`, 200 more focused cases, build, current-only boundary and contact checks passed.

`02c667c1a7c1775686d95dbdcdf2bde274ae2d80` fixed the observation of the short practice reversal cue and the first redraw after context restoration. The native input must still earn a reversal and both display and match ticks must advance after restoration. Two repeats of each passed. Both Exhibition rechecks caught a second issue with the test setup. The initial link lacked the format and rules that the game added during startup.

At 390 × 844 on the old opening card, after twenty completed taps an extra Slip control created a third row. The center of Kick hit Drag and the center of Punch hit Slam. `8825edb67da5d2f7a42a2068eb5b356d505d9df2` uses the Grab position for Slip while the wrestler is carried. The ordinary command remains grapple. The change also pins the complete Exhibition link with format and rules. Two runs each of the first-window native escape, hidden Slip structure, Exhibition keyboard delivery and dismissal, Quick keyboard and Quick touch passed. Both touch sequences retained all 32 trusted taps. The test rejects a wrong target, cancellation, stray active pointer or lack of clock progress. This is a reproduced input obstruction. It does not identify every cause of a reported freeze.

Local main reached `8825edb67da5d2f7a42a2068eb5b356d505d9df2`. At the fetch preceding that fast-forward, shared main was `a627ed65a26437f89c165357751a8506450259e7` with no open pull requests. The later local batches have no remote deployment receipt.

## Hierarchical tactical options

The [tactical study](TACTICS.md) was pinned to `738de7ba101af6eeca40e6ebb26f842013ae1ab7` under Node 24.24.0 after 13 focused tests passed. The plan SHA-256 was `108f5948646a37ea0fb41c8c1cbf1aefdd197fff84885d8fc9b46e8bc3c4faad`, recorded at 2026-12-30 22:35:43 UTC before training. Identifier `2026-12-31T12:00:00Z`, seed block 1666492000. The predeclared 510 development bouts include 180 teaching and exploration bouts, 90 for the independent three-way development comparison and 240 for validation. The 480 bout holdout is separate. The incumbent and rollback remain `brain-v1`.

## Second local room observation

On `c8c009860a5da8cb3c21dc54df0af056521c80f8`, the ten-minute Brawl with a local multiplayer Worker and scheduled show simulation passed. The complete per-client observations spanned 600,883 and 600,884 ms. Each advanced 36,056 ticks, with 34,524 and 34,531 frames (57.46/57.47 Hz). The common window spans 600,883 ms. Filtering that window to whole samples per client leaves 36,056 and 35,988 wire ticks. Each display advanced by the same tick count as its own wire sample. The second seat's inner window spans 599,803 ms. A single startup interval on each seat falls outside the active window.

There were six and three contained packet delays of at least 250 ms. The longest was 356 ms on each side. The correlation log found no late Worker callback accounting for those delays. Five completed shows took 2,071, 1,726, 1,492, 1,846 and 4,631 ms. No delayed packets were seen inside their measured intervals. Four had two advancing client samples on each seat. The 1,492 ms booking had one sample per seat, insufficient to prove progress inside its interval. Local CPU work overlapped the run, including parts of browser rechecks and the separate qualification suite.

| Detached digest | SHA-256 |
| --- | --- |
| Match | `3aa5673b6c216d1e8dfc6d512aa6870c3be80d58f8fc5ed14118098133168584` |
| Timers | `0ca83703d40ea0e7b899f5a271472d0d0cf6d833c1e8b61fb1e7b35a9067221a` |
| Shows | `1e29679351e05e337b4c17c04bc0e3924d4464679dd5dedbd654dc21e3c845c4` |

## Freight Front Kick approach

`470edf28fc3e65f2259d201119ab80808beacf87` starts tracking from the already fitted boot as the step enters range. A repeated heel chamber was amplifying a late aim correction. Sixteen approach tests and 92 adjacent cases passed. Across 87 matched kinematic sequences on eight rigs through the first active tick, peak ankle displacement went from 1,487 to 342 mm, knee 743 to 399 mm and boot angle 133 to 73 degrees. No measured approach had a larger ankle step. Eight boundary samples retained a different knee plane on entry. A 1.669 m block shifted the knee by 55.4 mm and the other seven by at most 7.35 mm. The ankle targets, support and arm landmarks were preserved. The miss could still cross the torso during the active window.

Against `ef8f97eae4240abcb5c70999e4a3e52dfe7081a9`, all 396 unchanged actor poses matched in fitted bones and garments, including 180 ordinary and 216 historical. Eight alternating 36-tick takes reduced fitted sweep candidates from 14,030 to 10,194 and thread CPU from 5,320.6 to 5,078.3 ms excluding three warmup ticks per take. The change was uneven. Thomas’s 1.58 m hit increased from 284 to 1,150 sweep candidates. Dale’s recovery tick 34 still had 2,168 candidates and Bill’s tick 42 had 5,091. Live frame rate requires separate measurement.

The tactical development run ended at 22:37:31 UTC. Before independent evaluation the pin was `18ecc73c9b0b93e8dc9a4ffe4b1021e56c8f8ad4273660c6f6ea5940367b5c6d`, model SHA-256 `12bd9a109b4402133369d32321860211f300ed6360dba81633390a19990692d3`. The private training record and commitment preserve the complete decision. The selection was `brain-v1`. Utility and the imitation contrast failed. All other development checks passed. The 1,085 byte candidate was trained on 558 native and 1,091 exploration examples. Across the 15 new development pairs the paired joint log-loss gain was +0.100888 [0.056534, 0.146438]. One of 139 common views chose a different option from imitation. Eight accepted sequences changed versus the unmodified CPU and zero versus imitation. No selected policy changed in the game.

## Further qualification and independent replay

The 643-case Node 26 rerun at `470edf28fc3e65f2259d201119ab80808beacf87` passed. The separate 1,380-route scripted strike sweep on that revision found no holds in 330.1 seconds. The change in run time relative to the earlier sweep is descriptive because machine load differed.

Independent tactical evaluation on `738de7ba101af6eeca40e6ebb26f842013ae1ab7` reproduced all 510 development trajectories and ran 480 new bouts, followed by 12 successful diagnostic replays. The primary utility difference across 90 paired comparisons was +0.001223 [−0.001738, +0.004109]. The 30-pair population difference was +0.001205 [−0.001600, +0.004213]. Primary wins changed from 87 to 88 with one new flag. Development selection, utility, pace, flags and population checks blocked promotion. The evaluation exited 1 with report `aeab2b02af7b53d02ea0aeecbde5dd6dd66d1e32ae644c3ddb2f7a19ad77fe0e`. The subsequent explicit replay exited 0. The incumbent remains unchanged.

At `fc5f65e1c36f896068f8fa87a14ae6b283061c42` the [case swing study](SCENERY-FIT.md) passed 42 focused tests and independently reproduced twelve scene records. Both left-face and both left-angle slams cleared their early boot contacts, two rows were controls and the other six remain held for the swing. All twelve still had body holds. Both left-face slams removed 22 intersections per seat, with the linear swept boot staying at least 12.62 mm clear while changing its path by up to 18 mm. Their separately sampled body gaps remained 210.4 and 205.2 mm. The left-edge leap with a 4.516 mm body gap still failed its approach.

At `9c09b0b8e3aa61196e3efc9e740ee36151cb2164` the unscored interval uses fitted torso and forearm clearance from the current pose. The correction does not inspect a future hit, hide a late contact or change the input window. Fourteen new tests and 108 adjacent cases passed. Across 191 matched sequences, all subsequent punches started on tick 49. There were 70 confirmed contacts including 38 late entries. Maximum confirmed ankle target error was below 3 × 10⁻¹⁵ m. The sample removed 147 torso and 15 forearm endpoint conflicts. Peak ankle/knee motion across the whole set went from 556/566 to 465/471 mm. Ten smaller ankle peaks increased by 4–54 mm, remaining at or below 222 mm. On one Wrecking Ball block the attacking knee and boot orientation changed by 249 mm and 41 degrees while the planted leg stayed fixed. The remaining worst jumps are at the ready handoff on tick 48. Full clothing CPU in eight comparisons was essentially unchanged, 3,958 to 3,955 ms. Unmarked, recovery-v1, response-v2 and ordinary tapes matched on all 396 unchanged fitted actor frames.

The subsequent Node 26 run at `9c09b0b8e3aa61196e3efc9e740ee36151cb2164` passed 104 focused tests, build, modern boundary, archive, legacy, timing and contact. Its fitted strike sweep completed all 1,380 routes, zero holds, in 385.1 seconds. This run overlapped other local work. The integrated local branch included `a627ed65a26437f89c165357751a8506450259e7`. The connected production rollout remained blocked.

## Room delivery and visible progress

At `1b7542f46e29dbcd0462070f09f959a475fb0e63`, 33 observer tests and a separate ten-minute loopback Brawl passed. The [browser observation](ROOM-CLOCK.md#browser-event-timing) matched 9,042 socket frames per seat. Both clients displayed all 36,044 ticks across the common 600,714 ms window. The clients submitted 34,693 and 34,687 animation frames, about 57.75 and 57.74 fps. All six observed successful channel changes had wire and visible progress on both seats. No Worker callback reached 250 ms in that window.

Five active delivery gaps reached 250 ms on the first client and one on the second. The latter coincided with the former at ticks 26,108 to 26,112. Chromium observed 318.6 and 327.0 ms. The test driver saw 320.5 and 328.8 ms. No overlapping animation or test-driver timer gap reached 100 ms during this particular interval. No completed show covered it. This distinguishes a shared delivery pause from the two roughly one-second startup gaps on tick 44. It does not isolate the cause. The Brawl, clock and show SHA-256 values were `1fdf069de6ca17fba8604960677eba6e3d59809dee8e9ec1fc27316ed913cb07`, `ca94a583d438f4a9697ac48bce7c3303c59492ffedeec54fa30aa1ba92139206` and `11de5dca42b4164d8e61fb3e46cce58f78e81165af2238f9bfdfdf1bdadcd84b`.

## Synthetic support, room delivery and retrieval

At `deeae19185437c7a9dd5335167fcf959508d80b2` the [support study](SUPPORT-STUDY.md) passed eight native checks and two browser checks. It regenerated the original camera pairs for both seats and reproduced the resumed take. Both gated analyses exited 1. All eight comparison files retained the original fitted motion bytes. Of the original 112 loaded hand samples, 98 were buried. Three of the eight pair and role combinations had connected alternatives across fourteen loaded samples each with no intersections or uncertain surface signs. The alternatives were on the first seat for Chad and Dale, Wrecking Ball and Chad, and Dale and Chelsea. The other five lacked a complete loaded path.

Only Chad and Dale preserved the approach without adding an individual overlap. The alternative moved by up to 246 mm, peaked at 59.85 mm per step and retained 16 inherited transition overlaps. The maximum distance to the surface after fitting was 0.821 mm. The remaining two alternatives had 27 and 24 transition holds. No support study passed for use in gameplay. The generation used the game's original synthetic rigs and no human video.

At `de06ac4e563c084d8eb648dcb89e46f7c141c8df` 38 tests and one ten-minute private Brawl passed. Each client displayed 36,036 ticks over its full interval, about 56.69 and 56.68 frame submissions per second. The clients accepted 241 and 235 starts with zero reported errors. The five successful shows advanced on both clients. Across the narrower joint sampling window the displayed tick counts were 36,036 and 35,924. Each client had 9,039 observed socket frames. The Worker recorded 9,036 batched sends and ended eight ticks short per seat.

At ticks 11,060 to 11,064 the Worker send interval was 89 ms. Chrome measured 533.5 and 486 ms, animation intervals reached 455.9 and 470.2 ms and the test driver recorded 505.5 and 481.2 ms. At 26,956 to 26,960 the Worker sent in 74 ms, Chrome measured 126.9 and 139.7 ms, and the driver saw 462.7 and 464.2 ms. No Worker send interval reached 250 ms. These local runs shared machine resources. The four evidence digests in match, timer, dispatch and show order were `6834269b02c14adf3537023af52029b8e37f6e07f224fa831fc018dd5070c16a`, `91dcdec6d6ef982dc60b3cc025da5f2d55ec35d471897ef0e8e1d9e73e928538`, `ad8e94580ec877b4805e16a2621bfbec962f53fed911e365937c295dd2ed8edb` and `87797d45e75afc09364264e4770d5f28c9a658f59854ac2547397064198c69c4`.

At `b2d16d15935a55560c1ccec36a273d51695dd24b` seven tests passed on the [retrieval comparison](RETRIEVAL.md). The 35 new original episodes supplied 1,172 training windows. The four disjoint test pairs had 753 commonly scorable examples across the primary coordinates. Direct retrieval measured 26.05 mm mean error and supervised retrieval measured 27.70 mm. The mean across rosters favored direct retrieval by 1.69 mm. Learned coverage fell from 806 to 786 scorable examples. Of 624 loaded samples, 623 were held and one had no compatible path. The on-policy control had 147 exact and 176 held ticks. All 104 divergent comparisons were detected. No new policy or motion was activated. Study digest `312e7f2e476eac3d07e1b18fc2c3586a6b8595708f46242d52f784d92a36f371`.

## Standing controls and return to ready

At `3824d5cab7743cca0a60a6260f8ecd39d0e77de1` four checks and a verified [standing browser smoke run](STANDING-PLAY.md) passed. All four desk checks succeeded across Training, Quick Match, keyboard and emulated touch. All six paired local-page cards met their gesture, attack, reaction and follow-up checks. Every one of the twelve full-state histories differed between Node and the browser. The short decision clocks still agreed.

At `dce48ce8994661d686df51b8dd06c2cf98d9b76e` 677 checks, build, modern boundary, art, archive, historical compatibility, timing and contact passed. Of 255 matched Freight Front Kick sequences, 124 scored, 92 were late and 16 struck on the last active tick. At tick 47 to 48, peak ankle and knee movement went from 486 and 497 mm to 48 and 55 mm. Sole rotation changed from 66.39° to 0.24° and maximum motion of the 447 measured skin vertices went from 541 to 49 mm. The minimum sole height over ticks 41 to 48 went from −116 to 0 mm. All subsequent inputs started at 49. The support ankle, arms and 378 historical actor frames were unchanged. Before the ready handoff, ankle peak increased from 213 to 222 mm and the median increased from 133 to 176 mm. A 446 mm block transition remained on Bill at tick 34.

At `98e43fd16cc35cc25a31e507d1e39ecfca5ae0de` fifteen focused checks passed. In 64 comparisons the 39 ordinary cases that went below the floor by 61–127 mm reached the floor without dipping. Peak last-step travel fell from 242 to 103 mm and sole rotation from 51.32° to 0.01°. The other 25 late sequences and all observed knee, ankle and arm paths were unchanged. A second 32-take sample over eight rigs at quarter ticks measured 244 to 103 mm and 51.08° to 0°. Across 198 historic actor frames the fitted output and clothes matched. One mixed 90-tick sequence changed only the right foot on seat 1 at ticks 56 to 61.

At `ed35495dc0519e910b3a83b5806aca752af695e1` the [stabilization audit](QUALIFICATION-MATRIX.md) passed 53 checks, the Freight group passed fifteen, and the broader run passed 83 checks, build, boundary, art, archive, legacy, timing and contact. Its scripted fitted strike sweep found zero holds on 1,380 routes in 319.0 seconds. The first of twenty browser shards observed fifteen cards and held eight out of 23. Fifteen branches disagreed on their decision history and fourteen also disagreed on a booked result. Discovery had 23 and 27 gaps for the two seats. Later attempts encountered failed WebGL creation and a missing submission. These attempts remain incomplete.

## Numeric reproducibility and graphics interruption

At `c10c11e4af45bf6c4a6c7097469c8ca43053cca0` the five arithmetic tests passed. The private comparison ran 912 branches and 142,352 ticks per mode on Node 26.15.1 and Chromium 159.0.8154.113. It used one in-memory build transforming 22 current source modules. Digest `22be0ff4d12cd5a2a8f263bd284d2009eed1c6273d31f8ffb0f06c57788b77c7`.

| Mode | Full-state differences between engines | Decision differences | Full-state changes from ordinary Node / Chromium | Decision changes from ordinary Node / Chromium |
| --- | ---: | ---: | ---: | ---: |
| Native | 879 | 314 | 0 / 0 | 0 / 0 |
| Near axis | 83 | 7 | 838 / 0 | 310 / 0 |
| Geometric | 0 | 0 | 879 / 18 | 313 / 2 |

The two changed browser decisions were the unguarded Crane High Palm on seat 0 at tick 286 and Seam Punch on seat 0 at tick 309. The isolated geometric method took 10.55 seconds in Node and 8.08 in Chrome versus 10.46 and 8.28 seconds for native, excluding digesting, IPC and drawing. A single paired run cannot establish a speed difference. The new [direction host](STANDING-PLAY.md#isolated-keyboard-authority) at `66916e41cecf22fb14792bbdffe97a4a4c8879cc` passed eleven checks on Node 24 and 26. Both opt-in WebGL tests were excluded from those commands. No existing tape, rules version or room switched arithmetic.

A separate program run on `8825edb67da5d2f7a42a2068eb5b356d505d9df2` recorded a real graphics failure in the saved Adrenaline replay. ANGLE Metal reported that it failed to allocate host memory. The context was lost and the last observed game tick was 1,612. The loss count was one with zero restores. A guarded touch Kick case also lost its context. The live focus test lost and regained it. Other cases failed to create a renderer. No attribution to a specific allocation or to a player's earlier report follows from this observation.

The [recovery candidate](../controls.md#recovering-the-arena-display) at `63b38767f7a9303a34ea712cbe89ea46c772994b` passed 74 focused checks, 3,285 control checks, build, modern boundary, art, archive, legacy, timing and contact. At `38668a4a61bd804b6337febc9f948b814d9a11ae` the startup path passed 197 focused checks, build, modern boundary, art, archive and legacy. Browser discovery listed nine scenarios at this point. Execution of the new cases requires independent WebGL evidence.

At `f568c35c346fbcf0fdfcd644dd2a969e06d02ce8` the restricted [synthetic-study retirement](LEARNING.md#retiring-a-dedicated-synthetic-study) preview identified five matching files and a separate independent seed reservation. Sixteen focused checks and a broader 33-check group passed. A preview deletes nothing.

At the last integration check shared main was `a627ed65a26437f89c165357751a8506450259e7` and local main was `c10c11e4af45bf6c4a6c7097469c8ca43053cca0`. More recent candidates were under separate review. The declined connected rollout remains separate from local source checks. No user acceptance or release approval has been recorded.

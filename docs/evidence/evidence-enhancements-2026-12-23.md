# Evidence-surfaced stabilization enhancements — December 23, 2026

**Merged-status update — December 23, 2026:** [PR #122](https://github.com/mbarbine/plathorm-FRWF-2/pull/122) merged as [`bc6e0cf7ea52e0401867d8ae92c7a5105b33f121`](https://github.com/mbarbine/plathorm-FRWF-2/commit/bc6e0cf7ea52e0401867d8ae92c7a5105b33f121). The draft/separate-from-main status at submission is superseded. The validation results below retain their original source attribution and failures; the merge supplies no missing qualification or release approval. The subsequent [polling batch](evidence-polling-2026-12-23.md) records candidate `5b22b891` and its separately executed checks.

**Historical submission status:** PR #122 was submitted as a draft because its original browser/visual qualification was incomplete. The repository's `AGENTS.md` required qualified runtime before merge/deployment. This historical record does not relabel those failed or unrun cases as accepted.

Runtime candidate: [`0a215aa874c558392172012a4fb76d6a1d048e35`](https://github.com/mbarbine/plathorm-FRWF-2/commit/0a215aa874c558392172012a4fb76d6a1d048e35), based on `8db1a4735285e61f1b13c84ad4c411278d6f1882`. Package 0.5.1, rules 39. This record covers four previously detached corrections from the saved qualification evidence. It does not mark a whole move, F00–F10 batch, user pass or release accepted.

## Changes and their scope

| Correction | Evidence that prompted it | Integrated behavior |
|---|---|---|
| Guard/head clearance | The original guard fitting gate recorded a palm only 83.6129 mm from the opposing head in its Mondo/Chad witness, below the unchanged greater-than-100-mm requirement. | [The existing guard pose pass](../../src/tie-pose.js) retains palm separation, then moves an offending hand along its authored outward direction beyond the connected head/opposing-palm exclusions. Work is bounded and uses the existing anatomical wrist solver. No authority, head position or root position changes. |
| Open Gym pause ownership | In the retained browser baseline, queued Punch IDs 3–5 survived Pause/Resume and later started without fresh combat input. | [The input path](../../src/main.js) consumes the existing one-shot neutral command in both ordinary controls and Gym practice. The Gym's raw sampler, active seat and existing simulation boundary remain intact. |
| Five retained combination finishers | Five existing move IDs lacked selectors in the current expanded local recipe book. | [The catalog](../../src/modern-combo-catalog.js) adds PKPKK → `hook_kick`, PPPKK → `jumping_roundhouse`, PPKKK → `rolling_thunder_kick`, PPPPKK → `roundhouse_high`, and PKPPP → `stiff_arm`. These routes belong to **Open Rules Exhibition**; ordinary and archived recipe books keep their existing behavior. [Player sequences and limits](../controls.md#five-finishing-combinations-in-open-rules-exhibition). |
| Truthful presented-camera records | A selected camera cue was insufficient evidence that the final rendered frame actually presented its contribution. | [Camera evidence](../../src/cinema-evidence.js) is staged during the real draw and published after successful final rendering with an advancing frame counter. Failed draws remain historical; portrait/tabletop delegates suppress claims about another camera. This adds observation, not a camera-behavior change. |

The graphics preset, render dimensions, original assets, effects, animation durations, fixed authority clock and archived source remain outside these corrections. The [specific user guide](../USER-TESTING-EXPECTATIONS.md) is synchronized with the latest saved guide; its reference source remains the source used to write the specification, not a claim that the runtime candidate has passed it.

## Recorded native and fitted checks

The production build passed. All 185 shipped public assets and the dependency lockfile are byte-identical to the base. A Vite large-chunk advisory remains; no warning limit was changed to hide it.

These are scoped command results, not a count of uniquely qualified moves. Raw logs and receipts are retained outside the repository. Checks ran on the reviewed source later pinned as the runtime candidate; where a run began before the pin, the source-attribution receipt and before/after input digests establish that distinction.

| Scope | Recorded result | Evidence and limits |
|---|---:|---|
| Guard regression and existing guard components | **18 passed; 0 failed/skipped** | `guard/guard-components.json` and log. Covers the strict witness, continuity, segment/bend constraints and existing guard behavior. |
| Original `npm run test:contact` | **67,320 source-defined guard poses; 180 cover cases; exit 0** | `guard/contact-gate.json`, log and `source-attribution-addendum.json`. The cover run observed 21,810 frames. These are fitted/native checks, not rendered acceptance. |
| Presented-camera evidence and adjacent camera/quality checks | **71 passed; 0 failed/skipped** | `camera/cinema-evidence.log` contains 17 boundary cases; `camera/camera-integration.log` contains 54 integration cases. Component renderer doubles do not establish real GPU presentation. |
| Combo catalog and native earned journeys | **51 passed; 0 failed/skipped** | `catalog/summary.json`: 21 original boundary cases plus 30 new journeys. Five routes × two seats × hit/block/real interruption; original spawn, one start cost, correct target/press/instance, recovery, fresh Punch and exact command replay. The new journeys use Chelsea/Wrecking Ball and commanded defenders. |
| Integrated controls regression | **465 passed; 0 failed/skipped** | `integrated/controls.log`, run against clean `0a215aa8`. This overlaps some focused cases and is not added to them as a unique-test count. |
| Runtime boundary, art and legacy checks | **All three commands exited 0** | `integrated/summary.json`: nine modern entrypoints, original art verification, both historical sample paths for rules 1–37 and ten archived snapshot scenarios. |
| Adjacent input/continuation behavior | **35 passed; 0 failed/skipped** | `gym-adjacent-native.log`. Native surrounding regressions support the ownership change but do not substitute for its real Pause/Resume browser case. |

The catalog corrections preserve all sixteen earlier extension recipes. The reviewed test updates account explicitly for the local PPKK parent of PPKKK, retain duplicate rejection and exercise the earned route; they do not relax contact, defense or prefix requirements.

## Browser and visual adjudication

Both committed browser cases ran against clean runtime candidate `0a215aa8` in Chromium 158.0.8127.0 using ANGLE/SwiftShader. The process exited 1: **two failed, zero passed, zero skipped**. The separate guard capture also failed its unchanged first-frame limit. These results retain the existing requirements; no deadline or quality setting was relaxed.

| Required observation | Current disposition |
|---|---|
| Training camp Pause/Resume ownership, recovery and fresh Punch at unchanged High detail | **FAIL.** Pause tick 81 retained IDs 3–5; all canceled once with `ownership` at tick 82. The last recovery observation reached tick 126, with the player ready, stationary and not guarding, but the unchanged 15-second requirement demanded tick 153. The later fresh-Punch probe was not run. Final screenshot also exceeded ten seconds. `browser/ordinary-training-boundary.json`, summary and trace retain the actual observations. |
| Open Gym Pause/Resume ownership, recovery and fresh Punch at unchanged High detail | **FAIL / boundary not established.** The ready observation arrived approximately 154.8 seconds after navigation. All five trusted Punch down/up pairs were delivered around 175.5 seconds, but the first owned-queue observation hit the original 180-second test limit. No actual Pause or cancellation result was established on this integrated run. `browser/open-gym-boundary.json` and trace preserve the failed precondition. |
| Guard correction, normal-speed and side/reverse rendered contact at unchanged quality | **FAIL / capture unavailable.** Exact baseline history replayed for 120 ticks in two fresh pages. The candidate Apron scene initialized, but draw plus PNG capture exceeded ten seconds at frame 0. Zero images or live camera-frame records returned; other angle/seat views were not run. Original quality and all 185 public assets verified. `visual/results/guard-integrated-01/receipt.json`. |
| Added Open Rules recipes through public inputs and continuous rendered contact/recovery | **NOT RUN on this integrated candidate.** Native route tests do not close this layer. |
| Nine cinematic situations joined to current, successfully presented camera evidence | **NOT RUN.** Component checks do not close this layer; the guard capture returned no live cinema observation. |

The guard capture failure aggregates drawing, framebuffer readback and PNG serialization; it does not isolate their individual costs. The browser cases reported no page or GLB/GLTF/WASM request errors. Full recovery/fresh-input acceptance remains open.

The two committed ownership cases retain a 15-second recovery horizon, 1280×800 CSS viewport, 1600×1000 drawing buffer, High detail, shadows, normal motion and 1× pace. Their read-only observer adds overhead; they make no normal-frame-rate, physical-focus or physical-device claim. See the [runbook and camera join](../TESTING.md#december-23-input-ownership-and-camera-evidence).

## Remaining program gates

Full integrated source/browser qualification, complete existing move accounting, original-quality continuous motion, 10-minute active combat, 30-minute rematches, physical controllers/touch, native-GPU/Safari, WAN, human review and production/rollback evidence retain their existing requirements. The older combat-review stored-reference drift remains a separate open issue; no golden file has been rewritten to conceal it. Engineering acceptance, user results and release approval remain distinct. No full user-testing invitation or release authorization is recorded here.

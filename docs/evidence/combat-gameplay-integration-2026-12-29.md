# Combat fidelity, Motion Lab and gameplay learning — December 29, 2026

Qualified source candidate: `b8ebab16f1823352dbeca01439f74001553055e4`, tree `f28c0cb2d69b9c87018ab0bf42fd8bef30c287a7`. It preserves current main `e7852c9b041d61eaa00eff66e1093b20a97f4b43` and the earlier detached integration candidate. The 38 intended source/test changes preserve every other Git tree leaf. All 3,190 materialized source files match their planned blobs. Runtime bytes are identical to parent `f8e3e8c5bcd21c7923f093959b0fd1c4a6e56c04`; the only later change completes a pre-existing runner-test fixture. The production build, Worker dry run, match card and actual browser evidence use those same runtime bytes. The subsequent publication commit changes documentation only.

This is a scoped engineering/source integration. It does not establish a clean final full `npm test`, F00–F10 acceptance, native-device qualification or the user's acceptance. Final publication identity and Cloudflare delivery are recorded separately.

## Observed defects and corrections

The user reported punches registering in the interface without readable fighting. The investigation distinguished accepted commands, resolved contact, rendered movement and lesson completion.

- **Wrong strike clock:** `exchangePaint` used raw anticipation while current simulation/pose uses `moveAt` timing: jab/high punch 9→8 ticks, heavy punch 16→8, uppercut 18→12. Combat-clock now accepts a rules-aware resolver, retains map compatibility, and main supplies `moveAt`. The authored-apex scheduling probe changed from 0/20 matching samples to 20/20. This is scheduling evidence, not universal device playback acceptance.
- **Missing public-frame confirmation:** public wire/highlight frames omitted confirmation used by the renderer. `combatPresentationFrame` derives presentation-only confirmation from a matching current-action outcome, including action start/instance and attacker/target. Real Chelsea→Atlas and Sonny→Dale wrist discrepancies of 0.0940648296 m and 0.0823849517 m became zero. Damage, authority and the 91-field wire contract remain unchanged.
- **Fractional first-contact loss:** strict `reaction.t === tick` dropped a real confirmed knockdown immediately after its integer tick. The renderer now admits only the matching event’s `[t,t+1)` interval. A 9→9.001 probe reduced the wrist jump from 0.224857 m to 0.000005363 m; next-tick expiry remains intact.

## Motion Lab now supports gameplay

“Motion Lab · Save the Slam” uses ordinary approach, Grab, Slam and guarded-counter commands. The chosen player stays controlled after the defender-seat cast reversal; Reset preserves the card. Practice is excluded from learning history. The lesson waits for first input, says “Hold Guard to begin,” then uses the unchanged 60-tick lead-in. Cue changes publish at both legal-window boundaries even without a new event. Completion requires a real reversal and both fighters recovering; accepted input alone earns no success.

Finished bouts can open `/motion-lab?replay=<id>`. The host requires an unexpired rules-39 singles command tape and durable retention of the same identifier/deadline before navigation. Legacy tapes are rejected at compatibility admission; the validator is unchanged. The lab reconstructs the exact recorded options, roster, custom designs and venue, verifies opening and terminal authority, then exposes six-second windows with one-second pose preroll and a 16 MiB snapshot bound.

The game renderer supplies actual event review, stepping, slower playback, camera angles, reduced motion and blood controls. Labels describe reconstruction using the current renderer, not captured video. Missing, unsupported, corrupt and expired recordings fail visibly without a scripted substitute. Nothing is uploaded. The authored fitting lab remains the default route: all eight original episode JSON fingerprints matched, the default viewer body changed only by its route branch, and its stage stayed untouched.

## Real, bounded CPU learning

Fresh eligible local singles cards can use versioned `brain-v2-learning`. Only resolved CPU punch/kick outcomes enter history, bounded to 16 completed bouts and 64 current-match samples. Each card and recording pins a normalized snapshot. Replays, branches, practice and online cards do not update history; clearing or disabling learning affects future bookings.

Learning substitutes between existing punch/kick proposals after the existing reaction, onset, stamina, range and context gates. It changes no stats and reads no pending player commands. UI counters report observed outcomes and actual substitutions, not model training or improved performance.

Independent unchanged-source seed 67 matched hot/cold authority for 822 ticks, excluding the prior option. At 823, learning changed a punch proposal to `needle_calf_kick` instead of `bamboo_high_slap`; the kick hit cleanly at 834. The eight-tick reaction delay was respected: admitted samples were at 92, 107 and 371. The natural Submission at 2828 replayed to identical terminal authority and learning state. This used a bounded fixture prior, ordinary commands, no source hooks and no injected match state. It made one substitution; adaptation is sparse.

## Verification and retained failures

The final source candidate passed **325/325 focused tests**, zero failures, cancellations or skips, in 46,916.113 ms. The earlier overlapping 306-case run and 20-case runner-fixture run remain retained separately. These include the new presentation, Holly, learning, actual host, replay/drill and recovered lifecycle regressions. The independent final `test:card` completed **252/252 CPU bookings across seven formats**, including both fixed-duration Ironman formats. The modern boundary (nine entrypoints), production build and Worker dry run passed. The existing large-chunk build warning remains unchanged.

The initial broad `npm test`, begun while integration was still evolving, completed **11,221 passes / 28 failures / zero skips / zero cancellations** in 2,316,492.106 ms. It failed its Node gate, so its downstream fight card did not execute; the separate card above is an independently executed result. All 28 initial failures are retained and reconciled to corrected passing regression cases. The last two were pre-existing isolated-runner fixtures that omitted nine of the ten currently mandatory gate files; the real runner and every existing once-only, fail-stop, missing-file and lock assertion remain unchanged. This is not a clean final full-suite pass.

Other overlapping workstream scopes, not additional unique release totals:

- Motion drill/replay: **122/122 passed**, zero failures/skips. Coverage includes 23 roster identities across both seats and lab/live policies, the actual host observer contract, expiry, cancellation and full-tape verification.
- Result-to-lab host handoff: **9/9 passed**, including a genuinely migrated rules-39 singles legacy tape rejected without a handoff save/navigation or changes to retained bytes/deadline.
- Fidelity confirmation: **108/108 passed**; subsequent cue checks **40/40**. An earlier broad 140/140 run preceded final fractional/flight coverage and is not exact-final-source proof. Separate original-skin sweeps covered 138 cases with minimum measured hand travel 0.150362 m; these are CPU rig measurements.

The latest six-case Browser5 run formally finished **3 pass / 3 fail**. All three failures were the unchanged ten-second screenshot deadline for Chad live, Holly live and Motion Lab drill captures; functional assertions and cleanup passed. Browser4 had captured the actual reversal successfully, and the same-browser natural completed replay capture passes consistently. Preserve these distinct runs rather than replacing failures with later passes.

Earlier evidence also records the missing cue-transition defect and autoplay readiness problem. Four observer-contract regressions failed before the notification fix and passed afterward. First-input readiness preserves the original lead-in and counter legality. The initial local-punch cleanup incorrectly clicked the intentionally inert mast Home link; the public exit is Pause → Match desk. No screenshot deadline was expanded or quality reduced to obtain a pass.

## Holly clue and replay compatibility

The user recalled “Holly Claw” and a red hat. `holly_claw` exactly matches the roster name, and its original gear adds a backwards dark red cap. This is the strongest supported candidate, not confirmed identification of the original bout; custom characters remain possible.

Targeted CPU work passed two tests covering 42 Holly cases: 36 original routes across seats/outcomes plus six custom jabs. Measured original hand travel ranged 0.171965–0.559299 m; cap attachment, wardrobe geometry and cloned-rig isolation checks passed. No Holly-specific production defect was reproduced. The targeted browser case registered physical J→jab, action instance 1, three rendered frames, motion/peak telemetry 0.67719/0.36313 and tick 67, at Cinema with normal motion and no faults. Its live screenshot still timed out; this telemetry is not a substitute for that missing capture.

A separate exact-runtime browser probe recorded an ordinary Dale/Holly bout in Chromium, verified its full command tape in Motion Lab, and captured ticks 105 and 115 at Cinema quality and normal motion. At tick 115, Holly's real `volta_hook` event resolves a 4.7-damage head hit; the natural bout ends by Pinfall at tick 417. Both before/contact captures passed the unchanged 10-second deadline, in Close detail and Side views, without page errors. Direct inspection of the Side view shows both original bodies, Holly's stance/arm movement, hand at the opponent's head, and the matching impact flash. These successful reconstructed frames do not relabel the failed live capture. The first diagnostic sent `input` to a slider that commits on `change`; its 60-second wait failure is preserved separately and the probe was corrected without changing runtime.

One cross-runtime replay probe differed only in a terminal angle: Node `4.066634921503162`, Chromium `4.066634921503161`. Replay validator, playback and library files are byte-identical to the consulted base. The new viewer uses that existing strict checkpoint contract. Same-engine browser recording and full replay passed; cross-engine bitwise compatibility is not established. The numeric divergence itself was not dated by a baseline cross-engine run.

All browser evidence used Chromium 158.0.8127.0 with SwiftShader; the pinned Playwright package is 1.66.1. Browser functional/capture runs overlapped the broad geometry suite and are not valid performance benchmarks. No native FPS, press-latency improvement or hardware smoothness is claimed. Native devices, two-device/WAN play, endurance and human playtesting remain open. The public production page was unavailable to the cloud browser (HTTP 403); exact-commit delivery checks do not replace live served-byte or user-device observation.

## Usage

- In Practice, choose **Motion Lab · Save the Slam**. Hold Guard to begin, then use the guarded Grab at the counter cue. Success requires the actual reversal and recovery.
- After an eligible completed singles bout, choose **Review in Motion Lab**. This requires its retained local command recording; review preserves the original 12-hour deadline.
- In Customize match, **Local CPU learning** enables the bounded local feedback loop for new singles bouts. **Reset learning history** clears future-booking history. Existing matches and recordings retain their pinned choices.

## Evidence

The Library evidence bundle retains the source pin and file hashes, initial and focused logs, all failure reconciliations, actual learning proof, Motion Lab replay/retention checks, Holly measurements and browser metadata, and build/card receipts. Screenshots are kept locally for visual inspection and are not included in the Library bundle. Original assets, archive files, input runtime, package lock and deployment configuration were preserved.

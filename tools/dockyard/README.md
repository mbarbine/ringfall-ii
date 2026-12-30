# Dockyard Motion Lab

The [synthetic video workflow](../../docs/renaissance/MOTION-PIPELINE.md) describes the built lab, two-camera CLI, practice review and time-limited files. The [landing study](../../docs/renaissance/PHYSICS-CONTRACT.md) runs alongside the recorded solution. For this engineering cycle use newly rendered original calibration footage only. The historical public route below has its own deployment record.

Compare the same legal exchange on Chad and Dale, from approach through both returns to control. [Open the live lab](https://frwf2.ja1.io/motion-lab) or use the offline server below. Both run the same browser code. Use only synthetic or authorized non-sensitive samples on the public site. Keep private footage on the isolated local server. The public build bundles the browser dependencies and strips the development import map. Verify it with `node tests/dockyard/route.mjs https://frwf2.ja1.io/motion-lab`. The production game, network protocol, replay rules and packaged assets are unchanged.

```sh
node tools/dockyard/serve.mjs
```

Open [Motion Lab](http://127.0.0.1:4179/) in a WebGL2 browser. Use a different port as the first argument if necessary. Stop with Ctrl+C. This server binds loopback and serves an allowlist. It has no upload handler. Keep media, annotations, evidence packages and any real derivative outside **all** checkouts, served directories, caches and build artifacts.

Choose Slam or Reversal, the initiator, and walk-in or close start. Scrub to zero, play once at 1×, then investigate the marked moments. Space toggles playback. Arrow keys move one tick. Drag to orbit, shift-drag to pan, and scroll to zoom. Try Grip detail, Footwork, Overhead, Face detail and the cinematic camera. Switch to Ringside for manual control. Reduce motion suppresses automatic camera movement and speed changes. Blood is off. The lab uses its own neutral stage, not the live arena or a device performance benchmark.

| Track | What drives it | Use |
| --- | --- | --- |
| Original fit | Chronological `poseCard` on the actual fitted models | Reference for the exact command tape |
| Guide only | Same poses plus eligible directions from the paired guide | Isolate the guide before contact corrections |
| Rig transfer | Same guide, fixed-length IK, support and hand fitting | Inspect the corrected presentation and its failures |
| Skin study | Experimental Slam solver allowed to offset both wrist goals | Check the tradeoff between visible mesh crossings and lost goal fidelity. Always held |
| Earlier comparisons | Wrist guide on a reviewed reference, or original ankle-proxy support experiment | Reproduce the earlier comparison separately |

The default guide uses the Chelsea and Wrecking Ball rigs replaying the same scripted exchange. This is a **synthetic control**. Toggling tracks retains the same tick. A guide can influence selected free axes or limb swivels. The game owns action legality, roots, hits, life, timers, reversal windows and recovery. The camera reads the highlight and exchange-cinema curves. All variants retain the full exchange and 18 ticks after both players are ready.

## Play the counter

From the same viewer, select **Play the counter** and **Start round**. Detach any local reference first. The exercise uses only game poses on the original fitted rigs. You defend against the Dockyard Slam.

- Choose **Learn** for half-speed cues, **Match** for full speed or **Read the move** for full speed without the timing prompt. The clock still advances in 60 Hz match steps.
- After a visible tie-up, press **G** or tap **Guard + Grab** once. The button sends the existing guarded grapple for the next available tick. Earlier presses do not buffer. The exercise listens on ticks +1 through +28. The legal reversal interval is narrower and depends on the initiating seat.
- After both players recover, change takes at a common tick, seek to the decision or recovery and enable the lavender skeleton. The other rig disappears at its own endpoint. Cinematic framing follows one take, with slow motion and camera movement disabled by Reduce motion. The live attempt always uses fixed ringside framing.
- Under **The replay**, select any different grab tick or no grab and choose **Compare**. Inspect the receipt even if the winner stays the same. **Inspect movement** seeks to the first difference of at least 1 cm among hands, feet, pelvis, chest and head on either rig through the first changed input +45 ticks. Absence of a crossing is specific to those samples. **Check poses** cycles suspected handoff snaps, showing recovery first and shared opening warnings once.
- **Retry** keeps the same scripted opening. **Next round** rotates the initiator, starting distance and delay. The order is reproducible. Interrupted decisions are unscored. A frame above 150 ms during the decision pauses the exercise. Return to review with **Esc** or **Motion review** to clear the session.

The branch is a replay of one altered response from a new match. Both takes must agree on the original opening, all attacker commands and the state, events and fitted poses up to the first differing command. Every prediction is checked against an independent timing sweep using the existing game. The scripted evaluation has no access to your attempts. See the [architecture, next experiments and owner gates](../../docs/architecture/PLAYABLE-MOTION.md).

## One pipeline, distinct jobs

| Existing owner | Reuse in Dockyard |
| --- | --- |
| [AI Training video, motion, native comparison and review](../refinement-video/README.md) | `pipeline.py` calls the original five stages or verifies the complete job. `packet.py --inventory` inspects all supplied candidates. Select the actual comparison clip. E01 is a default, never proof of action equivalence. The BVH adapter, proxy glTF exports and original viewer stay upstream. |
| [Native motion and fitted review](../../docs/evidence/ai-video-pipeline/NATIVE-FITTING.md) | `exchange.py` calls `native_run.native_pipeline` or verifies a matching native job, preserving the raw fit, optional authored support, vertex audits, native viewer and skinned GLB. The native fit and GLTF exporter are reused when identities agree. |
| [Gameplay](../../src/simulation.js), [replay](../refinement-video/runtime-adapter.mjs) and [grip tooling](../grip-continuity.mjs) | `episode.js` issues ordinary inputs from a fresh match. `review.mjs` replays the tape independently. `fit.js` and `native.js` cache the chronological solve including face, fingers, gear and hair, then verify cold reverse playback. |
| [Native candidate contract](../refinement-video/native-review.mjs) and [skin audit](../refinement-video/native-skin-audit.mjs) | `bridge.mjs` folds non-bone ancestors into the pelvis in the fitted parent space, retains the ordered local rotations of all 46 bones and audits engine, guide and corrected tracks against the same fitted capsule. `--export-glb` round-trips the animated game take too. |
| [Combat atlas](../combat-fitted-review.mjs), [grip sequence](../grip-sequence.mjs), [paired audit](../../src/pair-motion-audit.js), [contact patches](../../src/contact-patches.js) and [segment distance](../segment-triangle-distance.mjs) | Keep existing game and historical fixture checks independent. `geometry.js` and `surface.mjs` add CPU skin distances and explicit mesh crossings to this paired comparison. The strike, clinch and cloth checks still test their respective contracts. |

The [FRWF1 preservation pin](https://github.com/mbarbine/platphorm-frwf/tree/7b11c651b4d881f51f0581bfc4b0b412e327d2b7) informs these choices. The [legacy skin tests](https://github.com/mbarbine/platphorm-frwf/blob/7b11c651b4d881f51f0581bfc4b0b412e327d2b7/src/tests/helpers/skinnedContact.ts) use indexed, dominant-weight hand and boot geometry. This pass builds fitted triangles, prunes distant pairs and measures the remaining surface pairs. The heel/toe split, brace → gather → rise and grip-before-fingers ordering follow the old `soleContactPoint`, `recoveryMotion` and `contactHands` ideas. Reuse FRWF2's existing [heritage hand poses](../../src/heritage/handPose.js), boot construction, joint limits, IK and game dressing. Never transplant old vertex indices, old rest transforms, the proposed −Z skeleton, runtime rules, or archival media. FRWF2's review uses right-handed metres, +Y up and +Z forward.

## Reproduce a complete run

Use the repository's locked Node dependencies, the [optional Python environment](../refinement-video/requirements.txt), FFmpeg and FFprobe with H.264 support. Browser checks use Playwright and a local WebGL2 Chromium with video decoding. Set `PYTHON` and `FRWF_CHROMIUM` if necessary. The [Three manifest](three-r188.json) pins source blob identities for 0.188.0. No dependency installation or remote fetch occurs in the lab.

```sh
umask 077
export PYTHONDONTWRITEBYTECODE=1
export PYTHON="${PYTHON:-python3}"
work=$(mktemp -d)
"${PYTHON:-python3}" -B tools/dockyard/pipeline.py --suite --export-glb --out "$work/controls"
"${PYTHON:-python3}" -B tools/dockyard/pipeline.py --verify "$work/controls"
node tests/dockyard/capture.mjs "$work/takes"
for kind in slam reversal
do
  take="$work/takes/$kind"
  "${PYTHON:-python3}" -B tools/dockyard/pipeline.py --source "$take/source.mp4" \
    --reference "$take/reference" --binding "$take/binding.json" \
    --authored-floor-support --probe-gaps --export-glb --out "$work/run-$kind"
  "${PYTHON:-python3}" -B tools/dockyard/pipeline.py --verify "$work/run-$kind"
done
```

The no-input run defaults to two controls. `--suite` covers both outcomes, both seats and both openings. `--surface-fit` is a separate Slam study. Capture generates two silent, 30 Hz projected roster takes with deliberately missing landmarks. It does not run a detector. Use a fresh private output every time. `--verify` checks local identity and consistency, not a signature, visual quality or clearance to release. Preserve the source deadline on every derivative.

Each complete run records revision, tree, tool and dependency hashes, dirty state, matched input hashes, permitted output inventory and explicit ineligibility. Inspect `N-report.json` for engine, guide, transfer, skin, hand contacts, handoffs, support, jerk and source residuals. `N-motion.json` joins local and world transforms, cue indices, per-tick edits and distances. `N-episode.json` records legal commands, events, state identity and kinematics. `N-{engine,guide,transfer}-native.json` and the corresponding skin audits are separate. Native GLB reviews carry the capsule geometry. The browser also recreates live dressing and shader state. A GLB cannot certify shader displacement, facial fidelity or runtime frame pacing.

## Review a video without a pose bundle

Start with a local file approved for this use. No downloader or external inference service is part of the repository. Determine the SHA-256 and decoded size including any display rotation. Store a specification outside the checkout. The following example uses a placeholder digest. Use the original deletion deadline and replace every illustrative value. Use an empty `windows` array if no moments have been reviewed.

```json
{
  "schema": "frwf2.dockyard.source-windows.v1",
  "source_sha256": "<64 lowercase hexadecimal characters>",
  "size": [1280, 720],
  "expires_at": "<original UTC deadline in ISO 8601>",
  "windows": [{"id":"attempt","start":20,"marker":105,"end":169,"uncertainty":4}]
}
```

```sh
"${PYTHON:-python3}" -B tools/dockyard/pipeline.py --source /private/take.mp4 \
  --measure-only /private/windows.json --out /private/new-intake
"${PYTHON:-python3}" -B tools/dockyard/pipeline.py --verify /private/new-intake
```

This calls the existing `video.run_video` with **zero clips**, producing the ordinary full-frame measurements, PTS, coverage, candidate shots and EDL. The sidecar `intake.json` labels every frame unsupported for pose. Windows are ordered, non-overlapping, zero-based half-open frame intervals. The marker is a human timing estimate with symmetric uncertainty in frames. It can bracket a viewpoint change. It does not infer action equivalence. No guide, training labels, character movement or new media are produced.

Use **Add local reference**, the original file and `intake.json`. Select a bookmark for side-by-side timing, or switch to overlay and adjust opacity. A marker aligns to the game event for inspection only. Timeline seeks use decoded PTS relative to the first picture. Outside the window or within a flagged clock gap the comparison is hidden. Unannotated video alone can also be manually offset with an explicit deadline. The browser limits inputs to 512 MiB video and 32 MiB JSON, checks the supplied digest and dimensions, and drops the reference on expiry. Current review permission is a separate requirement.

`intake.py` retains upstream peaks, individual change candidates and timing gaps. A local guard checks absolute luma change ≥18/255 and histogram distance ≥0.10 against twice the median change over 3–5 adjacent samples on either side. Neighbors stop at gaps or 250 ms. Isolated bright pulses and returns are flagged separately. The same flags block interpolation in annotated jobs. Flags can overlap. Cuts, flashes, duplicates, camera motion and occlusion require visual adjudication. These thresholds are conservative heuristics with no established precision or recall.

## Review a video with paired evidence

Reuse existing verified jobs wherever possible.

```sh
"${PYTHON:-python3}" -B tools/dockyard/packet.py /private/job --inventory
"${PYTHON:-python3}" -B tools/dockyard/pipeline.py --job /private/job \
  --native-job /private/native-job --binding /private/binding.json \
  --source /private/source.mp4 --probe-gaps --export-glb --out /private/new-review
```

Pass matching `--authored-floor-support` when reusing the supported derivative. Omit `--native-job` to build the new native job. A fresh reference bundle uses `--reference` and `--source` instead of `--job`. See [comparison and fitting prerequisites](../refinement-video/README.md). Existing material must remain unexpired and pass the upstream integrity checks. A malformed, incomplete or conflicting package should fail, never silently fall back to a new demonstration.

Copy the `binding.json` from a generated control as a format example. Use the real clip ID, source digest, actor IDs in Chad/Dale order, verified anatomical `near` sides, yaw in degrees, event, initiator seat, opening, source type (`synthetic` or `authorized-video`) and an opaque rights reference. A reference token is a reviewer assertion and cannot establish permission. Keep supporting documents private. Use exactly one timing domain.

- `source_frames` provides original decoded frame numbers. The receipt reports the selected candidate indices and timing residuals.
- `anchors` provides directly reviewed 60 Hz candidate indices. Both actors need source support at each anchor. Use Tie-up, Lift and Impact for the Slam, or Tie-up and Reversal for the counter. Approach for walk-ins and Both ready are optional. Keep every label in chronological order. There is no extrapolation of unsupported tails.
- `hold` excludes ambiguous original source frames. Set `max_gap` in seconds, default 0.05 and at most 0.10. The contact neighborhood is capped at 0.04 s. Camera changes, missed source samples, rapid turns, ambiguous crossings and absent landmarks constrain interpolation independently of phase timing. Artificial handles remain synthetic. Never stretch an incomplete lift to an arbitrary clip length.

Inspect `source-frames.jsonl` and `source-ledger.json` for coverage by actor, joint, frame, phase, timing and contiguous gap. The native source job supplies fitted directions. A bounded image-plane estimate can inform supported axes. Depth, side assignment, twist, authored support and contact remain independent assumptions. Projection residuals are screen-space proxies. `--probe-gaps` uses bounded, forward/backward patch matching and withheld samples away from contacts. It records proposals and linear baselines separately, and never overwrites observations or silently changes the fitted solve.

Attach the verified `reference.json` to its exact video in the matching opening, seat and branch. On a paused, decoded, source-linked whole frame, choose actor and joint. Click the image to mark or withhold the point. Export review notes. Pass the sidecar back with `--annotations` for a separate review ledger. Notes require matching IDs and PTS. They never replace the input tracks. The earlier `packet.py --clip` workflow remains available for visualization-only comparisons.

### Candidate disposition

Private counts below are author reports. The actual inventory command emits one record per supplied clip and preserves separate supported, proxy and source-window metrics. An inventory from a different source does not establish coverage of the private Library package.

| Evidence | Disposition |
| --- | --- |
| First v2 Library delivery | Reported 61 pose-guided frames of 2,161 decoded (2.82%), 12 silent exports and nine guides. Pose-guided includes inference. No private manifests, execution report or corrected preview are bundled. |
| E01 | Default comparison selector. The upstream [plan](../../docs/evidence/ai-video-pipeline/PLAN.md) describes a fitted 450-frame audit and increased mismatch after support. Repeat on the actual receipt before qualification. A synthetic E01 fixture is a different take. |
| E02, E03, E04 | Render grouping in `render.py`. Verify each identity, coverage, binding and quality from the actual job. |
| G02 | Explicit hold. Initial reported jerk increase 7.1%. [658a3ee](https://github.com/mbarbine/plathorm-FRWF-2/commit/658a3ee838d6a68568279e75505a96055f9049bf) reports supported-body jerk 12.19% lower than the preceding output after scoring post-grounding. These use different comparisons. Both require the private artifacts to reproduce. |
| Remaining slots | Unverified. Do not infer names or eligibility by counting fixture IDs or render filenames. |
| DEMO_SLAM and DEMO_COUNTER | Synthetic projections for an end-to-end regression. Keep the direct, missing and inferred counts separate from human coverage. |

The native source stage can supply a record for every local rotation even when many are rest values. The game take supplies additional motion from its procedural pose. Neither stage turns inferred depth, contact, a filled gap or a generated 60 Hz tick into a measurement.

## What the measurements establish

- Boot and hand contact compare fitted geometry with the assumed Y=0 mat. The support polygon uses boot vertices within 6 mm, with a signed horizontal margin in metres. Paired torso midpoints and catalogue masses approximate load transfer during carry. They do not establish the true center of mass, impulse or ground reaction.
- During the reversal the bearing window is the existing two-hand waist evaluation. An assumed double stance joins the turn and release. The bounded search advances the trailing boot and tests reachable footprints against the torso projection. A 60 Hz least-squares third-difference penalty smooths the two stride paths before the existing speed, knee and skin constraints. The independent post-fit audit holds any changed bearing window, unknown support or margin below 5 mm. On the waist segment it also holds lost double support, heel or toe drift beyond 3 mm, overlapping opposing sole outlines or a tick with no opposing comparison. A positive separation on an edge normal is a lower bound for the near-plane footprints. It cannot clear a shoe or prove balance. Review residual crossings and snap warnings separately under `comparison.unresolved`.
- One post angle and reachable wrist serve the recovery interval. A dominant-hand skin floor is distinct from a low fingertip. Inspect palm drift, forearm bend, hair, tape, knee, boot, handoff and ready-state residuals independently. Zero vertices under the static plane does not guarantee zero floating or interpenetration.
- Separate exact region checks count hand/target triangle crossings in the selected grip windows. An unsigned zero gap can still mean overlap. The goal-preserving Slam retains such crossings. The skin study may remove them by changing wrist goals substantially. The reversal can retain a rapid facing change. Inspect fixed-speed side views first, including failures. No full-body continuous collision or contact-force validation is claimed.
- `dataset.mjs` verifies scripted engine episodes and fingerprints, checks derivatives, rejects duplicate or conflicting grouped samples and keeps training disabled. `variety.mjs` compares seeded reciprocal bouts and calculates input-response proxies using ordinary commands. A fitted divergence tick is not human reaction time, device latency or an enjoyment score. No live player collection is enabled.

## Tests and evidence

The mandatory `npm test` gate also runs every Dockyard Node `.test.mjs` suite once and refuses to start if the episode, native, response or decision suite is missing. New Node suites in this directory are discovered automatically. The separate Python command honors `PYTHON` when set and otherwise uses `python3`, with the optional environment described above. The Node gate does not install or invoke Python.

```sh
# package.json — focused Dockyard checks
npm run test:dockyard
npm run test:dockyard:python
node tools/dockyard/dataset.mjs "$work/episodes"
node tools/dockyard/variety.mjs > "$work/cohort.json"
FRWF2_NATIVE_SOURCE_MANIFEST="$work/controls/runtime.json" \
  FRWF_DOCKYARD_TAKES="$work/takes" FRWF_DOCKYARD_PACKAGES="$work/run" \
  FRWF_DOCKYARD_SCREENSHOTS="$work/screens" node tests/dockyard/browser.mjs
node tests/dockyard/film.mjs "$work/films"
node tests/dockyard/practice.mjs "$work/practice"
node tools/dockyard/decision-report.mjs "$work/controls" "$work/decisions.json"
node tools/dockyard/decision-report.mjs "$work/controls" "$work/decisions.json" --verify
node tests/dockyard/study.mjs "$work/decisions.json"
```

Run the decision study from the clean, matching source revision. Use separate private output outside any checkout and the control package. Its four no-input controls and 112 interventions use the first four practice openings. Simultaneous input at tie-up is assessed separately in the timing sweep. The compact table stores outcome, receipt, recovery, trajectory hashes and fitted kinematics on key ticks. The episode file above provides full dense examples. The study verifier reconstructs all 116 trials. The negative test checks rehashed mutations. Neither proves consent or qualifies a model.

The browser exercises local, synthetic media only. Film records normal and cinematic takes from the same scripted event with silent, decoded-frame checks. Include the upstream Python and native suites and the repository's gameplay, replay, contact, fitted atlas and build checks in any integration decision. Never regenerate historical evidence to hide a mismatch. Verify public build exclusion independently.

The lab grants no release, export, likeness or training rights. Follow [capture policy](../../docs/FRWF-CAPTURE-PRODUCTION.md), access and retention limits including applicable 12-hour rules, and the [project gates](../../docs/FRWF2-MASTER-EXECUTION-PLAN.md). Expiry checks stop processing and playback. They do not delete external files. The evidence custodian must remove those on schedule or withdrawal. For rollback stop the server, detach media and revert only the relevant lab commits on a new branch after checking for subsequent consumers. Preserve existing jobs and worktrees.

### Local image comparison

New image-only intakes include a cells array aligned one-to-one with pts_s.
A pair gives raw and reconstructed mean absolute luma change (0–255) on
the same 64 × 36 grid. A null resets history on first picture, any flagged
boundary or spacing over 85 ms. Older browser packets omit the chart.
The offline verifier pins tool hashes, so verify archived jobs with their
original tools. The extra streaming decode costs time. No full grids persist.

The design adapts platphorm-ascii's compact cells, platphorm-v2a's adaptive
temporal gain, platphorm-a2v's fixed-size time-indexed playback and
platphorm-deascii's edge-aware luminance reconstruction. It does not require
glyph rendering or their runtimes. Use a local production preview and
run node tests/dockyard/signal.mjs http://127.0.0.1:4198/motion-lab VIDEO INTAKE
for windows containing the event at tick 95. Use only permitted local inputs.

For --probe-gaps, compare adaptive_px with proposed_px and linear_px on
the same accepted trials. Only sub-half-pixel analysis corrections shrink
toward constant velocity. This cutoff was selected after examining the
two synthetic controls. Test unseen moves before promotion. Camera motion,
lighting and occlusion confound the image signal. Neither path supplies
combat inputs, ground truth, or new training permission.

## Inverted lift and retained motion

[Public synthetic comparison](https://plathorm-frwf-2.phear.workers.dev/motion-lab?example=lift) · [Methods, limits and screenshots](../../docs/evidence/motion-science/README.md)

To regenerate the owner-approved private motion fixture from the repository root, choose a new output filename.

```sh
python3 -B tools/dockyard/movement.py --derived tests/dockyard/fixtures/inverted-lift.asc --out /tmp/lift.json
node tools/dockyard/serve.mjs 4204
```

On the local Motion Lab page, use **Derived movement** with the new JSON or the stored tests/dockyard/fixtures/movement.json. Keep the default approach and seat. Choose **Save comparison data**. For the alternate floor, use the same local URL with `?reviewVenue=yard`. Compare using the held-out frame inventory.

```sh
python3 -B tests/dockyard/retained.py tests/dockyard/fixtures/lift-audit.json --movement tests/dockyard/fixtures/movement.json
```

For a new permitted video, use the verified image-only intake above with matching tool versions and the existing scientific Python dependencies. Supply fresh annotations following the [fixture conventions](../../tests/dockyard/fixtures/README.md). Replace DERIVED with the original video SHA-256 and use absolute decoded frame numbers for both the cut and every label. Reserve separate holdouts. Review any flash or viewpoint change, split true cuts, and use only authored continuation beyond the selected cut. Use a fresh private path outside the checkout.

```sh
"$PYTHON" -B tools/dockyard/pipeline.py --track-intake "$INTAKE" --source "$VIDEO" \
  --annotations "$NOTES" --out "$NEW"
```

Attach the generated movement.json and original video through Add local reference. The viewer verifies source identity and expiry. Retained derivatives use a different schema with no media binding. The held-out scoring CLI is scoped to the retained lift. New source clips need their own validation data. Preserve original evidence deadlines and keep captures out of Git.

# From synthetic video to a playable exchange

**Scope.** Use a new video of the project's original Chelsea and Wrecking Ball calibration rigs. Dockyard retargets one existing Dockyard Powerslam to Chad and Dale in the original arena. The visible markers come from posed game bones. The decoder must find them in the compressed frames. Matching this known source is a calibration, with a shared game prior. It cannot establish accuracy on people or unscripted wrestling. The retained lift example remains outside this workflow.

## Try it locally

1. Build the current checkout and open `/motion-lab` on loopback. Choose **Build a sample take** where WebCodecs and VP8 are available. The fixed camera films the two original 3D rigs in monochrome with coloured joint markers. Clear **Film the original wrestler rigs** to run the lighter skeleton shot. The browser encodes a silent WebM, decodes the samples, detects the two sets of markers, reconstructs 3D and fits the existing action. Encoding and detection report progress. Keep the page foregrounded. Either browser sample has a one-hour limit and excludes learning.
2. Alternatively use the offline MP4 procedure below. In **Add local reference** choose the first camera's actual video and matching `take.frwm`. Select the same actor seat and approach. Confirm the scope for this source. The digest and available strokes of the action must agree with the build.
3. Compare source, 2D landmarks, depth estimate, fitted pose, support and grip. Step to approach, tie, load, release, impact, recovery and both ready. Scrub the timeline at quarter speed and inspect reverse and low views. Distinguish a missing sample from a measured change. **Landing physics** compares the alternative landing against the fitted rig.
4. Inspect confidence, crossings, body contact, gaps and source alignment. Choose **Approve for this drill** only if local practice is appropriate, or reject the take. The decision export records scope, revision and deadline. Acceptance applies to the current tab and only to eligible poses. Ordinary game saves and the live registry never read it.
5. Select **Play the counter**. Let the first exchange complete. Use the other timing to change the outcome. Approving the take can change the matching poses on the first route. Divergence permanently drops the clip for that trial. Inspect the replay from both sides, check the actual result and step back to the first changed pose. Exit to discard the attempt.

## Pause between ticks

In the local exchange, select **Grip detail**, pause near the lift and choose **Inspect hands**. Pick the whole tick, ¼, ½ or ¾. Select **Chad** or **Dale** to move the close-up and both measurements to that wrestler without changing the initiator, sample time or video. Closing the hand view resets the choice to the initiator. The two small step buttons cross tick boundaries. The main timeline continues to select whole ticks. Try the original fit, guide, rig transfer or skin study. Switch to a different camera to see the same pose. Play, practice and the alternative landing close this view.

The two rows refer to the initiator's left and right arms. A red point marks a sampled surface crossing. Amber shows the nearest point on the other wrestler for a separated pair. **Inside** refers to the wrist or palm, **Cross** to intersecting triangles and **Check** to an uncertain or boundary result. Inspect the hand and forearm distances alongside the point tests. Rounding a very small positive distance to 0.0 mm does not imply intersection. **Clear** applies only to these skinned regions and landmarks at that instant. It cannot establish grip force or clearance throughout the interval.

Intermediate poses interpolate fitted local rotations, positions and morph weights. The adjacent source picture, commands and grip targets stay at the preceding whole tick. The clock label identifies the interpolated pose. Return to a linked whole video frame to annotate it. Changing the track replaces the cached measurements. No subframe, point or label enters practice, a recording or a dataset.

## Reproduce the offline path

Use a clean checkout, locked JavaScript dependencies and local FFmpeg with ffprobe and libx264. Use an owner-only parent outside any checkout. The following names are fresh examples. Do not redirect command output containing health or source details into a public record.

```sh
umask 077
PRIVATE=$(mktemp -d)
npm run motion:compile -- --demo --stereo --checkpoint --out "$PRIVATE/left"
npm run motion:compile -- --demo --resume "$PRIVATE/left" --out "$PRIVATE/rebuilt"
cmp "$PRIVATE/left/take.frwm" "$PRIVATE/rebuilt/take.frwm"
npm run motion:compile -- --verify "$PRIVATE/left/take.frwm"
npm run motion:compare -- --take "$PRIVATE/left/take.frwm" --out "$PRIVATE/pairs" --gate
npm run motion:compile -- --demo --seat 1 --stereo --out "$PRIVATE/right"
npm run motion:compare -- --take "$PRIVATE/right/take.frwm" --out "$PRIVATE/returns" --gate
FRWF_CALIBRATION_JOB="$PRIVATE/left" FRWF_STATIC_PREVIEW=1 npx playwright test tests/browser/renaissance-motion.spec.js
```

Omit `--stereo` to measure the single-view prior. Each job uses a new directory. `--checkpoint` stores completed cameras and their inputs' digests. Reuse is camera-granular, bound to calibration, method, rights reference, scope, deadline, bytes and revision. A resumed synthetic job references the original media. It does not issue a new grant. A new decode, failed candidate and held comparison are different outcomes. A comparison report may be produced with review holds even when the numerical round trip succeeds.

## Camera and tracking contract

[Ingestion](../../tools/dockyard/ingest.mjs) admits a local regular MP4, MOV or WebM up to 128 MiB, 2–900 frames, 15 seconds, square pixels, stable raster up to 4,096 on either axis and 8,294,400 total pixels. It reads the first video stream, ignores audio, validates increasing source timestamps, handles right-angle display rotation and optional display-space crop, then scales to at most 960 pixels on the long axis. FFmpeg has a bounded allocation size, protocol and format restrictions, frame ceiling and timeout. Use a patched local decoder in a restricted account. The decoder is still native code. The original file's digest must match before and after use.

A future authorized processing job requires independent review of the rights record under [capture policy](../FRWF-CAPTURE-PRODUCTION.md). The command shape is `--authorized --binding FILE --source VIDEO [--second VIDEO] --out NEW`. It uses [macOS Vision revision 1](../../tools/dockyard/vision.swift) for 2D estimates. Vision processing is excluded from synthetic measurements. This is a short two-person shot with operator-supplied scale and timing. It does not identify real people or estimate forces. Do not supply unknown, expired or review-only material for practice or learning.

The schema-1 binding specifies `seat`, `approach`, an opaque `rightsRef`, `scope`, a UTC `expiresAt` with millisecond precision and one or two `views`. Each view includes `sha256`, display `size`, floor-centred pixel `origin`, `pixelsPerMetre`, `yawRadians`, `leftSlot` and `anchors` keyed by the action's existing labels. An optional crop uses x, y, width, height. Review source-specific calibration before running. Use the demo's generated `binding.json` to inspect the field layout.

[Pair tracking](../../tools/dockyard/tracking.js) records occlusion, shot cuts, ambiguous assignments and loss of the pair. The identity constraint is anatomical and temporal, never biometric. The same phase interval governs both roles. Source time maps to replay ticks, with gaps preserved. [Reconstruction](../../tools/dockyard/reconstruct.js) uses metric stage coordinates, +Y up. Two views need distinct hashes and at least 30 degrees of usable parallax. Only observations with compatible times, heights and depth limits can triangulate. Other joints use the existing game's depth prior. A damped tracker and length constraints refine the estimate. A missing point breaks that joint's history.

Corrections apply once on the first view. Export manual marks or withheld points in Motion Lab. Repeat the compile with `--parent ORIGINAL.frwm --notes NOTES.json` and the same job binding. For synthetic work use `--demo --resume ORIGINAL_DIRECTORY`. Annotations must address an observed frame and its exact PTS and be bound to the source, original candidate, calibration, expiry and rights. Missed joints, inferred joints and corrected pixels remain distinct. An annotation does not grant training rights.

## Binary representations

| File | Framing | Content and checks |
| --- | --- | --- |
| [FRW1](../../tools/dockyard/take.js) · `take.frwm` | Four ASCII bytes, little-endian uint32 JSON size, ≤8 KiB UTF-8 header, 2–421 rows of 380 bytes, 32-byte SHA-256 of the preceding bytes | One 60 Hz action, roles, source, revision, cameras, phases, consent scope, immutable expiry and pending review. The full file digest binds review and learning |
| FRW1 row | Two 10-byte clocks, then two actors × 15 joints × 12 bytes | One-based source frame, float64 PTS per camera. Signed int16 XYZ in half millimetres, unsigned int16 XY in eighth-pixels, uint8 confidence and stereo/manual bits. Zero marks absence. Positions are estimates |
| [FRK1](../../tools/dockyard/kinematics.mjs) · `*.frwk` | Separate bounded local analysis with its own manifest, float32 rows and digest | Per slot, world root and quaternion xyzw, opponent pelvis in root space, support indicators, joint positions, orientations, velocities, angular velocities, local positions, rig lengths, contact windows, timing and provenance. First differences at tick zero are unavailable and encoded as zero. Inspection only |

Runtime input is a bounded direction guide. No imported skeleton, command, absolute transform, executable, geometry or model replaces the original rigs. [Matching](../../src/motion-lab-matching.js) first requires the exact semantic, seat, action-instance, tick, transform, partner and opening contract, then compares joint-relative features, support, trajectory and velocities across at most 16 eligible takes. This drill loads one approved take. The [comparison](../../tools/dockyard/compare.mjs) exercises four pairings offline in the selected direction and checks the original defensive response window. It never promotes the transfer. The [learning admission](../../tools/dockyard/learning.mjs) requires an independent grant and re-evaluates the fit before reading any timing data. See [learning](LEARNING.md).

## Retention and withdrawal

The sample compiler issues an eleven-hour window. The maximum accepted grant is twelve hours and an earlier agreed expiry prevails. A local digest establishes binding only. Keep external evidence of authorization and check withdrawals before processing. Outputs are mode 0600 in owner-only folders. The desk adopts the earliest input expiry. The tab stops using an expired clip. Close all consumers and retire every derivative, private copy and backup on withdrawal or expiry. The tool does not run an unattended service.

```sh
npm run motion:retire -- --job "$PRIVATE/left"
npm run motion:retire -- --job "$PRIVATE/left" --confirm EXACT_SEAL_FROM_PREVIEW
```

The [retirement command](../../tools/dockyard/retention.mjs) only handles sealed camera, pair and expiring desk outputs. Check the names first. A changed directory, linked file, added source or stale seal holds cleanup. It never scans adjacent folders. Interrupted jobs, originals, downloads, saved decisions, screen captures, separate permits and model records need independent retention handling. Remove a resumed or dependent job before retiring the original video. Do not retain evidence from a restricted source in Git.

The browser round trip in `tests/browser/renaissance-motion.spec.js` keeps file payloads in memory and deletes the browser download after reading it. Traces, failure screenshots and video are disabled for that file. To inspect the same in-house synthetic performance locally, opt in with `FRWF_REVIEW_SYNTHETIC_STILLS=1` and direct `--output` to a new private folder. Retire those stills within one hour or by the take's earlier cutoff. The normal test still captures each view in memory. It does not need a persistent film directory.

### Source gaps and build identity

The arm and leg solver requires evidence for both links and uses the weaker of the two weights. The taper on the last observed wrist now covers the proximal arm as well. It never supplies a missing sample. Qualification samples retain a copy of the original palm target. The surface study measures actual distance to that point in addition to charging the original conservative displacement. A cleaner triangle intersection count cannot override an offset hold.

To check a matching build set `FRWF_CALIBRATION_JOB` to its own freshly compiled stereo job. Run `npx playwright test tests/browser/renaissance-motion.spec.js -g 'offline MP4'`. A take from a different revision is viewable but cannot enable practice. Run the same check against an older unexpired synthetic job with `FRWF_EXPECT_STALE_TAKE=1` to verify the hold.

### Detecting a hand inside the other wrestler

The hand and target can be separated by a positive triangle distance while one mesh encloses the other. At each grip sample the [volume check](../../tools/dockyard/skin-volume.js) sums the signed solid angles of the opponent's complete drawn primary skin at the wrist and palm center. Both landmarks use the evaluated pose. The earlier nearest-triangle calculation still inspects the named target region. These tests answer different questions.

The absolute winding should be close to one inside and zero outside. A landmark within 0.025 mm of a surface counts as a boundary case. Windings more than 0.1 from either classification, including multiple layers, need inspection. Open seams, inconsistent normals, cloth, hair and separated components limit interpretation. The reported depth is the shortest distance to the complete primary skin from the sampled landmark. It is neither swept clearance nor a force measurement. Two outside landmarks cannot rule out finger penetration.

**Next warning** visits these samples. The original and fitted rows keep separate counts, including enclosed hands without any regional crossing. The pair gate holds unresolved or ambiguous hands. Private synthetic timing studies can still compare a transfer retaining the original warnings. They provide no positive contact supervision. An unresolved performer fit cannot be accepted for practice or learning. The original commands, target coordinates, support checks, finger measurements and replay clocks remain independent of this detector.

The optional [two-hand support study](SUPPORT-STUDY.md) examines a replacement grip with separate patch distance, forearm intersections and volume signs. It retains the old goal error and leaves every transfer packet unchanged.

### Inspect the four linked hands

For an original synthetic stereo job built from the same revision, use a fresh private directory.

```sh
npm run motion:compare -- --take "$TAKE_DIR/take.frwm" --out "$PRIVATE_DIR/linked" --tie --gate
```

The [link solver](../../tools/dockyard/tie-search.mjs) starts each tick from the matched transfer and uses the regional study as its hand pose seed. Both seats use the same finite choices in a frame mirrored by the recorded arm. The collar wrist moves along and around the chest-to-head axis. The opposing hand meets the resulting forearm. On the far side, the post and sleeve change each other's target. After solving the sleeve, the post can move by at most 5 mm along the new closest pair before repeating that fit. A single route per linked pair must span the entire four-hand interval. An incomplete search produces no replacement.

If the collar or shoulder search cannot clear the pair, a [coupled fit](../../tools/dockyard/coupled-grip.mjs) can rotate the two upper arms, forearms and wrists together. It follows the closest points on the actual fitted triangles while estimating the effect of each small rotation. A projection step corrects gaps and joint bounds. Intersections provide a direction to try, never a signed depth or proof of separation. The solver remeasures after each step. It tries the same short list of initial angles across pairings, starting at either end of the hold. Forward playback keeps every source tick. It gives up on a path after a failed sample.

The [independent audit](../../tools/dockyard/tie-study.mjs) reloads the local poses, then measures each contact again at whole, ¼, ½ and ¾ ticks through the last loaded frame. The patch gap must be 0.6–4 mm, with at least 0.6 mm to every opposing skin triangle from the hand and forearm. Both winding probes must be outside. The wrist may move at most 125 mm, with local upper arm, forearm and wrist changes capped at 0.54 rad each. Each reloaded elbow must also stay within the rig’s flexion limits. Consecutive whole-tick corrections are limited to 60 mm and 0.32 rad. Changes are charged against the original palm goals.

Look in `pairs.json` under `tieStudy` for failed routes, counts before and after, the four patch ranges and cold reverse playback. The `sampledClear` flag covers only the tie interior. Entry, release, continuous collision, clothing, force, intentional hand orientation and the displaced targets still need review. The transfer `.frwk` stays unchanged. A study always holds `--gate` and confers no gameplay, training or publication authorization.

### Follow the hands into the tie

Add `--tie-entry` to `--tie` to study the twelve free ticks leading to a clear grip. The [approach planner](../../tools/dockyard/arm-approach.mjs) keeps both shoulders attached to the advancing bodies. It ranks arm curves with three intermediate knots, using fitted lengths, sphere clearance, joint changes, wrist steps and acceleration. Proposal draws are private and repeatable. Only the forearm pair and the shoulder pair are linked during the search. The original commands and all match ticks stay fixed.

The [entry check](../../tools/dockyard/tie-entry.mjs) reloads the local poses on both fitted bodies. It checks four arms at every quarter tick for mesh crossing, containment and uncertain volume. The free approach uses the existing carry-transition limits of 250 mm displacement, 60 mm change per tick, 0.72 rad per joint and 0.32 rad change per tick. The first loaded frame must also satisfy the tighter tie limits. A last-moment finger catch can trigger an earlier withdrawal along the measured shoulder normal. An approach that increases the largest wrist step is held.

Read `tieStudy.entry` separately from the loaded `tieStudy.audit`. A failed approach never replaces the loaded trial. A missing or occupied runway is reported as a hold. Release and the other side of the handoff into the lift remain unverified. The independent `--support` experiment starts at the unchanged original transfer.

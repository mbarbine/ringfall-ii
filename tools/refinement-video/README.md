# FRWF2 video-to-combat pipeline

Optional offline tooling for complete movement candidates, source review, supplied mocap, and a real native-authority comparison. These tools do not modify the live action registry or animations.

## One reproducible video job

```bash
# Repository root; every media, reference and output path is private and outside this checkout.
python -m pip install -r tools/refinement-video/requirements.txt
python tools/refinement-video/baseline.py src/data/catalog.json EXACT_SOURCE_REVISION /private/roster-baseline.json
python tools/refinement-video/run.py /private/source.mp4 /private/reference-bundle /private/roster-baseline.json /private/new-job --native-repo /path/to/exact-frwf2-checkout --native-manifest /private/source-closure.json --support-hints /private/reviewed-support-hints.json
```

Python 3.12, the pinned optional dependencies, FFmpeg/FFprobe with H.264, and supported Node are required. The game bundle does not acquire a Python dependency. The native options and support hints are optional. Without native inputs, native execution is honestly recorded as not run; without support hints, motion is not automatically grounded.

Native comparison defaults to the existing `E01` clip. Select another paired reference explicitly with `--comparison-clip CLIP_ID`, and optionally pass `--comparison-binding /private/authored-binding.json`. Selection checks the reference ID and two stable actors before any processing stage. A supplied binding must use `frwf2.motion-authority-binding.v1`, identify that clip, map its two actors to native seats, and declare four strictly increasing reference-frame and authority-tick anchors starting at zero. It retains the existing illustrative purpose, three phase labels and origin alignment; `source_action_equivalence` must remain `false`.

Preflight validates binding structure without predicting native execution. Full anchor coverage is checked against the actual candidate and authority inventories during comparison. Without a binding file, the existing illustrative alignment preset remains explicit in the comparison report. Selection and supplied binding contents are included in the input fingerprint, so changing either requires a new job. Existing v2 job receipts remain verifiable; resume still requires the exact original code and inputs.

`source-closure.json` is an exact Git-blob manifest for the authority and telemetry dependency closure, supplied with the private execution packet. It must match the checkout: changes to its modules require a fresh verified manifest and run. A source-byte verification failure must not be bypassed to claim a new native result. The standalone native adapter reports its exact source revision, script inputs and limits.

The reference bundle must use `frwf2.motion-reference.bundle.v1`, identify the exact source SHA-256 and decoded frame ranges, carry 2D guide coordinates where available, and preserve the original evidence deadline. No pose-estimation model is implicitly installed or run. A different input video needs its own matching observations; reusing old coordinates with a new file is rejected.

To resume the same job, run the same command with `--resume`. Inputs, code, options, support assumptions and original deadline must match; successful stage files are checked before reuse. Resuming preserves the first completion time, records the latest resume separately, and labels any recovered failure as historical. To verify a finished job:

```bash
# Verifies the complete stage set, receipt identity, exact file inventories and original lifetime.
python tools/refinement-video/run.py --verify /private/new-job
```

Verification rejects missing stages, unrecorded files, symbolic links, altered bytes, inconsistent input fingerprints and renewed lifetimes. A native-enabled job requires both native and comparison artifacts. This command checks the saved receipt and stage files; it does not re-read original input files, replay authority, authenticate the receipt's author or establish additional qualification.

A running lock prevents concurrent writers and holds finished-job verification while work is active. Failed generated stages can be rebuilt without touching input files. The lock is not a scheduler or a physical deletion service.

## Outputs and actual consumers

| Directory | Output | Next consumer |
|---|---|---|
| `video/` | Original PTS and stream metadata; all-frame CSV; cuts, EDL, pose/gap ledger; wide/follow/detail/context clips and crop transforms | Source review, annotation, coverage decisions |
| `motion/` | Complete 60 Hz candidates, per-joint provenance, fixed roster rig, world swing quaternions, glTF, telemetry and iteration report | Local viewer, DCC import, native rig fitting, comparison adapter |
| `native/` | Ordinary input tape, every-tick state, actual events, incremental telemetry and deterministic replay proof | Actual game regression and separate comparison evidence |
| `comparison/` | Every-native-tick JSONL joining candidate lookup to real authority, with separate events and authored phase anchors | Rig/phase discrepancy review; eventual animation replacement evidence |
| `review/` | Offline HTML with embedded source crops; silent side-by-side MP4s | Human motion review and iteration |
| `job.json` | Input/code identity, timing, checksums, expiry and explicit qualification status | Verified resume and reproducibility |

## Feed the completed job into native motion

`native_run.py` consumes the complete, verified v2 job above. It preserves that job, reuses its selected motion artifact, and runs the actual fitted-wrestler path without decoding the source video again.

```bash
# One exact Three manifest includes the original fitting dependencies and GLTFExporter.
python tools/refinement-video/native_run.py /private/completed-video-job /private/new-native-job \
  --clip E01 --repo /private/exact-frwf2-checkout \
  --source-manifest /private/native-fitting-source-closure.json \
  --three-manifest /private/three-with-exporter-manifest.json \
  --near-sides left left --authored-floor-support
```

The native fitting manifest is distinct from the earlier authority fixture. It pins the actual `src/actors.js`/`src/league.js` import closure and original GLBs. The installed Three files must match the exact manifest and the repository's `0.188.0` dependency. The tool never downloads or silently substitutes dependencies. Near/far mapping is an explicit anatomical authoring choice, not proof of the performer's side in the footage.

| Stage | Useful output | Evidence boundary |
|---|---|---|
| `native-fit` | Fitted 46-joint receipts and complete native skin capsules | Actual actor builder, null textures and no DOM; GPU appearance unverified |
| `retarget` | Full local quaternion/root tracks and target residuals | Eleven local orientations inferred/authored; 35 retain rest; none newly measured |
| `raw-audit` | Every-frame, every-vertex native CPU skin measurements | Raw floor penetration remains visible and the candidate is preserved |
| `authored-support` | Separate root-only floor correction and search ledger | Optional explicit assumption; 0.35 m maximum lift and 0.02 m extra-clearance bound |
| `supported-audit` | Fresh native skin evaluation of the corrected candidate | Required when support is requested; clearance does not establish foot planting or grasp |
| `native-review` | Self-contained native mesh viewer and animated skinned GLB | CPU reconstruction and sampled GLB round-trip checks; browser/GPU playback separately reported |

The support pass never lowers an airborne pose. It retains rotations, native offsets/scales, source observations, gaps, and the original expiry. It reports how far the root moved and how the mapped-point discrepancy changed. Passing a floor plane does not validate pair contact, source fidelity, training data or runtime replacement.

Use the same command with `--resume` to reuse exact completed stages. The runner fingerprints its actual stage code, input artifact inventories, settings, runtime versions and pinned native/dependency bytes. It preserves failed attempts in numbered directories and refuses unowned files instead of deleting or overwriting earlier evidence.

```bash
# Rechecks upstream job artifacts, native/dependency bytes, exact code and all output inventories.
python tools/refinement-video/native_run.py --verify /private/new-native-job
```

Native verification does not replay successful execution and does not reprocess the source video. All source-derived output keeps the original nonrenewing deadline. See [native fitting](../../docs/evidence/ai-video-pipeline/NATIVE-FITTING.md) for fitted geometry and audit contracts.

### Silent native mesh preview

The optional software preview uses actual Three CPU skin positions with simple review lighting. It requires a C++17 compiler (`g++`), Pillow and FFmpeg. Keep preview output outside the strict native job root.

```bash
# Export every vertex at30 fps from the verified60 Hz native candidate.
node tools/refinement-video/native-preview.mjs \
  --candidate /private/new-native-job/authored-support/E01-native-supported.json \
  --fitted /private/new-native-job/native-fit \
  --three /private/exact-frwf2-checkout/node_modules/three \
  --three-manifest /private/three-with-exporter-manifest.json \
  --out /private/new-preview-geometry.bin --step 2
# Two review repetitions of one take; repetition adds no source observations.
python tools/refinement-video/native_preview.py /private/new-preview-geometry.bin \
  /private/new-native-job/authored-support/E01-native-supported.json /private/new-preview \
  --source /private/source.mp4 --upstream-job /private/completed-video-job --loops 2
```

The source inset is optional. When present, the candidate must descend from the exact motion artifact in the verified upstream job, and the video must match that job's original source hash. It displays the nearest decoded original frame only during source-linked intervals. Generated intervals have no source inset. The preview receipt records unique sampled frames separately from repeated video frames, geometry identity, camera parameters, audio absence and code/tool identities. Software lighting does not reproduce native textures, GPU effects or device performance.

The HTML runs without network dependencies. Play/pause, step/scrub, speed, orbit, source framing, independent zoom and JSON export use the same candidate data. Source PTS are preserved; generated frames have no source-video timestamp. Expired or malformed lifetimes hold playback/export. The HTML cannot physically remove downloaded copies.

## Supplied mocap

The BVH importer reads every supplied sample, performs declared-channel-order forward kinematics and converts to metres, +Y up and +Z forward. It requires exact mapping rather than guessing joint names, units or anatomy.

```bash
# Import a supplied BVH with an explicit conversion configuration, then build complete candidates.
python tools/refinement-video/mocap.py /private/take.bvh /private/bvh-config.json /private/new-mocap-reference
python tools/refinement-video/motion.py /private/new-mocap-reference /private/roster-baseline.json /private/new-mocap-candidates
```

The configuration declares `id`, `source_units` (`m`, `cm`, `mm`), signed `source_up_axis` and `source_forward_axis`, `source_handedness` (`right`), `near_side`, `far_side`, all 15 exact `joint_map` names, and the original `expires_at`. The canonical joint order is pelvis, chest, head, near shoulder/elbow/wrist, far shoulder/elbow/wrist, near hip/knee/ankle, far hip/knee/ankle. Missing, duplicate, nonfinite or unsupported mappings fail rather than filling unlabelled anatomy. Supplied 3D does not by itself establish calibrated/verified capture.

The reference glTF exports animated guide geometry. Its world swing tracks do not recover axial twist or replace native local rotations. The downstream native path exports actual fitted skins and complete local tracks with explicit twist/distal assumptions. This is usable conversion output; source fidelity and live replacement remain separate gates.

## Original native rig inspection

`native_rig.py` reads the exact original GLB selected by a trusted Git blob ID and emits `frwf2.native-rig-inspection.v1`. It records all native skin joints, explicit anatomical mapping, CPU bind-space bounds and raw rest lengths at the selected catalogue height. See [native rig inspection](../../docs/evidence/ai-video-pipeline/NATIVE-RIG-INSPECTION.md) for the command and actual Chad/Dale results.

The 15 reference joints map by name to 15 of the original 46 skin joints. Abdomen and 30 finger joints remain outside the reference observations. The separate native fitting adapter now executes `buildActor` and exports its actual body fitting, reparenting and local transforms. The raw inspector remains useful as an earlier asset representation; it must not be substituted for fitted measurements. GPU skin playback and contact remain separate qualification gates.

## Support assumptions and honest gap filling

A complete candidate contains generated entry, action data, recovery/continuation and a forward-time return. It records `timeline_complete=true` separately from `observed_complete_movement`. Generated intervals, unknown 3D, occluded joints and authored support remain visible in per-joint masks and the gap ledger.

The support-hint file must use `frwf2.authored-support-hints.v1`, identify the same source hash and original expiry, and list only known clips. Grounding and low support postures are opt-in authoring assumptions. They must not be imposed on an airborne take or used as evidence of verified physical contact. Keep performer-specific hint files private.

Wrestler dimensions are fitted once from the catalogue. Zoom only changes the view; crouching and rolling do not resize the wrestler. Catalogue segment factors are dimensionless. Original GLB rest lengths and actual fitted runtime lengths have separate receipts; downstream retargeting preserves the fitted native offsets and scales. Full-body crop coverage refers to the tracked visible landmarks, not unseen or unmarked anatomy. Detail crops intentionally omit some body regions.

The motion search evaluates eight bounded filtering/interpolation choices after the declared support pass. It ranks contiguous source-linked derivative windows and excludes generated entry/return and generated body gaps from that scope. Generated-only takes have a separate explicit objective. Each actor's extra change from the unsmoothed fixed-rig/support baseline is capped at 3% of standing height RMS and 15% maximum per-joint distance. These are engineering review caps, not validated reconstruction tolerances. The report preserves rejected choices, before/after support metrics, and total source-proxy displacement.

Video intensity, sharpness, cuts and duplicate flags are pixel proxies/candidates. Camera output scaling adds no captured detail. Variable-rate input metadata is measured, while unsupported camera resampling is explicitly held. No original audio is added to review outputs.

## Verification

```bash
# Parser, real FFmpeg, geometry, provenance, clock, comparison and integrity tests.
python -m unittest discover -s tests/refinement-video-pipeline -p 'test_*.py' -v
# Actual authority cases require the independently verified checkout and manifest.
FRWF2_NATIVE_SOURCE_ROOT=/path/to/exact-frwf2-checkout FRWF2_NATIVE_SOURCE_MANIFEST=/private/source-closure.json node --test tests/refinement-video-pipeline/runtime-adapter.test.mjs
```

Native tests explicitly skip the authority cases when the required source fixture is absent. A skipped case is not a passed native run. Viewer script/DOM-stub tests are not a real browser video-playback or GPU result. Keep component tests, exact-source authority evidence, native rig rendering, hardware qualification, provider build and live serving separate.

Read the [architecture](../../docs/evidence/ai-video-pipeline/ARCHITECTURE.md) and [execution plan](../../docs/evidence/ai-video-pipeline/PLAN.md) for the path to actual animation replacement. No original or derived performer media belongs in Git; all private artifacts preserve their original, nonrenewing deadline.

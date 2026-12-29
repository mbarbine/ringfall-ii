# FRWF2 video-to-combat architecture

## Objective and present boundary

Create complete, reusable movement takes from supplied video and mocap, preserve what the source actually supports, fit the motion to the existing wrestler roster, produce an improved review loop, and feed that output into subsequent comparison and animation work. The eventual destination is replacement animation on FRWF2's real articulated wrestlers, while retaining its deterministic gameplay authority.

The v2 implementation is an **offline capture, conversion, iteration and evidence pipeline**. It includes actual video processing, fixed-proportion motion candidates, complete authored entry/exit timelines, BVH import, animated glTF, a local review viewer, and an exact-source headless game consumer. It does not yet qualify a source-derived animation on the shipped skinned rig. It does not infer hits or training eligibility from footage.

The repository baseline was inspected at `bd0d481ad2e51312097e23865c4ba9724041fb11`. The actual roster definitions and fitting behavior come from [the catalogue](https://github.com/mbarbine/plathorm-FRWF-2/blob/bd0d481ad2e51312097e23865c4ba9724041fb11/src/data/catalog.json), [actor construction](https://github.com/mbarbine/plathorm-FRWF-2/blob/bd0d481ad2e51312097e23865c4ba9724041fb11/src/actors.js), [anatomy](https://github.com/mbarbine/plathorm-FRWF-2/blob/bd0d481ad2e51312097e23865c4ba9724041fb11/src/anatomy.js), and [native telemetry](https://github.com/mbarbine/plathorm-FRWF-2/blob/bd0d481ad2e51312097e23865c4ba9724041fb11/src/match-telemetry.js). Later tooling-only commits do not establish a new runtime qualification.

## 1. Data flow and responsibility

```mermaid
flowchart TD
    V["Supplied video"] --> I["Intake and source clock"]
    I --> S["Shots, clips and crop tracks"]
    I --> Q["Image measurements and gaps"]
    S --> O["2D observations with visibility"]
    B["Supplied BVH"] --> M["Units, axes and joint mapping"]
    O --> F["Fixed wrestler rig and gap fill"]
    M --> F
    F --> C["Complete motion candidate"]
    C --> L["Loop and quality iteration"]
    L --> R["Review video, JSON and glTF"]
    Q --> R
    R --> J["Explicit comparison binding"]
    N["Legal inputs into game authority"] --> J
    J --> E["Replacement evidence packet"]
```

Video and BVH are separate observation sources. They converge at a common motion contract, not by treating ordinary video as calibrated motion capture. Native game execution consumes legal inputs independently; its event record is joined to candidate motion only through an explicit review binding.

### Implemented modules

| Module | Input | Output | Responsibility |
|---|---|---|---|
| `video.py` | Exact source video and reference bundle | Stream metadata, every-frame measurements, shot/clip ledger, crop tracks, silent clips | Preserve presentation timestamps and distinguish direct observations, interpolation, and unannotated spans |
| `mocap.py` | Supplied BVH and explicit conversion configuration | Common 3D joint-track bundle | Parse hierarchy/channels, forward kinematics, units, axes, joint/side mapping, and source-motion sample identity |
| `baseline.py` | Catalogue bytes and revision | Roster sizing baseline | Read actual height/width/reach values without treating dimensionless proportions as metres |
| `native_rig.py` | Exact original GLB, trusted blob ID, catalogue profile and explicit sides | Full native joint inventory, CPU bind-space bounds and scaled raw rest geometry | Establish original asset structure and expose unmapped joints without claiming fitted runtime playback |
| `motion.py` | Reference or supplied 3D tracks and roster baseline | Complete 60 Hz candidate, per-joint provenance, iteration telemetry, glTF | Fit immutable proportions, fill declared gaps, generate entry/return and measure continuity |
| `runtime-adapter.mjs` | Verified source closure and legal command driver | Every-tick authority state, input tape, native events, match telemetry, replay proof | Demonstrate a real game consumer without claiming the video already defines a canonical move |
| `compare.py` | Candidate and native movement window | Phase-bound comparison JSONL and discrepancies | Keep reference and authority evidence separate while making their differences inspectable |
| `render.py` and `viewer.html` | Matched video/motion manifests | Offline interactive viewer and silent review MP4s | Render the exported coordinates and reveal provenance, scale and quality changes |
| `integrity.py` and `run.py` | Pinned inputs and settings | Resumable job manifest, verified stage artifacts, qualification summary | Fail on mismatches, preserve expiry, avoid duplicate successful work |

## 2. Three clocks, one explicit mapping

| Clock | Definition | Rules |
|---|---|---|
| Source video | Decoded presentation frame and original PTS | Preserve both the absolute timestamp and review-relative time. Inspect every decoded frame. A nominal frame rate alone does not establish constant cadence. |
| Motion candidate | Exact `frame / 60` sampling | Generated/interpolated frames are not additional source observations. Preserve source sample spans and fractional lookup when applicable. |
| Native authority | Engine tick at 60 Hz | Camera playback, retiming, filtering and review phase alignment must never advance, rewind or alter authority. |

The current source was measured as CFR. Variable-rate sources can be inspected, but unsupported camera export is explicitly held until a resampling policy is chosen. Crop/source synchronization uses the recorded PTS array, not a hardcoded 30 fps conversion.

The native comparison uses authored alignment anchors. It maps reference lookup to unchanged native ticks; it does not change the command tape or invent source/game action equivalence. Separate timestamps and separate event columns survive every export.

## 3. Complete movement records

The canonical unit is a **take**, not a visually interesting short excerpt. A take includes actors, source support, a rig, a movement timeline, generated gaps, root motion, phase boundaries, quality results and an exit condition.

| Part of a take | Required information | When unavailable |
|---|---|---|
| Entry | Starting posture, orientation, spacing and transition into the action | Generate an explicit candidate entry and record its assumptions |
| Action | Complete frame sequence and actor identities | Keep gaps explicit; never interpolate through an unreviewed edit as if continuous footage |
| Interaction | Candidate hand/foot/support constraints and corresponding observations | Keep contact unverified; preserve occlusion and side ambiguity |
| Recovery | Actor support, separation and return to a usable pose | Author a forward-time candidate; record the unconstrained intervals |
| Exit / loop | Continuity at the next state and around periodic wrap | Check neighboring velocity and acceleration as well as position |
| Root motion | Per-actor translation and heading with units and origin | Distinguish authored scene scale from calibrated world motion |
| Evidence | Original source, source samples, joint visibility and processing versions | Reject missing identity or expiry; represent unknown confidence as unknown |

`timeline_complete=true` means every candidate tick has a usable pose. `observed_complete_movement=true` requires evidence for the whole real movement and is **not established** by filling the gaps. These are independent fields.

For the present source, all video frames have image measurements, while only the existing short guide spans have pose annotations. The coverage ledger includes the full unannotated intervals. A complete synthetic candidate does not convert those intervals into measured motion.

## 4. Evidence classification

Each actor, frame and joint retains provenance instead of a single overall confidence score.

| Classification | Example | Permitted claim |
|---|---|---|
| Encoded / decoded metadata | Dimensions, PTS, frame count, codec | What the actual file contains and decodes to |
| Direct manual 2D observation | A visible wrist marked on a source frame | Approximate image-plane observation with human visibility judgment |
| Interpolated 2D | In-between sample within the same guide span | Derived from nearby annotations; not a newly observed point |
| Supplied 3D | BVH joint samples after explicit conversion | Coordinates supplied by that file; calibration and capture authenticity remain separate |
| Estimated / authored 3D | Camera-depth lift, occluded joint fill, support posture | A proposed motion hypothesis, not recovered ground truth |
| Generated motion | Entry, missing phase, exit, mirrored take, loop reset | Authored candidate content with no source-video timestamp |
| Native authority | Tick, action instance, hit/block/miss event, HP | Actual output of the pinned game under its recorded inputs |

Masks include `observed_2d_mask`, `observation_2d_status`, `observed_3d_mask`, `supplied_3d_mask`, and `joint_fill_reason`. A BVH extension does not by itself prove calibrated capture. Near/far labels from the original digitization do not silently become anatomical left/right.

## 5. Wrestler sizing and retargeting

The reference rig matches an existing roster profile once, in its rest configuration. It preserves full head-to-sole envelope height, shoulder width, hip width and reach. A crouch remains shorter on screen because of its pose; the rig does not expand to the standing height on every frame.

| Default actor | Standing height | Shoulder width | Hip width | Reach |
|---|---:|---:|---:|---:|
| Chad | 1.91 m | 0.57 m | 0.39 m | 2.02 m |
| Dale | 1.9304 m | 0.58 m | 0.39 m | 2.06 m |

The catalogue contains 23 profiles. Camera zoom changes projection only. The current reference rig uses authored internal segment ratios; the catalogue's `armLength`, `legLength`, and `torsoLength` are dimensionless factors, not measured limb lengths.

The original Chad and Dale GLBs have now been inspected from exact Git blobs. Each contains 46 skin joints, including the abdomen and 30 finger joints omitted by the 15-joint reference. The inspector supplies bind-space bounds, named mapping and raw segment lengths at catalogue height. Name coverage does not establish captured movement coverage. See [the native inspection receipt](NATIVE-RIG-INSPECTION.md).

The next retargeting gate must still use the actual fitted native GLB and `actor.contacts` arm/leg lengths. `buildActor` fits the body and reparents the original skeleton, so raw asset measurements cannot substitute for its output. Native bone names include pelvis, abdomen, chest, head and bilateral upper arm, forearm, hand, thigh, shin and foot. The native move-atlas sample order differs from the reference's order, so import must use an explicit named mapping.

World swing quaternions align each reference bone with its sampled direction. They do not recover axial twist, local native joint rotations, skin weights, handedness or the native abdomen partition. The current glTF is animated geometry, not a replacement skinned asset.

## 6. Gap completion and optimization

Use constraints to generate reviewable hypotheses, not to conceal absent evidence.

1. Preserve original observations and their visibility separately.
2. Fit a constant-length rig to a declared roster profile.
3. Resample onto the candidate clock with source sample lineage.
4. Apply bounded smoothing; retain the displacement from the scaled source proxy.
5. For authored phase spans, interpolate bone directions and body frames spherically. Direct linear XYZ blending can collapse a bone direction through zero.
6. Generate entry and forward-time exit/reset. Do not reverse a combat action to manufacture a loop.
7. Apply only declared support assumptions. Nonpenetration is not foot planting; a grounded hint must not be imposed on an airborne take.
8. Compare iterations on the action body and the complete loop separately.
9. Keep candidates whose numerical continuity improves available for review, while recording fidelity and contact as unresolved where necessary.

The current smoothing search evaluates four filter widths, including an unfiltered baseline, with linear and shape-preserving PCHIP interpolation. Every choice is fitted and supported before scoring. Contiguous source-linked windows define the derivative objective; generated entry/return and generated body gaps cannot dilute that score. Short source islands fall back from jerk to acceleration or speed, and an unrankable source retains the baseline. Generated-only takes are labeled and ranked separately.

Filtering/interpolation changes are constrained per actor relative to the unsmoothed fixed-rig candidate with the same support assumptions: RMS joint displacement may not exceed 3% of standing height and the maximum may not exceed 15%. These are explicit engineering review limits, not measured fidelity tolerances. Total displacement from the scaled input proxy, rejected candidates, fixed-length/envelope failures, source-window counts and whole-body metrics remain visible. The search does not establish reconstruction accuracy: less acceleration variation can also remove real movement detail or change apparent interaction timing.

### Minimum metric set

| Domain | Measurements | Interpretation |
|---|---|---|
| Intake | Decode count, timing gaps, candidate cuts, image brightness/sharpness | File and pixel properties; not a calibrated quality score |
| Coverage | Manual anchors, visible/interpolated joint slots, missing intervals, supplied 3D slots | How much evidence actually supports the take |
| Camera | Crop rectangle, inverse mapping, zoom, tracked-point coverage, fallback | Whether framing hid relevant guided points; not recovered detail |
| Geometry | Rest height/width/reach, bone deviation, joint envelope clearance | Reference-rig consistency; not true physical contact |
| Motion | Speed, acceleration, jerk, smoothing displacement, root trajectory | Candidate kinematics; not measured performer forces |
| Loop | Periodic gap, adjacent steps, boundary velocity/acceleration | Continuity throughout the boundary, not an identical endpoint trick |
| Comparison | Explicit phase anchors, pair separation discrepancy, support/fill fractions | Structural difference to a native movement window; not action equivalence |
| Authority | Every-tick state, legal input tape, events, telemetry, replay equality | Genuine engine behavior for that fixture only |

## 7. Source cameras and full movement capture

Wide framing retains the full encoded field. Full-body follow uses visible annotation bounds and a margin, smooths the camera and widens at boundaries. Detail framing deliberately selects a smaller region and declares the excluded regions. Each output carries the original source PTS and crop transform.

Clip boundaries use half-open source frame ranges. Context clips add available lead-in/out but stop at automatic cut candidates and explicit camera-model changes. Extra source frames do not receive fabricated poses. A cut detector flags candidate boundaries; an action reviewer must still decide whether the movement itself is complete.

For better future capture, record the entire entry through stable recovery, retain the feet and hands in frame, avoid camera edits within a take, and keep consistent actor identity. If supplied mocap is available, retain its full hierarchy, root translation, frame cadence, units, axis convention, explicit side mapping and original provenance. Higher quality inputs improve the information available to the solver; output upscaling does not create that information.

## 8. Jobs, storage and recovery

```mermaid
stateDiagram-v2
    [*] --> Pinned
    Pinned --> Processing
    Processing --> Reviewable
    Processing --> Failed
    Failed --> Processing: verified resume
    Reviewable --> Compared
    Compared --> RigQualification
    RigQualification --> ReplacementCandidate: all required evidence
    Processing --> Expired: original deadline
    Reviewable --> Expired: original deadline
    Compared --> Expired: original deadline
```

Every job fingerprints input bytes, reference contents, baseline, processing code, settings and original expiry. Stages write individual receipts and checksums. Resume requires matching inputs/settings/code and verifies successful stage artifacts before reusing them. A running lock prevents two writers sharing a job directory. Failed generated stage directories can be rebuilt; original media is never overwritten.

Source-derived outputs remain private and inherit the original deadline. The deadline does not move on import, resampling, export, resume or review. Export/playback checks hold expired artifacts. The offline tool is not an installed physical deletion service; copied downloads still require removal from their storage locations. Code and generic parser fixtures belong in Git; performer media, annotated source coordinates, generated private takes and rendered derivatives do not.

Keep the pipeline local and bounded for this version. Decoder and encoder threading is limited; no new provider resources, queues, uploads, model service or scheduled automation is required. A future queued service should use the same content-addressed stage contracts, explicit cost limits, cancellation and expiry ownership before any deployment.

## 9. Replacement qualification

```mermaid
flowchart TD
    T["Complete candidate take"] --> G["Exact native rig mapping"]
    G --> K["Joint limits and support/contact"]
    K --> A["Authority phase and event alignment"]
    A --> D["Deterministic native replay"]
    D --> V["Rendered multi-angle comparison"]
    V --> H["Hardware and interaction evidence"]
    H --> R["Controlled animation replacement"]
    K --> F["Repair candidate with provenance"]
    V --> F
    F --> G
```

Replacement is a per-animation decision. It requires the actual native mesh/rig, contact and support behavior, transition compatibility, unchanged authority, an input-to-outcome trace, and matched visual/performance evidence. A clean schematic loop or a deterministic headless input fixture alone does not satisfy that gate.

Retain the existing animation as the fallback. Register a candidate only through a versioned presentation adapter and explicit selection. No source pose becomes an action ID, damage rule, training example or policy automatically. Continue the repository's existing F00–F10, repertoire, device, accessibility and release evidence contracts independently.

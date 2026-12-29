# FRWF2 movement capture and animation replacement plan

## Accepted direction

Capture complete movement data, fill missing intervals explicitly, normalize it to existing wrestlers, iterate until the output is useful, and make each deliverable feed the next stage. Merge tested source batches to main through one integration writer. Keep source integration, component validation, rendered native qualification and live serving as separate results.

## Delivered in the v2 tooling batch

| Packet | Work | Evidence / boundary |
|---|---|---|
| V01 — source intake | Full video decode, original PTS, measured frame statistics, candidate cuts and source identity | Actual uploaded file processed; no pose model inference claimed |
| V02 — clipping and cameras | Exact source intervals, wide/follow/detail framing, cut-bounded context and inverse crop telemetry | Encoded clips checked for frame count, cadence and silent output |
| V03 — coverage contract | Manual/interpolated guides, unannotated intervals and per-joint masks | Full video coverage distinguished from sparse pose support |
| V04 — wrestler baseline | Catalogue height/shoulder/hip/reach, immutable reference rig and original native GLB inspection | Matches default Chad/Dale envelopes; original 46-joint inventories and raw rest lengths inspected; fitted runtime segments remain a later gate |
| V05 — complete candidates | Entry, fitted action, generated continuation, exit/reset and loop | Complete candidate timelines; real movement completeness still unestablished |
| V06 — iteration | Fixed lengths, support-aware bounded search, shape-preserving interpolation, seam and source-window metrics | Final supported choices scored with per-actor displacement limits; generated gaps cannot dilute source-window scores |
| V07 — supplied mocap | Explicit BVH parser and full-frame 3D-track conversion | Authored parser fixtures tested; no user BVH was present in this source set |
| V08 — review/export | Offline viewer, source crops, metre-scale animation, JSON/CSV/glTF and silent previews | Structural/viewer-script checks; actual browser media and native skinned rendering separately reported |
| V09 — real downstream consumer | Legal native sequence, full authority tape and deterministic replay | Actual source-verified headless engine result; no video-to-game move equivalence |
| V10 — comparison | Candidate output joins native telemetry through explicit phase anchors | Complete comparison dataset with separate events and measurable discrepancies |
| V11 — job control | Pinned inputs, exact stage/file inventories, failed-stage recovery and nonrenewing expiry | Incomplete/mutated receipts fail; successful artifacts reused; first completion time preserved; no authentication or physical-deletion claim |

Run-specific counts, test totals, metrics, source commits and merges belong in the accompanying execution report. This plan must not imply that a future gate has passed merely because its tooling exists.

## Next implementation order

### 1. Improve full-take source coverage

Use the full source coverage ledger to pick contiguous action windows that include approach, interaction, landing and recovery. Review camera cuts and occluded actors before treating a window as one motion. Add denser annotations or feed an explicitly reviewed pose-estimation adapter into the same observation schema. Retain per-actor identity, confidence provenance and the original source timestamps.

**Exit evidence:** complete take boundaries reviewed; all actor/joint gaps enumerated; cut crossing and identity switches detected; no generated samples counted as observed. For pose-model processing, record the exact model/weights/configuration, actual execution, measured coverage and failure cases. Do not call a planned model installed or a sparse guide full capture.

**Owner:** intelligence tooling, with presentation review of visibility and camera framing. **Dependency:** source access and enough useful frames. Existing pipeline and manual/BVH paths remain usable while this improves.

### 2. Fit the actual shipped wrestler rigs

Load the exact original GLBs and run the existing actor builder. Capture neutral joint positions, native parent hierarchy, local axes, segment lengths and body bounds for each baseline profile. Map named source joints to the actual articulated skeleton, including the native abdomen and verified anatomical left/right. Solve local rotations and twist explicitly.

The original Chad/Dale asset read and CPU bind-space inspection are complete. Both 46-joint inventories and the 31 joints outside the reference mapping are recorded in [native rig inspection](NATIVE-RIG-INSPECTION.md). Executing the actual actor builder, fitted hierarchy, local rotation solve and skinned playback remain the uncompleted part of this gate.

**Exit evidence:** rest-pose envelope matches the roster; bone lengths remain invariant across the take; handedness/axes are verified; crouches and rolls preserve the same wrestler dimensions; no mesh clipping introduced by the mapping. Export a true native/skinned candidate rather than labeling independent joint geometry as a finished rig.

**Owner:** presentation/native anatomy, with intelligence conversion tooling. **Dependency:** exact fitted GLB and rig measurements. This is the first mandatory gate before an animation replacement can be admitted.

### 3. Replace assumption-only support with constrained interaction

Use observed floor/hand/foot support and paired roles to fit explicit contacts. Apply joint limits and appropriate foot/hand IK; test support release, body weight transfer, floor clearance, grip continuity, pair spacing and recovery. Airborne takes need distinct support states. Never force an airborne interval to ground just to reduce a penetration metric.

**Exit evidence:** support onset/release annotations match the intended phase; no unexplained sliding, floating, interpenetration or impossible limb twist in front/side/overhead views; actor sizes remain fixed. Remaining ambiguity is visible in the gap ledger. Forces and mass stay in game authority rather than being inferred from image motion.

**Owner:** gameplay contact/kinematics and presentation rig review. **Dependency:** exact native rig and complete observation/assumption contract.

### 4. Admit one existing animation replacement candidate

Choose an existing route with a complete input-to-recovery journey. Preserve its action ID and legal windows. Use the comparison binding to inspect phase differences, then author a reviewed presentation mapping instead of automatically applying normalized phase timing. Keep both original and candidate selectable in a controlled local fixture.

**Exit evidence:** legal input starts the same existing action; exact outcomes and authority replay are unchanged; candidate contact aligns with native events; input buffering, interruption, both actor roles and exit states work; the old animation remains a tested fallback.

**Owner:** coordinator integration with gameplay and presentation approval evidence. **Dependency:** rig, support, timing and comparison gates. No wholesale replacement of all animations based on one acceptable loop.

### 5. Qualify visual quality and cost on the real runtime

Render original/candidate with the same wrestlers, camera, scene, seed and quality settings. Inspect normal speed and slow motion from multiple angles, including prone and boundary cases. Measure frame costs on the intended hardware. Re-run relevant ordinary input, pair-state, replay, accessibility, room/multiplayer and soak journeys.

**Exit evidence:** matched video and telemetry, no unexplained stalls or source-fidelity regression, unchanged deterministic outcomes, known performance cost and concrete rollback. Headless parser or authority tests do not stand in for a GPU/device result.

**Owner:** gameplay and presentation qualification; coordinator records the release decision. **Dependency:** one native replacement candidate with complete evidence.

### 6. Scale the library after one route succeeds

Expand by movement family and performer/rig profile. Reuse imported full-take data, named support phases and verified bindings. Track observation coverage, completed candidates, rig-qualified assets, actual native replacements and rejected candidates as distinct counts. Partition any future learning data only after the repository's consent/provenance rules are satisfied; generated variants are not independent holdouts.

**Exit evidence:** each new take has a complete contract and reproducible conversion; family-level regressions and fallback assets remain testable; provenance and expiry survive every derivative.

## Architecture decisions to keep

- Keep source frames, model/candidate frames and native ticks as three explicit clocks.
- Keep camera zoom independent from wrestler dimensions.
- Prefer full motion takes over short isolated poses; fill gaps without erasing their status.
- Store original observations next to estimates rather than overwriting observations with the solver result.
- Record both body and full-loop continuity; a perfectly repeated final frame alone is insufficient.
- Accept better mocap through the same interface, preserving all supplied frames and declared units/axes.
- Keep native events separate from apparent source proximity, effects or a reviewer's phase label.
- Keep generic tooling and documentation in Git; keep private footage and derived motion outside the checkout.
- Use one source integration writer and expected-head updates. Preserve concurrent main changes and all existing release gates.

## Review questions answered by every take

1. Which original file, exact frames, timestamps and actors support it?
2. Which joints are actually observed, interpolated, supplied in 3D, estimated or generated?
3. Does the take have an entry, complete action timeline, recovery and compatible exit?
4. What size is each wrestler, and which native dimensions were verified?
5. Which floor/support/contact assumptions were added, and where do they release?
6. Did numerical continuity improve, and how far did the candidate move from its input proxy?
7. What actual next-stage tool consumed this output, and what did it produce?
8. Which native rig, contact, rendering, device or release gates remain unrun?

Success is a reproducible candidate with an honest evidence chain and a functioning consumer, followed by a narrowly qualified native animation replacement. It is not a larger count of synthetic clips alone.

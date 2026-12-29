# Original native rig inspection

The reference pipeline can now inspect the exact original Chad and Dale GLBs before any animation replacement claim. `native_rig.py` produces `frwf2.native-rig-inspection.v1`: original asset identity, skin/bone inventory, an explicit near/far to anatomical mapping, bind-space mesh bounds, and raw source rest lengths scaled to the selected catalogue height.

This output is an input to native retargeting work. It is not a fitted runtime skeleton or a replacement animation. The inspector reads local repository assets; it does not fetch assets, execute source animation, create contact, or mutate runtime authority.

## Reproduce from a complete source checkout

Select the original GLB's expected blob from the exact trusted Git tree. The inspector rejects different bytes, missing or ambiguous joints, unsupported extra skin influences, external buffers, cyclic hierarchies, and invalid bounds. Assign `near` explicitly to anatomical left or right.

```sh
python tools/refinement-video/native_rig.py \
  public/characters/chad-strand-groom.e7138c119bf8.glb \
  a678fd9ca6b714b5962fd0136c8285a41b18857f \
  /private/roster-sizing-baseline.json chad \
  /private/chad-native-inspection.json --near-side left
```

The baseline file comes from `baseline.py` or an equivalently verified `frwf2.roster-sizing-baseline.v1` receipt. The output is created exclusively rather than silently overwriting a prior receipt. Original game assets are repository assets; private candidate comparison outputs retain their source's nonrenewing deadline.

## What the original assets establish

Assets were read at `511ada064c27ab7610a549fb871221e39ed7d7ce` and independently matched their expected Git blobs.

| Measurement | Chad | Dale |
|---|---:|---:|
| Original GLB bytes | 3,526,716 | 4,130,188 |
| Skinned meshes | 2 | 2 |
| Mesh position samples | 34,771 | 40,513 |
| Native skin joints | 46 | 46 |
| Canonical joint mappings | 15 | 15 |
| Remaining native joints | 31 | 31 |
| Baked animation tracks in original GLB | 0 | 0 |
| Raw bind-space skin height | 1.852587 m | 1.935630 m |
| Selected catalogue standing height | 1.910000 m | 1.930400 m |
| Raw envelope to catalogue scale | 1.030991 | 0.997298 |
| Maximum inverse-bind identity residual | 4.49 × 10⁻⁸ | 4.95 × 10⁻⁸ |

All 15 reference joints have corresponding native joint names. That covers 32.61% of the 46 native joints by name. **Name mapping is not movement capture coverage.** The remaining joints are `abdomen` and 30 finger joints. Existing reference data does not supply their complete motion or joint twist.

The reference rigs have the selected roster height, shoulder, hip, and reach envelopes. Their authored segment lengths differ from the original raw skeleton: for example, the candidate upper arms are approximately 9.24 cm longer for Chad and 9.31 cm longer for Dale after applying catalogue height to the raw native mesh. This is a comparison of two rest representations, not a native fit failure or a measured performer error.

## Required native consumer

The source GLBs keep major body bones as siblings in source space. `src/actors.js:buildActor` performs body-volume fitting, boot fitting, anatomy articulation, athlete binding, pads, catalogue-height scaling, and runtime reparenting before storing rest transforms. A native retargeter must consume that actual fitted hierarchy.

The next consumer must therefore:

1. Execute the exact supported `buildActor` path with the original assets and Three dependency.
2. Solve native local rotations, abdomen distribution, twist, hands, fingers, and feet while preserving the fitted bind pose and segment lengths.
3. Inspect skinned playback and measure pair contact, floor clearance, release, and recovery before replacing any runtime animation.

At this raw-inspection checkpoint, the runner had no installed Three dependency or working local browser executable; those steps were not run. This historical inspector's output fields remain false. The subsequent [native fitting and CPU skin audit](NATIVE-FITTING.md) executes the original actor builder with exact Three 0.188.0 and produces separate fitted receipts. It does not retroactively change the raw inspection or establish GPU/contact/replacement acceptance.

## Validation

Seven authored-fixture tests verify skin bind calculations and nonpromotion, exact asset identity, explicit anatomical sides, malformed/external GLBs, missing or ambiguous mappings, accessor escapes and unsupported influences, and cyclic or ambiguous hierarchies. Both actual original GLBs were then inspected successfully. No raw GLB or private candidate data is added to Git.

These are focused inspector checks. They do not replace native runtime, browser, device, or full game qualification.

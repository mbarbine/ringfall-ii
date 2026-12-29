# Fitted native skeleton and CPU skin audit

The offline pipeline now executes the original `src/actors.js:buildActor` path with the original character GLBs and exact Three `0.188.0`. It exports the fitted native hierarchy and mesh data for downstream local-rotation candidates. This advances the earlier raw GLB inspection: body fitting, boots, anatomy articulation, athlete binding, pads, catalogue scaling, and runtime reparenting actually execute.

The fitting path uses the original supported null texture arguments and no DOM. No browser, canvas, image, or renderer stubs are installed. The source's existing `typeof document` guard skips strand fibres. GPU material displacement, texture appearance, dynamic cloth updates, rendering performance, and native replacement acceptance remain separate.

## Exact-source inputs

`native-fit.mjs` requires two manifests and verifies their bytes before importing native code:

| Input | Contract |
|---|---|
| Game closure | `frwf2.exact-source-native-rig-fixture.v1`: exact revision/tree, `complete: true`, roots `src/actors.js` and `src/league.js`, and `modules` with repository-relative paths and Git blob digests. `assets` separately identifies each original GLB. |
| Three closure | `frwf2.external-dependency-source.v1`: `repository: mrdoob/three.js`, exact revision, `version: 0.188.0`, and pinned package/build/addon file digests. |

The adapter checks import coverage, package version agreement, declared source and asset identities, bounded files, and path containment. Missing files or mismatches fail. It neither installs packages nor fetches network resources. The original GLBs must be self-contained and contain no texture images for this headless path.

The initial executed fixture verified 708 game files and both original GLBs at `cee3193f672f6062e9b318ac70e4841789d50898`, plus seven official Three files at `ef8cc6431ec0caea30aa9326dcf5d55d83f77391` (`r188`). The downstream review manifest adds the exact official `GLTFExporter.js` as its eighth file while retaining the original seven bytes. Each job uses one manifest consistently and records its digest. Dependency files are temporary local runtime inputs, not vendored copies added to this repository.

## Produce fitted data

```sh
node tools/refinement-video/native-fit.mjs \
  --repo /private/frwf-exact-source \
  --source-manifest /private/native-source-closure.json \
  --three-manifest /private/three-source-manifest.json \
  --out /private/native-fit-output \
  --ids chad,dale --near-sides left,left
```

Anatomical near/far assignment is explicit. The example chooses a mapping; it does not establish the performer's anatomical side from the footage. `--dependency-manifest` is an alias for `--three-manifest`. Conflicting aliases fail. `--without-meshes` can produce only skeletal receipts when a consumer does not need geometry.

The destination must be new and outside the source checkout. Existing evidence is not overwritten. Successful stdout is JSON; errors go to stderr and return a nonzero exit status.

### `frwf2.native-fitted-rig.v1`

Each profile receipt includes all native joints with stable indices, names, nearest parent joint indices, local translation/rotation/scale, world rest matrices, and parent bridge matrices. Matrices are column-major; quaternions use `[x, y, z, w]`. A root bridge is the actual nonjoint parent world transform. A descendant bridge includes any intervening nonjoint transforms between its parent joint and actual parent.

The receipt also contains actor/pivot/body transforms, explicit canonical mappings, fitted mesh bounds, catalogue dimensions, native contact-chain lengths, and source identities. Local transforms must be combined with their ancestors; body scale is already represented and must not be applied twice.

| Actual fitted result | Chad | Dale |
|---|---:|---:|
| Native joints | 46 | 46 |
| Fitted standing height | 1.9100 m | 1.9304 m |
| Fitted floor minimum | approximately 0 m | approximately 0 m |
| Upper arm length | 0.290986 m | 0.299280 m |
| Forearm length | 0.343608 m | 0.351254 m |
| Thigh length | 0.457736 m | 0.469727 m |
| Shin length | 0.450709 m | 0.457008 m |

These are fitted game-rig measurements. They are not performer measurements. The canonical reference covers 15 joint names; abdomen and 30 finger joints remain additional native degrees of freedom. A downstream solver must retain their declared provenance rather than label rest or authored poses as captured movement.

### `frwf2.native-fitted-meshes.v1`

Each profile exports six fitted meshes: five skinned meshes and one static mesh. The data contains positions, normals, vertex colours, indices, groups, material base values, mesh transforms, native skin joint indices, inverse binds, bind matrices, morph position arrays, and current morph influences. Chad has 43,638 exported vertex samples and Dale 49,604.

CPU skin consumers apply morph state, bind matrix, current native joint world matrices with inverse binds, bind inverse, and mesh world transform in that order. For attached binding, the bind inverse follows the current mesh world matrix. Static meshes use their parent joint/bridge and local transform. Material shaders are not reproduced by these arrays.

The package includes source verification, per-profile receipts, mesh data, a summary, and checksums. Original game-rest data is separate from source-video-derived candidates and their expiry.

## Audit an offline candidate

```sh
node tools/refinement-video/native-skin-audit.mjs \
  --repo /private/frwf-exact-source \
  --source-manifest /private/native-source-closure.json \
  --three-manifest /private/three-source-manifest.json \
  --candidate /private/E01-native-retarget.json \
  --out /private/native-skin-audit
```

The audit consumes `frwf2.native-retarget-candidate.v1`. It verifies the fitted receipt digest against a fresh native build, requires complete 60 Hz frame and joint coverage, validates finite unit quaternions and native ordering, and enforces the original nonrenewing candidate expiry. It applies local rotations and root translation while preserving fitted local offsets and scales.

Every supplied frame and every fitted mesh vertex is evaluated with actual Three `getVertexPosition` and the native world transform. Work exceeding the explicit operation bound fails rather than sampling silently. The output preserves the candidate; it applies no floor or pose correction.

`native-skin-audit.json` reports forward-kinematics agreement, segment invariance, complete vertex coverage, minimum mesh heights, penetration counts, and loop vertex differences. `native-skin-frames.jsonl` retains frame/actor-specific values and source linkage. The review plane defaults to authored `Y = 0`; it is not recovered venue geometry. Clearance does not establish support, pair grip, mesh intersection clearance, or valid combat contact.

CPU evaluation is recorded as `native_fitted_skin_cpu_evaluated: true`. Native animation acceptance, contact validation, source fidelity, runtime promotion, training eligibility, and replacement eligibility remain false. A separately authored support candidate must preserve the raw audit and report its changes and tradeoffs before being re-audited.

## Verification

Eleven focused Node tests pass with the exact fixture supplied. They cover dependency/source rejection, actual native fitting for both profiles, all-joint local-to-world reconstruction, deterministic fresh builds, exported skin interoperability against actual Three under an authored probe pose/morph, non-destructive output handling, expiry, complete candidate coverage, measured native floor penetration, and the explicit all-vertex work limit.

```sh
FRWF2_NATIVE_FIT_REPO=/private/frwf-exact-source \
FRWF2_NATIVE_FIT_SOURCE_MANIFEST=/private/native-source-closure.json \
FRWF2_NATIVE_FIT_THREE_MANIFEST=/private/three-source-manifest.json \
node --test tests/refinement-video-pipeline/native-fit.test.mjs \
  tests/refinement-video-pipeline/native-skin-audit.test.mjs
```

Without those fixture inputs, native checks are explicitly skipped and cannot be counted as native validation. These focused tests do not replace the complete game, GPU, browser, device, or human qualification gates.

# G03 — broken-table support continuity

Reference: operator-supplied FRWF performance footage, previously reviewed prop-transition persistence observations (W003, W004, W006 and W007). Only the qualitative requirement to follow independently moving and settling panels is used here. No raw footage, personal measurements, learned policy or real-world contact forces are included. The timing envelope is an authored presentation decision, not fitted biomechanics.

## Scope and result

`src/table.js` now shares the existing leaf-motion parameters between the renderer and the support-plane query. The late-phase support follows the current panel footprint and rebound, with a continuous .22–.29 s handoff and unchanged settled height. Invalid samples return zero instead of NaN. No damage, action, authority, table fracture timing or gameplay-state behavior is changed.

Matched local Node v22.16.0 module tests: original table blob f7b690854f384b3f4fddf5a3842bc3b03eb336c7, candidate 63279d82432b6f9d77c6be81f057fd6a4b333e00; exact new test blob 7813a0a4f8378b91fdb5eaa51b6cd3996bc36cd9. Baseline 1/3 passed; candidate 3/3 passed twice. The test executes the actual two exported functions using a minimal scene-graph transform observer and a fixture for the unused league import; no Three.js rig or simulation was run. Runtime is below the package's required Node >=22.19.0; supported runtime and native tests remain necessary.

Across two floor heights, both panels and nine interior points per panel, with one-millisecond samples from .22 to .34 s (4,356 samples per version), mean absolute height mismatch was 68.07355 mm baseline and 36.29301 mm candidate. The gradual support handoff deliberately leaves a mismatch at its start. Over .29–.34 s (1,836 samples), baseline mean 22.53393 mm, max 57.68488 mm, 288 within 1 mm; candidate all 1,836 within 1 mm, error at floating-point precision. 4,002 rendered transform snapshots were strictly identical across both modules. The sample count is deterministic geometry sampling, not independent human poses, contact events, or measured foot penetration. No inference of training or actual playability improvement is made.

Log SHA-256 baseline ecc02c29092a1224fd5731e4a7f530ca217a26444b63d2271c0d2ff20e90db60; candidate 6fa516ea775473a574639cb100d601fd5a96436f0a90e956e9b6f1179244ec1f; repeat 2033b392eb24aa8455e6b60e10aefc51a99823f852a28e1da03f082d37016d50; metrics 462876ae8d4a1439abfcba29de34022d82526851f48532244179e84d89db0886.

## Outstanding

Run the existing fitted-rig board-footing and actual table-break/recovery tests using the supported Node and exact Three.js dependency; review matched normal-speed native playback, both seats and venue floors, with controls/authority unchanged. Confirm build and serving independently. Rollback the narrow source correction by reverting its commit, without rolling back concurrent changes.

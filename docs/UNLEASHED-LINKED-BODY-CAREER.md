# Unleashed — linked body response, animated renderer benchmark and career records

- Four linked angular masses (pelvis, abdomen, chest, head) feed the existing fixed-step limb and support solver during eligible rules39 landings. Small proximal rotations transfer load into the chain while the authored root remains kinematic. Not a full active ragdoll or arbitrary mesh collision.
- Renderer Lab adds a deterministic, animated two-wrestler fixture using actual source rigs and the match simulator. Stock materials are deliberately used on both WebGL and WebGPU; the report explicitly does not establish production shader parity. Asset failures release partially loaded rigs. Existing deck fixture remains.
- Arena resolution updates compare the actual pixel ratio with the capped target to avoid skipping a resize when DPR and the independent pixel budget interact.
- Career saves now validate counters, roster IDs, venue IDs and scouting values. Completed bookings credit venue win/loss/draw history and the career UI shows venue coverage. Duplicate or mismatched booking results do not advance progression.

Run `node --test tests/linked-body-career.test.js tests/render-lab-benchmark.test.js tests/articulated-contact.test.js`, repository tests, legacy gates and browser/device checks. Isolated 440 body samples passed while authoring. No physical GPU, actual animation, career integration or full suite results are claimed. Native WebGPU gameplay and high-resolution authored hero assets are outstanding.

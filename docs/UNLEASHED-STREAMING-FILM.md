# Unleashed — asset streaming, crowd direction and film edit lists

Base: `be32c7f46f3638c278c5abf62788ce05b27c359a`. Integrates three presentation/infrastructure improvements into the current client:

- One shared priority scheduler limits concurrent top-level GLTF and texture load operations to six. Wrestler geometry and skin receive priority; existing promise caches and resource ownership stay intact. In-flight tasks are not preempted, subordinate GLTF network requests are not individually throttled, and old archived renderer graphs are unchanged. This is bounded loading, not a new R2 streaming format.
- Full-quality gallery spectators use the existing spatial, delayed event cue sampler and its event-specific terrace poses (anticipation, recoil, disbelief, counts, rallies). Reduced-motion and compact paths retain existing behavior. The old event-specific gesture is not applied on top of the new one.
- Exhibition exposes a local Reel JSON export. It contains a chronological nonoverlapping edit decision list, recorded source ticks, contact beats, camera cuts, retimed edit offsets and public replay links. No screen capture, external upload, unobserved simulation or MP4 export. Motion preferences are respected.

Run `node --test tests/unleashed-streaming-film.test.js`, the repository suite, browser tests and legacy gates. Compare cold and warm loading, memory, visual crowd motion and replay export on physical devices. The scheduler priority and failure recovery were exercised in isolation. Actual browser, repository and GPU results remain pending. This does not implement native WebGPU gameplay, new hero meshes, full-body physics or the full open-world scope.

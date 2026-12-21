# FRWF Spatial — proposed augmented reality architecture

Optional post-freeze extension, not current feature. Start with a tabletop spectator/replay experience in which virtual wrestlers perform inside a virtual ring anchored to a suitable surface; later approved controller-driven virtual arena. Do not turn real bystanders into targets, encourage real fighting, use physical strikes as an input requirement or encourage dangerous stunts. No production AR until core game qualification, owner approval, rights and device safety review.

## Technical approach

Feature-detect WebXR and immersive-ar support on named devices; HTTPS, explicit session permission, bounded reference spaces and fallback. [MDN WebXR](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API) documents secure-context requirements and limited availability. Treat browser/device compatibility as a gate, not an assumption. Use inline 3D / normal replay fallback if AR unsupported, denied, lost tracking or user exits. [Khronos glTF](https://www.khronos.org/gltf/) is the recommended portable runtime model format, not automatic cross-engine animation parity. Evaluate native AR adapters only after web pilot and actual user need.

```mermaid
flowchart TD
  UI["User selects tabletop or replay"] --> Cap{"Secure supported AR session?"}
  Cap -->|no| Fallback["Normal 3D spectator / replay"]
  Cap -->|yes| Permission["Explicit user permission"]
  Permission --> Anchor["Virtual ring anchor / scale / bounds"]
  Tape["Versioned replay or virtual match event stream"] --> Pose["Existing motion / pose / event adapter"]
  Anchor --> Scene["XR scene / camera transform"]
  Pose --> Scene
  Scene --> Frame["Device XR render loop"]
  Frame --> Health{"Tracking and comfort OK?"}
  Health -->|yes| Scene
  Health -->|no| Exit["Pause presentation / safely exit"]
  Exit --> Fallback
```

Spatial adapter must not alter fixed-step authority, target selection, health or replay. AR view transforms are presentation only; real-world geometry used only for safe anchoring/visual occlusion when supported, never actual person detection or targeting. No real-world location/room scan upload or retention by default. Consent, minimum data, local processing, no camera recording without explicit separate permission, cleanup on end. Respect tracking loss, safe seated/tabletop interaction, reduced motion, comfort, bounds and immediate session exit. Virtual controller/touch only; no need for physical fighting.

## Staged delivery

- AR0 design: permissions, safe virtual tabletop, actual device support matrix and threat/privacy review. No new runtime.
- AR1 pilot (after 1.0/core approval): original replay in miniature virtual ring, selectable camera/scale and exit; same tape as normal display. Real hardware and fallback.
- AR2 approved spectator/live event adapter: bounded frame/state stream, reconnect and independent clock; no spectator write authority.
- AR3 optional virtual gameplay adapter: existing supported controls and virtual opponent only, after comfort and authority conformance. No real-world combat training or targeting.

Acceptance: correct permission denial/fallback, stable anchor/scale, lost tracking and resume, exit and resource disposal, no camera data persistence, replay equality, native-device frame/thermal and comfort review. Separate capture/asset rights and actual physical hardware evidence. No promise of universal AR support or June delivery. See [platform strategy](COMBAT-SIMULATION-PLATFORM.md), [quality bar](CINEMATIC-QUALITY-BAR.md), [testing](TESTING.md).

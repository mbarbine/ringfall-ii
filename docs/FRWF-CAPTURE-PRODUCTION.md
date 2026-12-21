# Original FRWF motion capture, photography and cinematic production

## Expanded cinematic review standard

![Proposed matched real-footage and gameplay review](architecture/platform/png/A1-cinematic-realism.png)

[Quality rubric](CINEMATIC-QUALITY-BAR.md) · [expanded aerial/climbing capture requirements](LIVING-WORLD-AND-TRAVERSAL.md) · [portable runtime contracts](COMBAT-SIMULATION-PLATFORM.md). Capture safe staged original takes, approve likeness and derived-asset rights separately from SDK licensing. Normal-speed matched interactive footage, actual contact and player control are primary gates.

## Proposed motion and asset architecture

![Original FRWF motion capture integration flow](architecture/png/02-animation-mocap.png)

![Original FRWF asset production flow](architecture/png/18-asset-production.png)

[Future recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [Full atlas](architecture/README.md). Diagrams describe planned integration, not completed captures.

Target: authentic FRWF performer movement and likeness, real venues/materials/light, original sound and camera language. Michael and FRWF team supply source footage and creative approval. No approved production mocap library or photoreal claim established by current review. Preproduction allowed during freeze; runtime integration follows explicit freeze exit. Reference video/photography is not automatically skeletal motion capture.

![Existing game exhibition screenshot](media/exhibition.jpg)

*Existing stylized game capture, not new live-action footage.*

## Acquisition requirements

- Written performer/likeness/voice/location and commercial-use permissions, derivative rights, access/distribution, retention and revocation plan. Restricted original masters; no upload to external model/capture service without authorization.
- Trained performers, qualified wrestling/stunt supervision, rehearsed safe choreography and appropriate mats. Do not perform dangerous contacts for capture; use controlled simulation, separate reaction takes and composites.
- Calibrated multi-view/optical/suit workflow: scale, floor plane, intrinsics/extrinsics, synchronized clocks/timecode, color chart/exposure and reference neutral pose. Suggested 60–120 fps for fast motion depending on equipment; validate on pilot. Both partners recorded together.
- Original photography: neutral front/side/rear body, faces/eyes/hands, proportions, hair, wardrobe, boots, materials and scale. Venue plates, canvas, rope, equipment and light positions. Actual hard cam, ringside, low-angle, overhead, close-up footage with lens/exposure/camera metadata. Original foley, crowd, room tone, rope, cloth, footsteps and controlled impacts.
- Capture data management: source SHA-256, take/scene/camera IDs, roles, source FPS, calibration, rights reference, actor/receiver classes and review. Distinguish raw source vs public derivative.

| Family | Required takes / review |
|---|---|
| Locomotion | Neutral, guard, start/stop, pivots, lateral/backpedal, sprint, skid, jump/land, crawl/rise; support and root |
| Strikes | Existing punches/kicks/headbutts, directions/combos, miss, guard and recovery; contact phase |
| Paired | Grip/lift/carry/slam/throw, release/reversal/escape; both roles and height/mass extremes |
| Ground/ropes | Mount/drop/drag, roll/defense, crossing/climb/descent/aerial and landing; hand/foot supports |
| Reactions | Region/direction/severity, stagger, knee, loss of balance, fall and recovery; no automatic knockdown |
| Identity | Individual stance/fatigue/mannerism, face/entrance/celebration |
| Venue/film | Photographic materials, practical lights, crowd, camera and sound references |

## Ingest and runtime integration

```mermaid
flowchart TD
  Raw["Original synchronized FRWF masters"] --> Rights["Rights / checksums / restricted storage"]
  Rights --> Motion["Motion solve / clean / retarget"]
  Rights --> Photo["Photo reference or photogrammetry / PBR"]
  Rights --> Film["Camera and audio reference / edit"]
  Motion --> Clip["Paired contact / clip manifest"]
  Photo --> Rig["Skinned rigs / material / four LODs"]
  Clip --> Mix["Authority phase aligned mixer / IK / fallback"]
  Rig --> Mix
  Film --> Cue["Virtual camera + event-driven audio"]
  Mix --> QA["Actual input / rig / visual / hardware QA"]
  Cue --> QA
  QA -->|approved| Asset["Versioned optimized runtime assets"]
  QA -->|reject| Motion
```

Deliver immutable source masters, source FBX/BVH or equivalent, cleaned skeletal/animation authoring files and runtime glTF/GLB, PBR texture masters/derivatives and audio. Evaluate chosen capture tools on two-performer pilot; Blender or approved DCC for skinning/retarget; no new installed software claim. Normalize scale, Y-up/meters convention after verifying engine axes, skeleton/rest pose/root, handedness, source FPS and contact phase. Preserve paired take IDs, actor/receiver phase map, foot/palm/head anchors, start/contact/release/end frames and support. Bounded phase-aware time warping, locomotion matching, IK and secondary physics; deterministic procedural fallback until equivalent/better. Do not change authoritative timing/damage to fit clip. New authority requires epoch and owner review.

Proposed manifest example, NOT a real take:

```json
{
  "schema": 1,
  "takeId": "FRWF-PILOT-PAIR-001",
  "status": "planned",
  "rightsRef": null,
  "sourceSha256": null,
  "sourceFps": null,
  "roles": ["owner", "receiver"],
  "moveIds": [],
  "contactFrames": [],
  "runtimeAsset": null,
  "review": null
}
```

Keep actual private identity/agreements outside served assets. Large binaries stage in authorized full checkout with content-addressed manifest; don't invent assets/hashes. [Character manifest](../public/characters/manifest.json), [materials](../public/characters/materials.json), [audio provenance](../public/audio/provenance.json), [venue kit](../public/kit/sources.json), [art verification](../tools/verify-art.mjs). Existing [cinema asset generator](../tools/cinema-assets/README.md) creates procedural plates/sprites/grunge/stingers, not human capture.

## Pilot, review and scale

Two complementary FRWF characters and one venue first; compare matched framing/exposure against real footage, normal speed and slow-motion from both sides, actual player controls. Evaluate anatomy, identity, motion, contact, support/weight, skin, hair/cloth, expression, light, sound, lens and camera. Review failures rather than hiding them. Record ratings and sample sizes. Four LODs and charter hero budgets (60k–120k triangles, 40–60 facial blendshapes, 2K–4K textures, 80–150 joints) are proposed profiling targets, not current assets. Real desktop/mobile and native GPU/fallback qualification separate. Only scale after pilot accepted; preserve existing animations and identity until replacement passes. Original 660 distinct moves/1,000 approved clips are aspirational separately audited targets after freeze; no renamed duplicate count. Capture throughput, availability and rights are schedule dependencies. [Roadmap](UNLEASHED-1.0-EXECUTION-ROADMAP.md), [visual review](VISUAL-REVIEW.md).

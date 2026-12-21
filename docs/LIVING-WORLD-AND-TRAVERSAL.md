# Living world, arena, environmental melee and aerial/climbing

The world should feel alive during and between fights: believable people, active venues, changing atmosphere, legible objects, coherent physical movement and persistent consequences. Dense, high-quality existing spaces first; future districts, expanded aerial and climbing mechanics require post-freeze approval. No new world, move family or runtime change is authorized by this document.

## Living environment architecture

```mermaid
flowchart TD
  W["Versioned world clock / seed / district state"] --> A["Activity scheduler"]
  A --> N["NPC roles and bounded local behaviors"]
  A --> C["Crowd section behavior"]
  E["Actual combat / booking events"] --> R["Local reaction and interest"]
  R --> N
  R --> C
  O["Object ownership / surface graph"] --> S["Interaction eligibility"]
  S --> M["Explicit match / encounter authority"]
  M --> E
  N --> P["Presentation, audio, light and animation"]
  C --> P
  O --> P
  W --> K["Checkpoints / save migration"]
  P -. read only .-> Q["World, rig and performance QA"]
```

Current Showground and five venues are first obligation. Design individual NPC roles (spectator, referee, staff, training partner, event participant), schedules and local reactions from world clock and seeded state. Separate ambient cosmetic randomness from gameplay RNG; fixed authority owns match decisions. Near field receives full animation/behavior, middle field uses simplified pose and activity, distant crowd uses instancing and low frequency updates. Section-local reaction propagation to actual impact, escape, reversal, entrance and score; no fake reactions masking missed contact. Crowd movement and camera never obscure the action. Preserve individual identity over a session, variation without jitter/repeated identical loops. Spatial sound, ambient layers, event lighting and real FRWF location/venue photography give each space a distinct character. Use original footage, not other-game assets.

## Environmental object contract

Existing chairs/bins/tables/rails first; future fictional melee object classes and climbable structures only when approved. Model stable object ID, ownership, support/contact geometry, mass/material, available grips, placement, held/released/broken/settled state, collision and allowed action families. Use event-led physical response and deterministic persistent debris or explicit cleanup, not a visual proxy that never collides. Allow legal defense and recovery. Preserve multiplayer authority and replay identity, no arbitrary real-world object weapon guidance. Environmental effects and collision must obey room/persistence boundaries. Clear player prompts and recoverable failure when route is blocked.

## Aerial and climbing program

Major expansion vision: fighting on ropes, apron, posts and platforms, climbing routes, aerial transitions, high-angle cinema, believable launch, landing and interrupted motion. Expand verticality and open-world traversal as fictional gameplay, not instructions for real dangerous stunts. Existing post, rope crossing, rebound, dive, aerial and climb/descent must be fully qualified first.

```mermaid
flowchart TD
  Input["Intent / direction / approach velocity"] --> Query["Affordance query: support, height, clearance"]
  Query --> Legal{"Legal route?"}
  Legal -->|no| Safe["Readable refusal / recover"]
  Legal -->|yes| Entry["Claim traversal and surface ownership"]
  Entry --> Support["Phase-aware hand/boot anchors / transfer"]
  Support --> Choice{"Climb / perch / cross / release"}
  Choice -->|climb or cross| Transfer["Next support / settle"]
  Choice -->|launch| Flight["Authoritative trajectory + pose"]
  Choice -->|interrupted| Recover["Legal escape / fall / recovery"]
  Flight --> Resolve["Actual contact or miss / landing surface"]
  Resolve --> Recover
  Transfer --> Ready["Return control"]
  Recover --> Ready
```

Future feature groups: vertical movement graph (ledge/platform/ladder/rope/post where modeled), climb/descend/lateral transfer, transition between traversal and legal attacks, directional launches, aerial avoidance/counters, paired airborne animation, safe descent or failure, environmental landing and recovery. Use authored anchors and calibrated collision/support data, not teleport to target or a guaranteed aerial hit. Treat launch/contact/landing as separate phases; only resolved legal contact can injure fictional opponents. Include fall outcomes driven by actual state, region, momentum and surface; balance and recovery before next action. Root/motion warping bounded; preserve authority path and interpolation. Never impose a new aerial camera cut that loses control.

Acceptance matrix: approach and failed approach, guard/escape/contest, each side and corner, both seats and size classes, all current ring venues, open-space routes after gate, actual support and clearance, no unintended penetration, held movement and recovery, event/HP/cost identity, camera view and device performance. Test physical input, actual GLBs, replay and room parity. Use risk-based scene covering arrays for future world complexity and explicit no-run entries.

## Integration sequence

0.5.1: close current traversal/props/venue/mode and crowd defects. 0.7: original capture and paired vertical movement pilot; 0.8: authentic arena/crowd/lighting/audio visual approval. 0.9: bounded visible-state opponent navigation and existing environmental intelligence. 1.0: qualification of approved scope. 1.1+: new connected districts, broader aerial/climbing and object families only after core and platform owner gate; adjust timeline with capture capacity. Profile world streaming, path failure, memory, frame, CPU active actors, DO cost and save compatibility. Keep player experience enjoyable and readable; detail is not valuable if it reduces agency.

[Phase 8–10/17/19 diagrams](architecture/README.md) · [Future recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [Quality bar](CINEMATIC-QUALITY-BAR.md).

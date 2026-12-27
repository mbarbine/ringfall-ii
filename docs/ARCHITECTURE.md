# FRWF2 architecture · current and target

## Control plane and learning plane

Keep the existing deterministic match authority isolated from optional AI, media, telemetry and scheduling. The implemented local refinement plane consumes consent-attested private exports, separates player observations from scheduled proxy fixtures, and schedules pinned native evaluations with durable receipts. Cloudflare Workflows, Queues, private R2 artifacts, D1 read models and AI Gateway are target adapters, not claims of provisioned services. See [the full architecture and operational contracts](AI-REFINEMENT-AND-SCHEDULING.md) and [headroom](CLOUDFLARE-HEADROOM.md).

## Portable engine and spatial extensions (proposed)

![Proposed portable combat runtime](architecture/platform/png/A0-combat-platform.png)

[Platform contract and host adapter](COMBAT-SIMULATION-PLATFORM.md) · [Spatial AR](SPATIAL-AR-ARCHITECTURE.md) · [Integration gate](architecture/platform/png/A7-platform-integration.png). Preserve existing authority; prove flagship parity before extraction. No new runtime scope during freeze.

## Proposed architecture atlas

![Proposed combat input and authority architecture](architecture/png/01-combat-input.png)

![Proposed hybrid character physics architecture](architecture/png/03-hybrid-physics.png)

[Full future-state recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [All phase diagrams](architecture/README.md). Current and proposed architectures remain distinct.

Logical ownership, not literal import graph. [Historical inventory](architecture-inventory.md) remains pinned. Current source reviewed Dec 21, 2026.

![Existing ringside game screenshot](media/ringside.jpg)

```mermaid
flowchart TD
  D["Keyboard / touch / pad"] --> I["Capture edge + modifiers"]
  I --> C["Explicit intent / local context"]
  C --> S["Local rules 39 authority"]
  I --> R["Remote RingRoom authority"]
  R --> P["Versioned frames / receipts"]
  S --> E["Action instance / contact / HP"]
  S --> T["Recorded commands / seed / rules"]
  T --> H["Historical authority"]
  H --> P
  E --> A["Pose / IK / physical response"]
  P --> A
  E --> V["Event audio / HUD / camera / VFX"]
  A --> G["Three.js Arena"]
  V --> G
  S -. observe .-> Q["Fight Lab / evidence"]
  G -. observe .-> Q
```

| Layer | Source ownership |
|---|---|
| Capture/intent | [input](../src/input.js), [local context](../src/local-combat-context.js), [context command](../src/context-command.js), [simple combat](../src/simple-combat-input.js) |
| Authority | [simulation](../src/simulation.js), [league](../src/league.js), [queue](../src/command-queue.js), [action state](../src/action-state.js), [live action](../src/live-action-pipeline.js) |
| Contact | [exchange](../src/exchange.js), [symmetric exchange](../src/symmetric-exchange.js), [mat](../src/mat-exchange.js), [contact record](../src/contact-record.js) |
| Rig | [actors](../src/actors.js), [contact](../src/contact.js), [grip fit](../src/grip-fit.js), [articulation](../src/articulated-response.js), [fall motion](../src/fall-motion.js) |
| Presentation | [main](../src/main.js), [arena](../src/arena.js), [sound](../src/sound.js), [cinema](../src/exchange-cinema.js), [impact](../src/impact-presentation.js) |
| Observability | [fault](../src/runtime-fault.js), [liveness](../src/combat-liveness.js), [gameplay](../src/gameplay-evidence.js), [visual](../src/visual-action-audit.js), [impact](../src/impact-evidence.js) |
| Compatibility | [archive](../src/archive/), [legacy](../src/legacy/), [modern boundary](UNLEASHED-MODERN-RUNTIME.md) |
| Build/platform | [Vite](../vite.config.js) game/exhibition/render lab/GPU arena; Three 0.188.0, Node ≥22.19, CI Node 26; [Cloudflare](CLOUDFLARE-ARCHITECTURE.md) |

```mermaid
sequenceDiagram
  participant H as Human
  participant I as Capture
  participant S as Authority
  participant R as Renderer
  participant Q as QA
  H->>I: Edge, direction, modifiers
  I->>S: Original press identity and native command
  S-->>I: Queued or disposition
  alt Legal start
    S->>R: Action instance / phase / target
    S->>Q: Started receipt
    S->>S: Resolve hit / block / miss / evade
    S->>R: Actual event / reaction
    R->>Q: Final bones / pose ticks
    S->>Q: Contact identity / HP / cost
    S->>R: Recovery or legal continuation
  else Interrupted / invalid
    S-->>I: Canceled / rejected / expired
    S->>Q: Reason; no invented hit
  end
```

Local deferred rope/landing may end before authority receives command: record local-only terminal status, never forge a simulation receipt. A started move is not a hit. Multi-contact moves need explicit contact ordinals; both rigs animating does not mean two damage events. Room remote authority and local prediction/presentation stay distinct. Authority owns outcomes; camera, GPU, animation and AI text do not. Preserve historical dispatch and deterministic seed/tape; new authority epoch needs archive, migration and approval. No wholesale engine rewrite or new MakeHuman runtime.

## Proposed post-freeze architecture

```mermaid
flowchart LR
  F["Original FRWF takes / photography / audio"] --> O["Rights / calibration / cleanup"]
  O --> L["Versioned motion / rig / material assets"]
  L --> P["Offline pose/contact indexing"]
  A["Deterministic authority clock"] --> M["Phase-aware motion mixer"]
  P --> M
  M --> I["Retarget / paired IK / bounded response"]
  I --> G["Qualified WebGL fallback / WebGPU"]
  A --> C["Event camera / sound"]
  C --> G
  G --> Q["Actual gameplay / rig / human review"]
  Q -->|approve version| L
```

Use approved local candidate library, bounded time warping and deterministic procedural fallback; no remote model in hot loop. See [capture pipeline](FRWF-CAPTURE-PRODUCTION.md), [coverage](GAMEPLAY-COVERAGE.md) and [testing](TESTING.md).

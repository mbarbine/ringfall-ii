# Ringfall II roadmap

**Current release line: 0.5.3 · rules 39 · feature freeze** (defect fixes only; no new features on this line).

This is the public roadmap. The complete engineering ledger behind it — every workstream, receipt and reconciliation — is preserved in [docs/ROADMAP-LEDGER.md](docs/ROADMAP-LEDGER.md), and the exact current state, including what is verified and what is still open, lives in [docs/CURRENT-STATE.md](docs/CURRENT-STATE.md). Production is deployed by the owner from main at his own cadence; main can be ahead of production, and CURRENT-STATE records the exact correspondence.

## Now

- **Project Renaissance (December 30 engineering cycle).** Combat and room checks, the GPU Arena and Film Studio, the paired synthetic Motion Lab, offline learning and the private evidence desk. The [Renaissance guide](docs/renaissance/README.md) and its [execution ledger](docs/renaissance/EXECUTION-LEDGER.md) carry the detail; R00–R13 checks run alongside the original F00–F10 gates. Renderer, physical-tracking and learned-policy changes require independent qualification before any default changes.
- **Private multiplayer (January 1, 2027).** Source on main supports private rooms of two through six players; ranked play stays one on one. The Worker owns the 60 Hz simulation clock, room clients negotiate capacity before taking an extended seat, and each client keeps a separate view of command feedback. Local coverage: `npm run test:rooms`, `node tools/room-stress.mjs` (the January 1 run checked 65,799 ticks, 854 hits and 61,815 viewer updates across all five venues and five room sizes), `node tools/room-broadcast-benchmark.mjs`, and a Playwright room-capacity spec that joins six independent browser contexts against a local Worker. **Qualification remains open:** input latency, visible motion and recovery still need verification on independent hardware, including a physical phone.

## Next: qualification and stabilization

The repair line is implemented; what remains is proving it, per area:

- **Input and agency** — physical phone/tablet/controller timing and the full device comfort and latency matrix.
- **Intention and CPU** — calibrated probabilities, a richer player-intention model, broader fairness and human-preference studies.
- **Contact and falls** — full active ragdoll, mesh-surface penetration certification, complete motion-family review.
- **Objects** — full volumetric pair/world collision, arbitrary destruction, multi-object persistence.
- **Liveness and operation** — actual cost/capacity, a 24-hour wall-clock show, complete in-flight room restoration, account/moderation work.
- **Art and performance** — the six supplied visual-reference targets (natural hand/body contact, expressive faces, distinct cloth/skin/hair, worn roughness, localized light, independent venue life), physical GPU/thermal budgets and continuous visual review.
- **Release** — Node, card, room, build, browser and rendering results recorded against one revision, with deployment receipts kept separate. Physical-device, WAN and human-quality approval remain separate gates.

The stabilization milestone stays independently gated. A completed repair release does not mean the full program is complete.

## Design goals

Players must be able to tell a clean hit, a block and a miss apart with the feed hidden. Aim, reach, stamina, timing and the opponent's choices decide the outcome. A seeded match must give the same result on the authority and in a replay. A camera cut cannot take control away during a counter window. Live rooms, reduced motion and a blood toggle are part of the release checks.

## The road to Unleashed 1.0

The [Unleashed 1.0 execution roadmap](docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md) is the plan of record for the 1.0 line: existing gameplay hardened through the F00–F10 acceptance gates, the fitted-rig suite on actual wrestler models, the full match sweep on every venue, and browser checks on desktop and phone layouts before any hardware-support claim. The conditional six-month 1.0 target is a target, not a guarantee of all future capabilities.

## Release lineage

| Release | Rules | Notes |
| --- | --- | --- |
| 0.5.3 | 39 | Current line; Renaissance cycle and private multiplayer on main |
| 0.5.1 Contact Repair | 39 | Contact, lift and cover-post repair; [evidence](docs/evidence/0.5.1-validation.md) |
| 0.38.0 Full Contact | 37 | |
| 0.37.0 Breakfall | 36 | |
| 0.36.0 Live Wire | 35 | |
| 0.35.0 Wild Card | 34 | |
| 0.34.0 Riot Act | 33 | |
| 0.33.0 Roughhouse | 32 | |
| 0.32.0 First Bell | — | [evidence](docs/evidence/0.32.0-validation.md) |

The full history — every release back to 0.11.0, with its rules and receipts — is in [docs/release-history.md](docs/release-history.md) and the ledger.

## Gated proposals (beyond the core game)

These are charters and research tracks, not commitments; each is gated behind the core game's qualification:

- The [cinematic combat simulation platform](docs/COMBAT-SIMULATION-PLATFORM.md) charter and its [quality bar](docs/CINEMATIC-QUALITY-BAR.md).
- The [worldwide combat research atlas](docs/research/combat-atlas/README.md): 26,720 schematic scenario panels across 67 SVG sheets, 19 combat categories, 8 arena representations and 5 ordered body pairings — research references, not shipped motion.
- [Spatial AR](docs/SPATIAL-AR-ARCHITECTURE.md) and native WebGPU experiments (approval and qualification required; see the G13 gate in [docs/CURRENT-STATE.md](docs/CURRENT-STATE.md)).

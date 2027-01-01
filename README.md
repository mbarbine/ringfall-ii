# Front Royal Wrestling Federation · Ringfall II

**A ground-up wrestling game and training simulator built around the original FRWF roster, venues and artwork — playable entirely in your browser.**

[![Game acceptance](https://github.com/mbarbine/ringfall-ii/actions/workflows/verify.yml/badge.svg)](https://github.com/mbarbine/ringfall-ii/actions/workflows/verify.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

## ▶ [Play now — frwf2.ja1.io](https://frwf2.ja1.io)

No install, no account. **Play now** and **Play with friends** are the front door; the full roster, modes and setup live under **Customize match**. The King and Queen selection cards use the owner's supplied photographs.

Selected clips from prior builds: [Rope return](https://frwf2.ja1.io/highlights/rope-return.mp4) · [Contact](https://frwf2.ja1.io/highlights/contact.mp4) · [Table](https://frwf2.ja1.io/highlights/wreckage.mp4) · [Turnbuckle](https://frwf2.ja1.io/highlights/turnbuckle.mp4) · [Tag](https://frwf2.ja1.io/highlights/tornado-tag.mp4)

## The game

- **Match types.** Singles (one fall, best-of-three, sprint, two- or five-minute Iron Man), **Brawl** (standing ten-count instead of pins), **Tornado Tag** with tandem moves and pin saves, **Battle Royal** with over-the-rope eliminations, and the **Midnight Gauntlet**, which carries damage across four opponents.
- **The daily card.** A new booking at UTC midnight with hit, block and win targets; earn stars, a crown for all three, and streaks for consecutive clears. Progress is local to your browser.
- **Adrenaline.** A wrestler at ≤25% health and ≥75% fatigue, facing an opponent at ≥50% health, can earn a seeded ten-second fatigue-immunity boost — once per match, tunable or disableable in Controls.
- **Online.** [Online Tag](https://frwf2.ja1.io/?mode=online-tag) seats four players at once from one shared guest link; private singles and tag run on rematch votes. [Ranked singles](https://frwf2.ja1.io/?mode=ranked) is a beta ladder (1,000 starting Elo, K = 24) with a [public top ten](https://frwf2.ja1.io/api/ladder). Source on main also supports private rooms of two through six players — see the [roadmap](ROADMAP.md).
- **Wrestler studio.** Choose a rig, movement, build and gear; publish your designs for others to import, and import theirs. (At the desk: ABACABB unlocks the Young variants; Up Up Down Down Left Right Left Right B A unlocks Mike McMahan.)
- **Watch and replays.** Follow the shared show, pause, seek, change speed, copy a moment or take local control. After a match, review turning points on the **Timeline** or retry the exact setup with **Same seed**.
- **Training.** The Motion Lab and the Training Hall build the skills the ring demands; the [showground](https://frwf2.ja1.io/?mode=ground) tracks five house spots toward the Federation Cup.

## Quickstart

Use Node 26.15.1 (see `.nvmrc`) with npm 12.2.3 for CI parity. The minimum Node version is 22.19. The renderer needs WebGL 2.

```sh
# Repository root
npm ci
npm run dev
```

Open the Vite URL for local play. Use `npm run dev:edge` for the Worker, invitations, creator catalog and WebSockets — open the Wrangler URL in a separate session for each seat. The local environment omits production AI and scheduled triggers.

## Architecture in five lines

- A Vite-built browser client; the renderer is WebGL 2 (the GPU Arena).
- A Cloudflare Worker serves the game and owns the rooms; room state is Durable Objects only — no D1/KV/R2 bindings.
- The Worker owns the 60 Hz simulation clock; a seeded match gives the same result on the authority and in a replay.
- An installable PWA shell keeps the game available offline; production deploys run through `./cloudflare-deploy.sh` (see [operations](docs/operations.md)).
- Detail: [architecture](docs/ARCHITECTURE.md) · [Cloudflare architecture](docs/CLOUDFLARE-ARCHITECTURE.md) · [docs hub](docs/README.md).

## Testing

The suite is this project's backbone: the `tests/` tree carries unit and integration suites per system, Playwright browser tests and legacy-rules suites, all gated by the [Game acceptance workflow](.github/workflows/verify.yml) on every push and pull request.

```sh
npm test               # full suite
npm run test:rooms     # Worker/WebSocket room coverage
npm run test:browser   # Playwright browser checks
```

See [docs/TESTING.md](docs/TESTING.md) for the acceptance contract and what each gate does and does not claim.

## Where things stand

- [Roadmap](ROADMAP.md) — the public roadmap: Renaissance cycle, private multiplayer, the road to Unleashed 1.0.
- [Current state](docs/CURRENT-STATE.md) — the exact state and gap ledger: what shipped, what remains, which decisions are open.
- [Release history](docs/release-history.md) — every release from First Bell forward.
- [Combat research atlas](docs/research/combat-atlas/README.md) — 26,720 schematic scenario panels of worldwide combat research:

![Research atlas sample: one candidate across 40 arena and body-pair scenarios](docs/research/combat-atlas/preview.svg)

## Heritage

Ringfall II is a ground-up rebuild. The original FRWF source tree is preserved in the owner's private heritage repository and referenced here through the `heritage/` submodule as a preservation pointer; it is not part of this public release, so the submodule link will not resolve for public visitors. The `preservation/` directory in this repository holds the manifests (source tree, runtime assets, file modes) cataloguing that original material.

## Contributing

Contributions are welcome — start with [CONTRIBUTING.md](CONTRIBUTING.md). During the current feature freeze, contributions are limited to fixes for reproducible defects. Please read the [Code of Conduct](CODE_OF_CONDUCT.md), and report vulnerabilities through the [Security Policy](SECURITY.md), not public issues.

## License

Licensed under the [Apache License 2.0](LICENSE). Copyright 2026 Michael Warner Barbine — see [NOTICE](NOTICE).

---

*The engineering record behind this README — production status, evidence receipts and the full development ledger — is preserved in [docs/CURRENT-STATE.md](docs/CURRENT-STATE.md) and [docs/ROADMAP-LEDGER.md](docs/ROADMAP-LEDGER.md).*

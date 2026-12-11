# FRWF · Ringfall II

A playable 3D wrestling game built around the Front Royal Wrestling Federation archive. Pick Chad “The Claw” Kinsey, Dale Damage or another FRWF wrestler, enter one of five venues, and play a singles bout, four-wrestler battle royale or training drill. The showground connects the venue entrances. Two people can share a private match through the Cloudflare game server.

[Play Ringfall II on Cloudflare](https://plathorm-frwf-2.phear.workers.dev) · [Watch the Dome Powerbomb and cover](docs/media/dome-powerbomb.mp4) · [Watch ten seconds of a seeded CPU exhibition](docs/media/exhibition.mp4) · [Open the match desk capture](docs/media/match-desk.jpg)

![Chad and Dale in the new 3D arena](docs/media/exhibition.jpg)

## Play

Use Node.js 24 LTS and npm. A standard checkout includes the models, textures, posters, portraits and audio used by the game. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Open the local URL and choose **Quick match**. The match desk lets you change wrestlers, venue, difficulty and mode. **Training camp → Clinch to cover** practices the grip, throw and pin sequence. To run the complete game with invitation links and WebSockets, start `npm run dev:edge` and open the Wrangler URL in two browser sessions. The host chooses the card and copies the guest invite. Local mode works without a Cloudflare account.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Move and run | WASD or arrows, hold Shift | Left stick, L3 |
| Punch and kick | J and K | A and B |
| Start grapple, then select throw | L, then J, K or L | X, then A, B or X |
| Guard, reverse a fresh grip | Hold I, tap L during the reversal window | Hold RB, tap X |
| Context action, cover, timed kick-out, signature | E | Y |
| Dodge, jump, taunt | Q, Space, T | LB, RT, View |
| Pause local play | Esc or pause button | On-screen pause |

A move has anticipation, contact and recovery phases. You can step out of its path. Repeated attacks consume stamina. A successful offense builds hype, which enables a signature at 75. Press Action beside a grounded opponent to cover. A defender can kick out on the highlighted beat. At the ropes, moving outward with Action exits the ring. Moving inward with Action returns. Neutral Action at a corner climbs the turnbuckle. Punch or kick to dive. A throw onto the table breaks it.

The 23 stable roster entries include three Young variants and Mike McMahan. Enter ABACABB or the Konami sequence at the match desk to unlock them. The last completed local session is replayable from its input recording. Records, unlocks, sound settings and the last replay are stored on the device.

## Source and preservation

The new simulation, input loop, renderer, showground, replay and room implementation live in this repository. The roster, signatures, strike and kick chains, move timings, stats, original artwork and selected character-fitting functions come from FRWF. Imported data retains its source IDs.

The **heritage** submodule pins the complete private original at `7b11c651b4d881f51f0581bfc4b0b412e327d2b7`. It includes authoring files, variants, historical captures, licenses and the earlier playable implementation. Archive access requires permission to the source repository. The full inventory reconstructs its exact Git tree ID. The independently bundled runtime art has a second manifest verified against its original Git blob IDs. Artwork outside that runtime set is retained through the source pin.

```sh
npm run verify:art
npm run verify:archive
git submodule update --init --checkout heritage
npm run verify:archive -- --bytes
```

To regenerate authored match data from that checkout, run `node tools/import-catalog.mjs`. Original notices accompany the pinned material. The historical posters have their original provenance in `public/archive/manifest.json`. Sound attribution lives in `public/audio/provenance.json`. Keep per-asset rights with the sources.

## Architecture and acceptance

- `src/simulation.js` advances a deterministic 60 Hz model. Local matches, input replays and the authoritative room use the same rules.
- `src/actors.js` fits the original meshes and builds a runtime bone hierarchy. The renderer draws action poses, hit reactions, holds, throws and falls from simulation state. Two-bone leg and arm solvers plant support feet and aim the hands at the opposing rig during a tie-up. Four synchronized throw families carry both wrestlers through the load, lift and landing.
- `src/arena.js`, `src/scenery.js` and `src/showground.js` stage the venues, archival crowd and props. The roster loads on selection.
- `edge/worker.js` serves the game and assigns two authenticated-by-capability seats to a Durable Object. Each player sends controls. The room owns damage, outcomes and the clock.
- `wrangler.jsonc` configures an isolated Worker with static assets and a SQLite-backed Durable Object. Cloudflare Workers Builds checks out `main`, runs `npm run build`, and deploys the Worker and assets together. The original-game archive can be checked out explicitly for preservation work.

```sh
npm test
npm run test:rooms
npx playwright install chromium
npm run test:browser
npm run check:edge
```

This first build uses procedural pose families and geometric hit volumes. Production-quality motion capture, limb-level physical contact, final character likenesses, WAN latency compensation and hardware performance qualification are open. The initial release target is a complete bout with consistent contact, readable landings, a fair finish and a reliable rematch. The original game remains available for side-by-side evaluation through the pinned checkout.

### Build evidence

The first playable build passed 12 rules tests, four Chromium browser scenarios and a real two-client WebSocket test against local Cloudflare workerd. The scenarios cover an ordinary singles result and rematch, the clinch-to-cover drill and replay, mobile-width menus and unlock codes, a showground-to-venue transition and loading a four-wrestler card. The 132 bundled source files passed Git blob verification. The full 6,936-entry preservation inventory reproduces the pinned source tree.

The Dome Powerbomb clip shows 111 consecutive rendered frames at 30 fps from approach through cover. The original exhibition movie shows 200 consecutive frames of a seeded simulation sampled at 20 frames per second. It documents animation and camera behavior. It is an offline capture, so hardware frame-rate and network-latency measurements remain open.

# FRWF · Ringfall II

Book a one-on-one match, a standing ten-count Brawl, a four-wrestler battle royal or a two-on-two Tornado Tag match. Midnight Gauntlet sends your wrestler through four bookings with persistent damage and a choice of corners. Walk the showground to find five venue-specific opponents, fight a five-stop title circuit, or invite a second player to your card.

[Play Ringfall II on Cloudflare](https://frwf2.ja1.io) · [Watch the One-Two Boot, grip reversal and rope return](https://frwf2.ja1.io/highlights/rope-return.mp4) · [Watch Tornado Tag’s tandem powerbomb and pin save](https://frwf2.ja1.io/highlights/tornado-tag.mp4) · [Watch the live exchange and close-up hook replay](https://frwf2.ja1.io/highlights/contact.mp4) · [Watch the two turnbuckle outcomes](https://frwf2.ja1.io/highlights/turnbuckle.mp4) · [Release roadmap](ROADMAP.md) · [Watch the Dome Powerbomb and cover](docs/media/dome-powerbomb.mp4) · [Watch ten seconds of a seeded CPU exhibition](docs/media/exhibition.mp4) · [Open the match desk capture](docs/media/match-desk.jpg)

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
| Whip to the turnbuckle from a tie-up | R | LT |
| Guard, reverse a fresh grip | Hold I, tap L during the reversal window | Hold RB, tap X |
| Context action, cover, timed kick-out, signature | E | Y |
| Dodge, jump, taunt | Q, Space, T | LB, RT, View |
| Pause local play | Esc or pause button | On-screen pause |

A move has anticipation, contact and recovery phases. You can step out of its path. Repeated attacks consume stamina. A successful offense builds hype, which enables a signature at 75. Press Action beside a grounded opponent to cover. A defender can kick out on the highlighted beat. At the ropes, moving outward with Action exits the ring. Moving inward with Action returns. Neutral Action at a corner climbs the turnbuckle. Punch or kick to dive. A throw onto the table breaks it.

The 23 stable roster entries include three Young variants and Mike McMahan. Enter ABACABB or the Konami sequence at the match desk to unlock them. The last completed local session is replayable from its input recording. Records, unlocks, sound settings and the last replay are stored on the device.

## Inside the ring

- **Call a shot.** Hold a direction and tap Punch or Kick. Right and left punches select the corresponding hook. Hold Guard to access a second set. Neutral cycles through the selected wrestler’s original chain. Open **Move list** at the match desk for both strike and grapple controls.
- **Link clean hits.** Punch, punch, kick earns One-Two Boot when all three connect within the combo window. Fourteen restored FRWF recipes have different finishers. Ordinary kicks spend balance, leading from a check to a stagger or a fall.
- **Turn a grip around.** Tap Grab during the reversal window to escape. Hold Guard and tap Grab to reverse control. From a ring tie-up, hold Run and tap Grab to send the opponent to the ropes. The returning wrestler can time a strike. Long lifts also expose a brief counter window.
- **Tornado Tag.** Select both partners. The first pin or knockout wins for the team. When your teammate has an opponent tied up, get close and press Action for a tandem powerbomb. If a teammate is covered, get close and press Action to break the count. A time decision uses combined team health.
- **Midnight Gauntlet.** Four opponents, one saved run per wrestler. Between wins, tape up for health or play to the crowd for hype. After the opener that choice books a backstage Brawl or a Dome sprint. A defeat ends the run. A fourth win earns a crown.
- **Over the top.** In a ring-equipped battle royal, use Corner in a tie-up to send the opponent over the ropes. The defender can press Action on the apron cue for a rope save. Eliminations leave the other competitors in play.
- **Contact and wear.** A clean head hit, body shot, low strike and guarded hit each have a different physical response. The striking limb and shoulder transfer weight at contact, and larger wrestlers absorb more of the displacement. Sweat develops over the bout. Optional facial marks accumulate on the side struck.
- **Work a corner.** From a secured tie-up, press Corner (R or LT) and aim for a turnbuckle. Press Punch or Kick after pad contact for a splash. A defender who dodges on the cue slips clear and the attacker hits the pads. A clean splash opens a cover. Both roles have training drills. The crowd reacts to changing control and big moments, and repeated strikes draw a smaller response.
- **Book the rules.** Choose one fall, two out of three or a 60-second sprint. Brawl disables pins and the time limit. At zero health a standing ten-count begins. The defender can earn one comeback by pressing Action on three different highlighted beats.
- **Build a wrestler.** Open the studio, choose the source rig, movement style, balanced build and two gear colors. Publish to select the wrestler and get a permanent share link. The shared catalog runs on the Worker. Title runs, venue victories and full input recordings stay on the device.
- **Replay the impact.** Use Impact replay at pause or result to see a real recorded exchange from ringside. The controls menu includes blood and automatic replay settings. CPU opponents adapt to observed tactics during a bout.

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
- `src/actors.js` fits the original meshes and builds a runtime bone hierarchy. The renderer draws action poses, hit reactions, holds, throws and falls from simulation state. Two-bone leg and arm solvers plant support feet and aim the hands at the opposing rig during a tie-up. Eleven choreography variants build on four load and landing patterns. Timed limb contact, individualized guard and gait profiles, and an interpolated camera keep animation independent of the simulation.
- `src/arena.js`, `src/scenery.js` and `src/showground.js` stage the venues, archival crowd and props. The roster loads on selection.
- `edge/worker.js` serves the game and assigns two authenticated-by-capability seats to a Durable Object. Each player sends controls. The room owns damage, outcomes and the clock.
- `wrangler.jsonc` configures an isolated Worker with static assets and three SQLite-backed Durable Object classes for rooms, the public wrestler registry and cached corner advice. The Workers AI binding is production-only. Cloudflare Workers Builds checks out `main`, runs `npm run build`, and deploys the Worker and assets together. The original-game archive can be checked out explicitly for preservation work.

```sh
npm test
npm run test:rooms
npx playwright install chromium
npm run test:browser
npm run check:edge
```

**Corner coach** opens from Move list or the results screen. After a match, the corner chooses a focus from the outcome and your hits, blocks and falls. The local game serves the authored playbook. In production, Workers AI selects an approved coaching cue. The game supplies every move and button instruction from its playbook. The federation shares notes for seven days. Choose **Practice this drill** for a confirmed One-Two Boot, an Irish whip to the ropes, a standing-count comeback or one of the original drills.

Venue plates are generated from the supplied originals at 640 and 1280 pixels. AVIF-capable browsers select AVIF, with a WebP fallback at both sizes. Fingerprinted variants and application bundles are immutable, HTML revalidates, and room and creator responses are uncached. The alternate [workers.dev endpoint](https://plathorm-frwf-2.phear.workers.dev) serves the same live federation.

The remaining animation, network and playtesting gates are tracked in [ROADMAP.md](ROADMAP.md). The release uses procedural posing on preserved rigs and photograph-derived materials. Device frame-time percentiles, blind roster recognition, wider-area network testing and final likeness review remain open.

### Build evidence

The release suite covers standing strikes and partial balance loss, initiative reversals, rope returns, five venue bookings, sharing, two room protocols, input replay, Brawl, multi-fall scoring and the actual browser controls. The acceptance commands above run in CI. The release art manifest covers 132 original runtime files plus 14 selected assets in `public/kit`. The preservation inventory verifies 6,936 original entries.

The new rope-return film captures a continuous simulation controlled by two scripted seats. Its hooks, confirmed combo, reversed grip, rope contact and return strike come from ordinary input. The Dome Powerbomb clip shows 111 consecutive rendered frames at 30 fps from approach through cover. The original exhibition movie shows 200 consecutive frames of a seeded simulation sampled at 20 frames per second. It documents animation and camera behavior. It is an offline capture, so hardware frame-rate and network-latency measurements remain open.

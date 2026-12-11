# Front Royal Wrestling Federation · Ringfall II

Book a one-on-one match, a standing ten-count Brawl, a four-wrestler battle royal or a two-on-two Tornado Tag match. Midnight Gauntlet sends your wrestler through four bookings with persistent damage and a choice of corners. Walk the showground to find five venue-specific opponents, fight a five-stop title circuit, or invite a second player to your card. Earn five house spots to unlock the Federation Cup, a two-out-of-three-falls main event with a rotating champion.

[Play Ringfall II on Cloudflare](https://frwf2.ja1.io) · [Watch the One-Two Boot, grip reversal and rope return](https://frwf2.ja1.io/highlights/rope-return.mp4) · [Practice the table powerbomb](https://frwf2.ja1.io/?mode=training&drill=wreckage) · [Watch the backstage carry and impact replay](https://frwf2.ja1.io/highlights/wreckage.mp4) · [Watch Tornado Tag’s tandem powerbomb and pin save](https://frwf2.ja1.io/highlights/tornado-tag.mp4) · [Watch the live exchange and close-up hook replay](https://frwf2.ja1.io/highlights/contact.mp4) · [Watch the two turnbuckle outcomes](https://frwf2.ja1.io/highlights/turnbuckle.mp4) · [Release roadmap](ROADMAP.md) · [Watch the Dome Powerbomb and cover](docs/media/dome-powerbomb.mp4) · [Watch ten seconds of a seeded CPU exhibition](docs/media/exhibition.mp4) · [Open the match desk capture](docs/media/match-desk.jpg)

![Chad and Dale in the new 3D arena](docs/media/exhibition.jpg)

## Play

Use Node.js 24 LTS and npm. A standard checkout includes the models, textures, posters, portraits and audio used by the game. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Open the local URL and choose **Quick match**. The match desk lets you change wrestlers, venue, difficulty and mode. **Training camp → Clinch to cover** practices the grip, throw and pin sequence. To run the complete game with invitation links and WebSockets, start `npm run dev:edge` and open the Wrangler URL in two browser sessions. The host chooses the card and copies the guest invite. Leaving the match or navigating away closes that seat and awards the other wrestler a forfeit. Switching tabs keeps the match connected. Local mode works without a Cloudflare account.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Move and run | WASD or arrows, hold Shift | Left stick, L3 |
| Punch and kick | J and K | A and B |
| Start grapple, then select throw | L, then J, K or L | X, then A, B or X |
| Lift opponent, pick up or set down loose gear | F | R3 |
| Choose a showground route | L or tap a map marker | X |
| Whip to the turnbuckle from a tie-up | R | LT |
| Guard, reverse a fresh grip | Hold I, tap L during the reversal window | Hold RB, tap X |
| Context action, cover, timed kick-out, signature | E | Y |
| Dodge, jump, taunt | Q, Space, T | LB, RT, View |
| Pause local play | Esc or pause button | On-screen pause |

A move has anticipation, contact and recovery phases. You can step out of its path. Repeated attacks consume stamina. A successful offense builds hype, which enables a signature at 75. Press Action beside a grounded opponent to cover. A defender can kick out on the highlighted beat. At the ropes, moving outward with Action exits the ring. Moving inward with Action returns. Neutral Action at a corner climbs the turnbuckle. Punch, Kick or Jump selects a different dive. A throw onto the table breaks it.

The 23 stable roster entries include three Young variants and Mike McMahan. Enter ABACABB or the Konami sequence at the match desk to unlock them. The last completed local session is replayable from its input recording. Records, unlocks, sound settings and the last replay are stored on the device.

## The federation grounds

![Arriving at the Turkey Dome booking desk in the running game](public/highlights/showground.jpg)

[Enter the showground](https://frwf2.ja1.io/?mode=ground). Walk or run to a marked entrance. Tap the map or press Grab to track a booking. The arrow at your feet points toward that gate. Oaks and layered ridgelines surround the concourse. A host stands at each entrance, and the venue call gives the opponent, stipulation and objective. Press Action to sign in. The last gate and tour record belong to the selected wrestler on this device.

| Booking | Landmark | House spot |
| --- | --- | --- |
| Backyard Fight Pit | Canopy and timber fence | Link two strikes into the booked wrestler’s chain slam |
| Backstage Fight Club | Loading bay, steel roof and road case | Send the opponent through the table |
| FRWF Underground | Barricaded club entrance | Connect with loose gear |
| Turkey Dome | Gabled barn and stacked hay bales | Land a top-rope attack |
| FRWF Arena | Domed roof and marquee lamps | Land a turnbuckle rush |

A venue win and a house spot are independent. Even a losing wrestler can bring home the spot. Earn all five to open the Federation Cup at the separate marquee. Winning rotates the opponent for the next challenge and adds a cup to that wrestler’s record.

## Inside the ring

- **Call a shot.** Hold a direction and tap Punch or Kick. Right and left punches select the corresponding hook. Hold Guard to access a second set. Neutral cycles through the selected wrestler’s original chain. Open **Move list** at the match desk for both strike and grapple controls.
- **Link clean hits.** Punch, punch, kick earns One-Two Boot when all three connect within the combo window. Fourteen restored FRWF recipes have different finishers. Ordinary kicks spend balance, leading from a check to a stagger or a fall.
- **Turn a grip around.** Tap Grab during the reversal window to escape. Hold Guard and tap Grab to reverse control. From a ring tie-up, hold Run and tap Grab to send the opponent to the ropes. The returning wrestler can time a strike. Long lifts also expose a brief counter window.
- **Ringside Wreckage.** In a tie-up or beside a downed opponent, press Lift / Gear (F or R3) and steer. Punch releases a powerbomb, Kick selects a slam, and Action uses a roster power move. From inside the ropes, an outward release near the edge can reach a ringside prop. The defender can press Grab on the escape cue.
- **Loose gear.** Pick up the folding chair or galvanized bin with Lift / Gear. Punch swings it, Kick throws it, and Lift / Gear sets it down. Intact tables, pallets, barricades, speaker stacks, work lights and ring steps react to body landings. A clean fall elsewhere leaves a surface mark. Breaking a work light dims its side of the arena.
- **Take flight.** At a corner, neutral Action climbs. From the perch choose Punch for the elbow, Kick for the missile kick, or Jump for the crossbody. A missed dive leaves the attacker open. Two confirmed strikes followed by a close grapple and Punch or Kick enter that wrestler’s chain finisher.
- **Tour the five venues.** Each showground entrance lists a house challenge. Earn it during the booked bout and return to the map for a gold marker. A house spot and a venue win are recorded independently for each wrestler.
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

The ten new static GLBs can be rebuilt from the supplied Archive 2 ZIP. With Python, NumPy 2.3.5 and Pillow 13.0.0 installed, run `python tools/pack-venue-kit.py "/path/to/Archive 2.zip" --check` to reproduce every shipping digest without writing files. Omit `--check` to regenerate them. The source models retain their own materials. In-game movement, damage and debris use authoritative match state.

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

Production uses GitHub-connected Workers Builds for this repository. To verify a rollout, match the commit shown in Cloudflare Deployments with the green GitHub acceptance run, then open the [live release record](https://frwf2.ja1.io/api/release). It returns the package and rules versions, Worker version ID and creation time without caching. Exercise the practice booking and a two-seat invitation at the custom hostname. For a regression, restore the last verified Worker version and its assets through deployment history, then check the release record and a fresh room. The current release retains previous replay rules and adds no destructive Durable Object migration.

The remaining animation, network and playtesting gates are tracked in [ROADMAP.md](ROADMAP.md). The release uses procedural posing on preserved rigs and photograph-derived materials. Device frame-time percentiles, blind roster recognition, wider-area network testing and final likeness review remain open.

### Build evidence

The release suite covers standing strikes and partial balance loss, initiative reversals, rope returns, five venue bookings, sharing, two room protocols, input replay, Brawl, multi-fall scoring and the actual browser controls. The acceptance commands above run in CI. The release art manifest covers 132 original runtime files plus 24 selected assets in `public/kit`. The preservation inventory verifies 6,936 original entries.

The new rope-return film captures a continuous simulation controlled by two scripted seats. Its hooks, confirmed combo, reversed grip, rope contact and return strike come from ordinary input. The Dome Powerbomb clip shows 111 consecutive rendered frames at 30 fps from approach through cover. The original exhibition movie shows 200 consecutive frames of a seeded simulation sampled at 20 frames per second. It documents animation and camera behavior. It is an offline capture, so hardware frame-rate and network-latency measurements remain open.

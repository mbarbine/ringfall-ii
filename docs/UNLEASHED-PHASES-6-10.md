# Unleashed: phases 6–10 playable increment

This increment builds on [the Impact slice](UNLEASHED-IMPLEMENTATION.md) and does not edit [the charter](ringfall-unleashed-plan.md). Base: merged phases 0–5, main `d32d84c`; rules 39. The mobile pointer-capture repair is tracked separately. This is an incremental candidate, not a claim that any whole phase is complete or that it is production-qualified.

| Phase | What is reviewable now | Still gated |
| :--- | :--- | :--- |
| 0–5 | Preserve first exchange, contact/animation, cinema lens, recorded highlights, release evidence and archived replay contracts. | Native GPU/power/memory and iPhone/controller qualification; broader authored clips and character/material work. |
| 6 · Fight Lab | **Cadence** is a local-only current-rules two-seat probe, seeded and driven by observable landed actions and lulls. The qualifier tests development, fresh-seed and side-swapped fixtures with explicit variety, opening-time, stall and seat-skew limits. It cannot publish or select a live policy. The current candidate failed the side-swapped repeat threshold; see [the measured results](evidence/phase6-cadence.md). | No live activation, no replayable new policy or match-option value, no longitudinal personality or rivalry state. Passes at this scale do not establish competitive fairness. |
| 7 · Condition | HUD names low reserve and severe recorded region wear. A seeded, tick-indexed ready-pose breath is visible only when the fighter is stationary, unguarded, recovering and not holding gear. Reduced motion suppresses the pose accent. | New region damage, balance or recovery rules, stamina tuning, arm injury and physical playtesting. |
| 8 · Props | Existing broken props age from their recorded break tick into stable, floor-safe material fragments. The same break and age give the same fragment pose, including when replaying backward. Reduced motion shows settled debris immediately. | New prop types, new collision or damage, world persistence and interaction AI. Debris does not affect authority. |
| 9 · Venue sound | Five acoustics profiles shape confirmed landings, tails and crowd accents. Missed dives retain a quieter solo landing and do not earn a completion cheer. Muting cancels sounds scheduled on the old bus. | No new recordings, synthetic voiceover, native phone listening signoff, or venue construction. |
| 10 · Showground | Existing 3D venues and Training Hall now have a walkable route and actual walking distance. Selecting a destination updates the map and floor arrow; the path goes around real collision footprints, and only the real gate starts a booking. No new progression keys. | Additional district, relationship simulation, storefronts, free-roam combat and wider world still gated by core playability and native device evidence. |

## Try it

- Open **Showground** from the desk. Select a gate on the booking map or cycle with **Grab**. The dashed line and floor arrow lead around obstructions. At the marquee, use **Action**; the usual walk-in booking and return trip still apply.
- In a current-rules bout, spend stamina and give the wrestler space to recover. Load and the last observed injury come from the existing sampled fighter state. No detection based on missing or stale network data invents an injury.
- Compare a confirmed canvas landing in FRWF Arena to a fight-pit landing outdoors. Turn sound off during the landing: pending synth and reaction tails must stop.

## Reproduce

```sh
node tools/fight-lab-cadence.mjs --gate --verify-determinism
node --test tests/ground-route.test.js tests/condition-rubble.test.js tests/sound.test.js
npm run test:legacy
npm run build
FRWF_STATIC_PREVIEW=1 npm run test:browser -- showground-route.spec.js first-exchange.spec.js highlight-playback.spec.js venue-audio.spec.js
```

The studio and replay renderer consume these presentation changes; none adds fields to standard match or replay packets. Promoting a different decision policy requires a new explicit release gate, preserved replays and normal-speed human sessions. Cloudflare preview, active Worker, and native device results are separate checks.

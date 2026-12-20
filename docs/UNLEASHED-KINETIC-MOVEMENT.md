# Local kinetic movement profile (0.5.1)

Enable **Controls → Movement tuning · local matches → Variable jump and skid physics** before starting a new local match or practice. It is opt-in, saved with settings and copied into the match options as version 1. Untuned cards, historical authority, online matches and archived tapes keep their original behavior.

| Control | Default | Bounds |
| --- | --- | --- |
| Walk base speed | 3.08 m/s | 1.8–3.6 |
| Run base speed | 5.25 m/s | 4–6 |
| Stopping distance at 5 m/s | 0.45 m | 0.15–0.9 |
| Standing jump apex | 0.62 m | 0.35–0.9 |
| Speed-dependent apex boost | 0.40 m | 0–0.55 |

Speeds still respect wrestler speed stats, guard, injury and fatigue modifiers already present. The stopping distance is a calibrated free-floor target at 5 m/s, not a promised distance through ropes, other wrestlers or equipment. Release braking uses bounded constant deceleration; guard, directional reversal and rebound keep their existing routes. A speed-scaled skid lowers the centre of mass, braces the arms, blends the existing gait into a low planted boot stance, and fades on resumption. Standard jumps record actual takeoff speed before state clears velocity, use a ballistic-shaped visual apex, and stage arm swing, knee tuck and landing posture. Existing 34-tick jump duration, hit and aerial strike windows remain unchanged. Jump elevation is a presentation envelope, not a new vertical collision simulation; converting into an authored aerial attack still follows that attack's existing trajectory.

Telemetry records velocity, profile, jump and braking records, and the actual evaluated skid/jump envelopes. New match-step and Playwright fixtures are wired into normal suites; screenshot checkpoints and JSON evidence are local.

Executed: four standalone pure-module tests on Node 22.16.0 (160 braking trajectories, 10,201 jump samples). Full checkout unavailable (GitHub DNS); complete match-step, rendered rigs, browser and physical device qualification remain open. Do not treat the profile as production-qualified.

# Impact • responsive controls

Candidate `8adbbce5c72b7119c8fdde807c93e7640e14394d` includes the earlier input history work on top of `fa1908f` (#46). The browser can now service a pending command using fractional time already earned. For example, with 12 ms accumulated at normal speed, a poll 8 ms later can spend one 60 Hz tick. The simulation still decides when a tick is due. The 40 ms idle fallback and the limit on hidden play during a paint stall stay in place.

## Local checks

- **Input and timing** — 64 tests passed across gamepad input, keyboard movement, rapid strikes, pointer handling, command input, input readout, capture receipts, room input and strike timing. The unplug test verifies zero calls to the combined controls reader during 125 idle polls and a working keyboard sample immediately afterward.
- **Built client** — Chromium with software graphics passed the first exchange with frame stats and the stalled-render gamepad test. A 60 ms controller pulse produced one throw. The defender retained full HP during the rendering stall. Controller input was simulated.
- **Hand speed** — `npm run test:timing` passed. Under rules 39, the 95th percentiles were eight ticks for Punch, ten for Kick and fifteen between starts. All 46 guarded trials registered a block. Of 1,288 scripted sequences, 1,284 completed. These are simulation results. Measuring end-to-end latency on physical hardware remains open.
- **Dependency boundary** — an esbuild bundle of `src/simulation.js` with metadata enabled listed 556 inputs. None of the three changed client modules appeared in the graph.

## Replay investigation

The three old pin tests failed under Node 22.13.0, 24.0.0, 25 and 26 on this Linux host. The tests cover different cases from the standard archive sweep. No fixture was regenerated.

The extended `npm run test:legacy` passed both sample paths for rules 1–37. It also compares initial state, every tick and final JSON against the rules 38 archive for ten cases.

| Rules | Cases |
| --- | --- |
| 15–20 | Six Chad–Dale command tapes, seed 17 |
| 25 | Dome seed 3831 and Yard seed 9002 |
| 28 | Yard seed 98312 on Hard, standard and brawl |

For an independent comparison, the same ten cases were run against the original Crossfire source at `73e84b89f0c7f03d65f7debcbf0ff6078baa5ba5` (December 13). All ten agreed on every tick and in final JSON. To reproduce, extract that revision's src directory and package.json into a separate checkout. In a scratch copy of the checker use that checkout's simulation module for the archived imports and run only the historical cases, since Crossfire predates rules 30–37.

These results do not support attributing the mismatches to a later Contact Repair change in these scenarios. They also cannot establish which environment or exact source generated the original pins. The original snapshot assertions remain release gates.

## Full suite

The full Node run (`node --test --test-concurrency=4 tests/*.test.js`) passed 837 of 840 tests. The three failures were the snapshot assertions in intent26, second-wind and pursuit. The separately executed `npm run test:card` passed 36 rounds in each of seven formats. Release qualification remains open.

## December 21 replay and contact follow-up

On macOS arm64 with Node 24.15.0, the ten scenarios above matched Crossfire
`73e84b89` at setup, on every tick and in final serialized state. The six
seed 17 cases, Yard 9002 and standard Crossfire reproduced the exact hashes
from `7b70022`. Those eight references replace the conflicting values in
`4dc9991`. The two other cases were unchanged. The tests still require one
exact full-state digest per case. Neither archived source nor replay data
changed. Run `node tools/audit-historical-authority.mjs --full` for all 58
pins and `npm run test:legacy` for the separate archive comparisons.

Rules 39 presentation now fades support on the turn-out flight clock, keeps
the rack clearance correction forward through the crown crossing, and rotates
unreachable waist grips around the receiver. It also reduces boot lift during
the staggered plant, brings the scored spear shoulder closer to the ribs and
ends secondary stun motion by tick 18. Controls and scoring are unchanged.
The aerial regression checks the launch aim throughout flight and the actual
touchdown in the miss record. The startup check includes reservation cleanup.

The fitted-rig tests measured peak hip steps of 263 mm across 32 breakfall
cases and 232 mm across 24 faster casts, rounded to the nearest millimetre.
These are sampled pose measurements. They do not establish visual quality
from every camera angle.

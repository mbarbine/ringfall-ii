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

## December 21, 2026 Linux x64 snapshot follow-up

Source revision `ca999e8169da98f2ea5b04fcfcfdc71e494ef4b7` was checked on Linux
x64 with Node 24.24.0 / V8 13.6.233.17-node.66. The [preserved rules 15,
seed 17 capture](authority-snapshots/dump-15-17.json) and the local result
differed only at `players[0].z`: `0.00920808642556672` versus
`0.009208086425566723`, a difference of two binary64 ULPs
(`3.469446951953614e-18`). All other fields and events matched.

The [test resolver](../../tests/helpers/historical-snapshot-expectation.js)
now selects one exact expected digest for eight listed cases on Linux x64:
rules 15–20 at seed 17, rules 25 Yard seed 9002, and rules 28 standard
Crossfire seed 98312. Its [reference profile](../../tests/fixtures/historical-snapshot-linux-x64.json)
retains each primary pin and records the earlier Linux reference from
[revision 676a0bb](https://github.com/mbarbine/plathorm-FRWF-2/commit/676a0bb524a8aa3a3ff00048f69985fd23767f14).
Existing Mac primary pins, baseline-file bytes, runtime code, archive sources
and recorded tapes remain unchanged. No state rounding or primary re-pinning
was performed. Missing or malformed profile metadata and unexpected primary
pin changes fail explicitly. Unlisted cases and other hosts retain their
existing strict primary expectation; they receive no qualification claim.

The eight Linux references were verified against the immutable original
Crossfire source at
[`73e84b89`](https://github.com/mbarbine/plathorm-FRWF-2/commit/73e84b89f0c7f03d65f7debcbf0ff6078baa5ba5),
with exact equality across **11,872 setup/tick comparisons** and final
serialized states. That independent proof covers these eight cases only;
the older Crossfire implementation is not the oracle for every later fixture.
Separately, `node tools/audit-historical-authority.mjs --full` passed all
**58 selected-pin cases** against the current authority and reports the
bundled archive comparisons. These are distinct evidence sets.

The initial six-file focused run passed 34/34 tests. After strict string-type
validation was added, the resolver's eight tests passed, including rejection
of array and nonstring metadata and incorrect outcomes. These results were
obtained on Node 24.24.0.

The complete `npm test` run on that cleanup base subsequently passed all
**5,307 unit tests with zero failures or skips**, followed by all **252 CPU
bookings** in `test:card` (36 bookings in each of seven formats). Runtime
source for that run remained pinned to `ca999e8` throughout execution.

An isolated integration copy based on main
`0136163f5e4a5e3009ef76c3a3537fb7f88346a3`, including the subsequently merged
clinch and contextual-control changes, then passed **82/82 tests with zero
skips** across eleven files on Node 26.15.1 / V8 14.6.202.34-node.59. This
covered the exact resolver, all three historical snapshot families, archive
boundaries, clinch review, ground defenses, control guidance and grip behavior.
The same copy passed the build and modern-boundary check; archive verification
confirmed 6,936 original file entries. The earlier Mac record above was not
rerun here. These are scoped integration results, not full Node 26 or browser
release qualification.

Main then advanced to `2aab7142f7ba4adfe42da12cbef64ebcf9fe2178` with additional
clinch evidence, pose, camera and touch-layout changes. Those commits were
preserved. A seven-file Node 26 recheck passed **72/72 tests with zero skips**
covering clinch review, grip guidance and movement, arena loading and clock,
landing calls and touch flicks; the updated build also passed. The cleanup's
eleven implementation files matched the tested integration copy byte for byte.
At that stage, local original-art verification was incomplete: the sparse
workspace lacked ten authoring assets and three public venue assets. The
cleanup preserved their repository entries without supplying replacements.

## December 21, 2026 original-asset and CI follow-up

All 13 missing files were subsequently retrieved through the authenticated
GitHub file connector using base64 encoding, pinned to main revision
`9e4d5a88e92ac0924efaa1ed96363c43ccc86890`. Their combined **2,219,599 bytes**
matched each committed Git blob ID and byte length before writing. The ten
staged cinema assets also matched `assets/ASSET-MANIFEST.json`. No asset was
regenerated, substituted or changed in Git.

On Linux x64 with Node **24.24.0** and npm **11.21.3**, `npm run verify:art`
exited **0**, verifying **136 original runtime files, 24 selected venue assets
and 15 responsive venue images**. No tracked
`assets/` or `public/` files remain missing from the pinned inventory, and
their working-tree diff is clean. The earlier 6,936-entry archive check is
still an inventory/tree check; it does not claim private heritage-submodule
byte verification.

After the owner-authorized restoration of Actions,
[Game acceptance #81](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50911289537)
was dispatched on that exact revision. All five jobs were blocked before any
step ran by GitHub's account-payment or spending-limit condition. Hosted
acceptance therefore remains **not run**; this is not a game-test failure.
See the [operations record](../operations.md#observed-github-actions-availability--december-21-2026)
for the saved action allowlist, current execution blocker and test-job
timeout adjustment.

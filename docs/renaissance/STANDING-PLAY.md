# Standing play in Chromium

This local study follows a browser press through rules 39, a submitted WebGL attack, the receiver's fitted reaction, recovery and a fresh Punch. The [standing search](ROUTES.md) supplies the 253 quick and heavy IDs. There are two separate sources of evidence.

| Source | Input and match | What the observation covers |
| --- | --- | --- |
| Live desk | Keyboard and emulated touch, seat 0 | The ordinary app, its own clock, HUD, visible controls and AI or training partner |
| [Local input page](../../tools/renaissance/standing-play-page.html) | Keyboard in either seat, with an independently controlled opponent | Two branches from the same opening, exact input and state replay, native fitted rigs and the stock WebGL Arena |

The desk runs Training with the alternate drill, Holly Claw and Dale. Quick Match uses Chad and Dale with the [existing launcher fixture](../../tests/browser/quick-opening-booking.mjs) pinning the single booking seed to 424. Training keeps its native seed. Both start through the visible desk. The observer waits for two ready wrestlers within reach, sends one Kick, waits for recovery and sends one Punch. An opposing AI can change the result before delivery. The observer retains that result and never repeats a failed press. These observations are independent of the paired study.

## Reproduce

Use a clean candidate checkout with its locked dependencies and Chromium. Set `FRWF_CHROMIUM` to an installed executable if necessary. The [runner](../../tools/renaissance/standing-play-run.mjs) serves the checkout with Vite on `127.0.0.1:4206`. It launches one browser, gives each attempt a fresh isolated context, blocks service workers and restricts page requests to that origin. It uses performance graphics. On Apple Silicon the default requests Metal. `FRWF_SWIFTSHADER=1` requests software rendering. Set aside this port for one writer. Choose a new private output directory outside every checkout.

```sh
node tools/renaissance/standing-play-job.mjs --out /private/tmp/frwf-standing-browser --scope smoke --plan-only
node tools/renaissance/standing-play-job.mjs --resume /private/tmp/frwf-standing-browser --pick training-touch
node tools/renaissance/standing-play-job.mjs --resume /private/tmp/frwf-standing-browser --pick headbutt
node tools/renaissance/standing-play-job.mjs --resume /private/tmp/frwf-standing-browser
node tools/renaissance/standing-play-job.mjs --resume /private/tmp/frwf-standing-browser --verify
```

The default `smoke` scope tries neutral Punch, Kick and Headbutt in both seats. `direct` includes the standing directions, Guard modifiers and direct keyboard shortcuts. `all` adds the ordinary recipe strings, local Open Rules strings, returns, rotation, rush and discipline cards. Only `all` accepts additional neutral search seeds, from 0 to 256. It includes mirrored trials for single-seat cards. Each role has to earn its own result. There is no experimental Lead Cross registration, forced opening state, scripted move selection or stamina injection.

```sh
node tools/renaissance/standing-play-job.mjs --out /private/tmp/frwf-standing-wide --scope all --seeds 256 --plan-only
node tools/renaissance/standing-play-job.mjs --resume /private/tmp/frwf-standing-wide --shard 1/4
```

Run the remaining shards serially or omit `--shard` to finish all outstanding attempts. `--pick` accepts a planned key or a move ID. A move ID runs every planned seat for it. After all shards, `--summary` reads the completed branches and writes a summary without launching a browser. `--verify` is read-only. It regenerates discovery, commands and the Node replay, validates the retained browser observations and requires a matching existing summary for a whole job. Use another new job for an independent browser recapture.

## What earns a row

The [planner](../../tools/renaissance/standing-play-plan.mjs) maps stick directions to the actual full-travel WASD keys. It discovers eligible starts again with digital travel. A fractional stick script can select a different move or fail. The planner retains the earliest damaging hit with an owned start and recovery, preferring ordinary Singles to Open Rules. Planned inputs alone earn no credit. The scripts cover a bounded set of routes. A missing ID can still have other legal controls.

The local page accepts the opening, selected seat, observation tick and step counts. Playwright uses trusted button clicks to choose the keyboard owner and trusted key events for walking, modifiers, attacks and Guard. Two stock `Input` instances sample the actual controls. Each attack passes through `localCombatCommand` before the ordinary stepper or the registered local Exhibition stepper. The second branch holds the defender's Guard from the tick after startup. The opening, sampled controls, delivered packets and full browser states must agree through startup. The host advances one fixed 1/60-second step per requested animation frame, up to 1,024 steps. The desk keeps its normal automatic scheduler.

The [evidence checks](../../tools/renaissance/standing-play-evidence.mjs) link trusted delivery to press ID, start instance, move, target, event serial, damage, reaction, return to ready and the next accepted input. A submitted strike needs at least two observed frames and more than 20 mm of pelvis-relative motion. Pairwise landmark distances must change by more than 1 mm for both attack and response. The contact must have an exact posed tick and a joint gap up to 450 mm. The local page also measures the nearest vertices of the named weighted skin patches, including digits, and flags separations over 100 mm. It checks projected contact points and the head, chest and pelvis for each fighter against the camera bounds. Whole-body translation alone cannot satisfy the articulation check.

The browser compares the complete serialized state against a second match fed the recorded packets on every tick. Node independently replays its own digital forecast. Both require exact equality within the same engine. Across engines the checker compares raw and delivered commands and the [decision clock](../../tools/renaissance/standing-play-clock.mjs) exactly, including HP, action instances, input receipts and event results. The separate `crossEngine` field records both full-state digests and the first byte-level mismatch. Such rows retain a full-state hold even when the keyboard observation succeeds. A focused run found an angle differing by one floating-point step. No simulation value is rounded or changed.

## Inspect the local evidence

The [job](../../tools/renaissance/standing-play-job.mjs) binds the schedule to the revision and Node version. It also verifies the browser version, WebGL renderer and pixel ratio. Each branch is an immutable, owner-only checkpoint capped at 1 MiB, with a SHA-256 digest. Desk cases use suffix `-0.json`. For the local page, suffixes `-0.json` and `-1.json` identify the hit and Guard attempts. Each checkpoint's `payload.shots` holds aspect-correct JPEG canvas copies and individual hashes. Entry, contact and reaction images come from the same submitted frames as the rig observations. The local page adds ready and follow-up frames. Retain failures privately and start a fresh directory for changed sources or damaged evidence.

`summary.json` keeps the desk observations, ordinary and Exhibition pairs, missing IDs for each seat, shared IDs and cross-engine holds separate. Browser event trust describes Chromium dispatch. Canvas captures precede physical display composition. Projected landmarks and vertex distances do not prove occlusion-free contact, penetration depth, camera quality, hardware touch, audio or latency. The separate page supplies no proof that its host controls exist on the desk. No receipt changes F qualification, user review or release status.

```sh
node --test --test-concurrency=1 tests/renaissance-standing-play.test.js
FRWF_STANDING_PLAY_BROWSER=1 node --test --test-concurrency=1 tests/renaissance-standing-play.test.js
```

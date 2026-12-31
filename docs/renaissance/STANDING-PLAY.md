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

`summary.json` keeps the desk observations, ordinary and Exhibition pairs, missing IDs for each seat, shared IDs and cross-engine holds separate. Browser event trust describes Chromium dispatch. Canvas captures precede physical display composition. Projected landmarks and vertex distances do not prove occlusion-free contact, penetration depth, camera quality, hardware touch, audio or latency. The separate page supplies no proof that its host controls exist on the desk. The job itself does not update F qualification, user review or release status.

```sh
node --test --test-concurrency=1 tests/renaissance-standing-play.test.js
FRWF_STANDING_PLAY_BROWSER=1 node --test --test-concurrency=1 tests/renaissance-standing-play.test.js
```

## Trace disagreements between engines

A frame can pass the per-engine replay checks while differing from the other engine. For example, an almost horizontal strike used the same direction inputs `0.7300000000000001` and `−2.265596578422604e−17` on Node 26 and Chrome 159. Their angles were `1.5707963267948968` and `1.5707963267948966`. An early angular difference can change the side used to price prior wear on a later strike. The damage comparison therefore remains exact.

Run the independent [numerical comparison](../../tools/renaissance/replay-comparison.mjs) on the same clean revision. Use a new owner-only destination for each run. A scope of `smoke` exercises the short controls. `direct` adds modifiers. `all` uses all discoverable keyboard cases and 256 seeds, including long approaches, links and local Exhibition cases.

```sh
node --test tests/renaissance-replay-comparison.test.js
node tools/renaissance/replay-comparison.mjs --scope smoke --out "$PRIVATE/short-replays"
node tools/renaissance/replay-comparison.mjs --scope all --out "$PRIVATE/paired-replays"
```

The test creates a single private ESM build with a selectable heading computation. It replaces direct `Math.atan2(` calls in current source modules during that build only. The private result lists the exact source digests it transformed. The comparison excludes frozen authorities, historical rules and saved recordings. The script imports the same generated bytes on Node and Chromium, serves only an empty page and that module in the browser, and removes the temporary file on exit.

Each legal unguarded and guarded script produces a standard command recording. The ordinary bundled Node path must reproduce every state and decision in the original Node source. `native` delegates to the engine. `axis` retains the low part of π/2 near the horizontal axis. `angle` applies a quadrant and octant reduction over the finite plane and evaluates an odd series. The tests cover signed zero, infinities, rotation seams, source boundaries, recording integrity and a four-quadrant accuracy grid. No candidate rounds the serialized state or bypasses damage, action receipts, clocks or random draws.

`firstCrossEngine` and `decisionCrossEngine` count branches with a different full state or decision clock. `nodeChanged` and `browserChanged` compare each engine with its own original path. `nodeDecision` and `browserDecision` use ordinary Node as the decision reference. `browserDecisionChanged` compares with the original browser. Each branch records the first differing tick and full sequence digests. Timing covers stepping and serialization, excluding hashing, IPC and rendering. A valid negative result exits successfully. No comparison grants permission to reinterpret existing tapes, change an online match or revise the original browser observation.

## Compare with a fixed Node recording

The [arm-reference-v1 calculation](../../tools/renaissance/reference-angle.mjs) targets the observed 64-bit Apple Silicon Node 24.24.0 results. It uses fixed quadrant reduction, compensated products and the [documented coefficients](RESEARCH-REGISTER.md#delivery-drawing-and-tools). It does not call either engine's arctangent for finite, nonzero coordinate pairs. It keeps the standard signed-axis conventions. Compatibility is an empirical question on each execution platform.

```sh
node tools/renaissance/replay-comparison.mjs --scope extended --reference --out "$PRIVATE/reference-replay"
```

The reference comparison runs the ordinary forecast first. Each unmodified packet sequence goes through both engines twice, once with their own headings and once with the pinned calculation. Without `--reference` the original three-method study is unchanged. With it, `matchesSource` requires the fixed profile to agree across both engines **and** retain every state and decision from the original Node forecast. An ordinary Node bundle that fails to reproduce the source stops the run. A reference difference leaves the report intact and returns 1. A hold can therefore distinguish an unchanged reference recording from a new result shared by two engines. Compare the ordinary browser differences too. Even a perfect reference result would change some prior browser outputs.

The build uses current simulation sources and the actual rule 39 step. It does not modify globals, room code, deployed authority, recordings or archives. It cannot show that a player's input reached the browser or was displayed. Any live proposal requires a versioned compatibility decision, recording and room migration tests, qualified device measurements and owner review.

The keyboard study can also exercise the same fixed calculation on freshly opened local matches. Use `node tools/renaissance/standing-play-job.mjs --out "$PRIVATE/reference-keys" --scope extended --seeds 256 --arithmetic arm-reference-v1 --plan-only` and then the [ordinary resume workflow](#reproduce) on that directory. Reference rows require full state and decision sequence agreement with ordinary Node in addition to unchanged input and packets. A change stays on hold even when the new browser and Node runs agree. This entry excludes the desk and optional recipe book. The [paired study](CONTEXT-ROUTES.md#compare-both-roles-against-the-ordinary-forecast) covers other action contexts.

## Isolated keyboard authority

The experimental `direction-v1` profile runs only in the local paired page. Its [entry point](../../tools/renaissance/direction-match.mjs) accepts fresh, current-rule, two-person Singles or local Exhibition openings. It cannot step a restored state. Its isolated build binds the geometric direction directly. Both Node and the page open two independent matches, step them with the actual packet stream and check every tick. The page verifies the exact module digest before import. Credentials, rooms, imported tapes and the game desk are outside this path. No production entry or default replay is changed.

```sh
node tools/renaissance/standing-play-job.mjs --out "$PRIVATE/directions" --arithmetic direction-v1 --scope smoke
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/directions" --verify
FRWF_STANDING_PLAY_BROWSER=1 node --test --test-concurrency=1 tests/renaissance-direction-match.test.js
```

Discovery stays on the native engine so the trial cannot choose easier candidates. Each forecast re-runs the native card with the fixed calculation. The isolated result requires identical input strokes and packets relative to native, and exact cross-engine state and decision histories within the profile. `reference` records native state and decision changes independently for each branch. Even a single decision change blocks treating this as a compatible replacement for current recordings. The private job pin includes the complete bundle and source digests. Never combine revisions or sum native and experimental results as one sample. After reading the last frame the harness explicitly releases its own WebGL context. Failed attempts contribute no substitute images.

## Extended input coverage

`extended` retains the original `all` trials in order. It adds real keyboard releases and Run chords, closer approaches, four neutral bookings from an independent 1,024-seed search and partial steering. The latter uses the game's [thumbstick input](../../src/thumbstick.js) in the local page. A Playwright mouse depresses the 128-pixel pad 24 pixels off center, then the keyboard sends Run and Kick. The page records pointer position, trusted down and up edges and the resulting continuous axis in the sampled command. It releases the pad before changing players. Separate pointer counts distinguish this from a keyboard-only control or a phone gesture. Both roles use the same size canvas.

```sh
node tools/renaissance/standing-play-job.mjs --out "$PRIVATE/mixed" --scope extended --seeds 256 --plan-only
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/mixed" --additional
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/mixed" --verify --additional
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/mixed"
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/mixed" --verify
```

The additional selector produces only individual checkpoints. It cannot produce a complete summary. Existing cards take priority. A newly discovered pointer card can never replace a digital discovery. The new search cannot supply the experimental [Lead Cross](ROUTES.md#offline-lead-cross-experiment). As with the original schedule, use a fresh directory and an explicit `--arithmetic direction-v1` for the fixed-angle experiment. Keep every changed decision and held observation for review.

## A separate Lead Cross study

The [offline book](ROUTES.md#offline-lead-cross-experiment) now has a keyboard and WebGL measurement on the local page. Always specify the version and start on a clean checkout. This job has its own type, two seats, no desk cases and no ordinary reach count. It cannot use the alternate arithmetic profile. The action stays unavailable through the normal book.

```sh
node tools/renaissance/standing-play-job.mjs --out "$PRIVATE/lead" --scope book --book lead-cross-v1
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/lead" --book lead-cross-v1 --verify
```

For each seat the keyboard must complete Punch, Punch, Kick, Punch before requesting Punch again. The fifth action has to start before the defense changes. Its clean hit alone should complete the extended recipe. A sixth Punch checks recovery. Each runtime also feeds exact copies of its sampled packets to default Exhibition and normal Singles in separate new matches. Both controls must remain free of the Lead Cross start and completion. The expected button receipts, combo records and control histories are checked independently alongside all standing contact, frame, decision and replay checks. The book never travels in a match option or input recording. A comparison that reports a hold is still valid evidence.

## Compare centered strikes across runtimes

Run the [private comparison](../../tools/renaissance/strike-side-study.mjs) on a clean, fully committed checkout with local Chromium. It never adds an option to the game. Use a new output directory per run.

```sh
node tools/renaissance/strike-side-study.mjs --scope extended --pick collar_high_cross-0 --out "$PRIVATE/cross"
node tools/renaissance/strike-side-study.mjs --scope extended --out "$PRIVATE/centered"
```

Node discovers the ordinary and alternate direction schedules separately. Whenever the delivered packets differ, the study preserves both and replays each unmodified in Node and Chromium. The report counts input and packet differences per branch and comparisons per recording. It separates full state history, decision history and the narrower control trace of player actions, receipts and events. Counts refer to recordings containing at least one difference. A single changed command can affect many subsequent frames.

The [wear observation](../../tools/renaissance/strike-side.mjs) keeps leg targets intact. For a non-leg strike within eight floating-point epsilons of the center line, it compares the current strict sign check, a tie resolved to side one and equal weighting. The ordinary and isolated angle arithmetic each run all three policies. Resolving a tie can change how much existing wear contributes to contact, which can affect stun and when a follow-up command is legal. Zero cross-runtime differences alone cannot authorize a rule change. Check `fromNative` for the cost to ordinary recordings. The study grants no keyboard, rendering, performance or qualification credit.

## Detached move evidence

Run the ordinary schedule and its verifier with the same Node version, revision and clean checkout as the [stage review](QUALIFICATION-MATRIX.md). Use a new private directory outside the checkout. Allow one browser job at a time.

```sh
node tools/renaissance/standing-play-job.mjs --scope extended --seeds 256 --out "$PRIVATE/standing"
node tools/renaissance/standing-play-job.mjs --resume "$PRIVATE/standing" --verify
node tools/renaissance/stabilization-review.mjs --revision "$REV" --run "$RUN" --supplement "$EXTRA" --standing "$PRIVATE/standing" --out "$PRIVATE/engineering"
```

The [reader](../../tools/renaissance/standing-receipts.mjs) regenerates the plan, replays the entire job and checks the immutable summary. It refuses missing times, other versions, optional books and isolated arithmetic. A spot check or an interrupted run cannot represent a completed schedule. Desk attempts stay separate. For a standing move it needs each seat’s hit and Guard, the same command prefix, identical state digests across both engines, distinct submitted frames on the exact phase ticks, both players ready for two samples, visible recovery motion and the accepted next Punch. Failed or single-seat cases remain in the private index.

The [refusal fork](../../tools/renaissance/standing-pressure.mjs) reopens each authority match from the same seed. After the observed start it sends another copy of the delivered command with a fresh ID each tick against Guard until the queue rejects it. A second match omits just that final edge. Compare spending, damage, positions, actions, queued entries, score and events through the first following action or an empty ready state. Record changes to tactical read history separately. This is an admission limit test, with no claim about physical input rate or network delay.

Each complete move has one private file with its scripts, command schedules, four browser observations, image bytes, state digests and both refusal comparisons. The unchanged checker verifies the file hash and committed references for the authority, browser and rendered layers. Keep the ignored `test-results/standing-*` folder with the detached receipt. `standing.json` in the review directory points to the index. The command still returns 1 with open review or missing criteria. The reader cannot close batches, approve release or invite user testing.

### Browser lifetime

The full local input schedule uses one isolated page per branch. After the measurement is copied, the page retires the actors, decoration, probes, materials, renderer and WebGL surface. The host closes the browser process after each group of 24 completed pages before opening another. A version change or a failed attempt stops collection. Resume explicitly with the same revision and job so existing receipts keep their hashes. A restart does not repair a failed measurement. This limit is specific to detached branch studies. The endurance, room and rematch runs still keep their continuous sessions.

The host checks the requested authority and the forecast pin before it opens a page. A mismatched plan has no observation, no browser launch and no receipt. Once a plan is admitted, any launch, measurement or teardown error still stops the current session. Rejections during admission cannot reopen a failed session.

# Non-standing combat routes

The [context recorder](../../tools/renaissance/routes-context.mjs) follows the 286 catalog IDs outside the [253 standing routes](ROUTES.md). It attempts a separate match as each seat, using the stock 60 Hz rules 39 authority. The schedule contains 572 seat rows. The counts below describe **scheduled roles**, independent of how many attempts resolve on a particular revision.

| Role | IDs | Evidence sought |
| --- | ---: | --- |
| Action | 226 | Exact pressed start, expected contact, an applicable defense, recovery and a new accepted Punch in both seats |
| Conditional | 40 | A matching scenery hit or break on a particular piece during a real source attack, using arranged starting positions |
| Implement | 9 | A specific thrown article on a `prop_throw` release with a matching `moveId` at impact |
| Carrier | 1 | The shared `prop_throw` action |
| Automatic | 1 | Running Jump into Canyon Press |
| Transfer | 1 | Flying Clinch catching the opponent and handing off to a later Quarry Spinebuster landing |
| Miss | 1 | An out-of-range Grab producing `grapple_miss` and a short result |
| Comparison | 7 | Actual behavior of `counter`, `finisher`, `kick_up`, `prop`, `prop_pickup`, `prop_drop` and `taunt` |

Keep the last seven labels on hold. A state, event, custody change or more specific action does not establish an exact start for its generic label. Each comparison records the observed alternative and the reason. A gear hit and a break caused by it share a causal chain. Counting those as two separately selected attacks would inflate coverage.

## Collect and replay

Use the project Node version and dependencies in the root of a clean candidate checkout. Choose a fresh, private output directory outside every checkout. Use one writer per job. A full collection, independent verification and optional fitted collection can run in this order.

```sh
node tools/renaissance/routes-context.mjs --out /private/tmp/frwf-context
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context --verify
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context --fit
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context --fit --verify
```

For a small run or an interrupted job, select an ID or shard. The commands below use a different directory and show a partial job followed by completion. A pick always covers both seats. Shards are one-based and partition ordered IDs. The shard count may change on resume.

```sh
node tools/renaissance/routes-context.mjs --out /private/tmp/frwf-context-parts --pick pull_out
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context-parts --pick pull_out --fit
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context-parts --pick pull_out --fit --verify
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context-parts --shard 1/2
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context-parts --shard 2/2
node tools/renaissance/routes-context.mjs --resume /private/tmp/frwf-context-parts --summary
```

Omitting the selection completes missing work. `--summary` requires every seat checkpoint, and `--fit --summary` requires the separate fit checkpoints too. Both only assemble reports. A full `--verify` requires its report to exist first. Verification regenerates native input, receipts, events and authority from the original opening, then independently replays the delivered packets. Adding `--fit` to verification also regenerates fitted samples. Missing or altered checkpoints, changes to the SHA, dirty checkout, changed Node version and replay drift stop the command. Choose a new directory to measure another revision.

## Read a seat file

The immutable `<id>-<seat>.json` payload contains the selected card, primary run, optional reply and analysis. A checkpoint binds the card to the exact job header and to a digest of the payload. Files use owner-only permissions, an atomic publish and a 1 MiB limit per file. Keep them local. The command never writes qualification records.

* The initial state and resolved options distinguish native close starts, normal footwork, Yard, Dome and Brawl. Native runs use two explicit local seats throughout. The recorder drives the edge sampler and local context translator for actions and supplies ordinary movement and Guard values per tick. The tape stores the delivered packets for both seats in consecutive runs. The digest covers the full serialized state after **every** tick. Each branch stops by tick 1,024 with an additional 410-tick bound on recovery after the selected sequence.
* [Cards](../../tools/renaissance/routes-context-cards.mjs) use the existing flight, clinch, aerial and mat command tables. Generic casts may consult the existing selector on up to 1,024 untouched seed previews per seat. Only the action observed during the subsequent played match can satisfy the check. Power selections earn chain history. Signatures earn hype with actual taunts. Perch attacks walk to the post. Four extended ground strikes explicitly register the local Open Rules Exhibition stepper. The Brawl pull-out walks both players to the rope, earns a takedown, crosses the ropes and reaches the downed opponent.
* Handheld attacks walk to real Yard gear, pick it up, retain the selected piece and launch it. Only the 40 scenery cases reuse the [ringside opening](../../tools/ringside-routes.mjs) that places both fighters around a stock obstacle at tick zero. These rows require the correct initiating move and the matching fixture event. They provide conditional evidence only. They do not demonstrate that a player can navigate there from the bell.
* The [driver](../../tools/renaissance/routes-context-drive.mjs) records setup events, raw action edges, delivered commands, queued and terminal receipts, action instances, event serials, targets, paired states, health changes and reactions. The [audit](../../tools/renaissance/routes-context-audit.mjs) checks event order, expected outcomes, damage including applicable landing or obstacle costs, and a distinct fresh Punch after both wrestlers regain control. An observed reserve delta can include elapsed recovery. It does not prove full stamina accounting.
* A reply shares the opening and packet prefix through the tick before intervention. Most defenses share the actual started action and its state digest. A grip reversal can preempt a short release. A carry escape can cancel a queued attack before release. Those rows share the grip or loaded carry state instead. The `preempted` flag preserves the difference. A preempted release must have no started attack.

## Interpret the reports

`summary.json` groups the rows by catalog ID. `bothSeatsNative` requires the direct action role, exact clean starts in both seats, checked defensive outcomes and no branch issues. It includes legal preemptions. `bothSeatsPostStart` additionally requires both defenses to have the same owned start as the corresponding clean run. Filter rows by `exhibition` and `format` to separate the locally registered extension and Brawl. The `pending` list preserves every excluded role or failed ID. Inspect each row's `issues`, response and seat. A completed file can contain unresolved routes.

`summary-fit.json` adds independent presentation observations. Each `<id>-<seat>-<branch>-fit.json` uses locally loaded roster GLBs, records their digests and drives both fitted actors from up to four ticks before the start or denial checkpoint through the follow-up. It samples world-space bones in millimeters, checks the exact contact serial and rejects authority mutation. The report separates skips and pre-release poses. It measures throw support on applicable frames and uses the available flight, aerial, ground and clinch landmarks at contact. A missing gap means no specialized distance was measured. The 450 mm inspection flag and articulation checks are diagnostic. Joint distances cannot establish skin separation, visible contact or absence of clipping.

These headless runs use tick-derived input timing. They cannot establish device behavior, rendered latency, sound, camera visibility, every matchup or refusal, human review or the [F00–F10 engineering receipts](../TESTING.md#engineering-acceptance-before-user-testing). The measured snapshot and review status stay separate from production.

Run the focused checks with `node --test --test-concurrency=1 tests/renaissance-routes-context.test.js`.

## Local keyboard and WebGL observations

The [keyboard job](../../tools/renaissance/context-play-job.mjs) regenerates the ordinary route on a clean checkout. It requires the exact command at a real keyboard edge, including the Guard and Run modifiers, and replays the full authority state at every tick before scheduling Chromium. A direction between keys, missing binding, simultaneous movement on both controllers, comparison label or arranged prop opening receives no keyboard observation. The planner preserves the prior analog record.

```sh
node tools/renaissance/context-play-job.mjs --out "$PRIVATE/paired" --pick dockyard_powerslam --pick yard_upper
node tools/renaissance/context-play-job.mjs --resume "$PRIVATE/paired" --pick dockyard_powerslam --pick yard_upper --verify
node tools/renaissance/context-play-job.mjs --resume "$PRIVATE/paired"
node tools/renaissance/context-play-job.mjs --resume "$PRIVATE/paired" --verify
```

Use a private output parent outside the checkout and the same Node and Chromium versions on resume. A pick covers both seats. `--shard 1/4` selects one part of the ID inventory. Only the full schedule writes `summary.json`. Every attempted branch gets its own immutable checkpoint. The key binds the exact source, control case, outcome, opening and planned command sequence. The separate verifier rereads the job and compares the recomputed observations against the original summary. To run the targeted browser test use `FRWF_CONTEXT_PLAY_BROWSER=1 node --test tests/renaissance-context-play.test.js`.

The page accepts a native opening, input owner and observation times. The browser [samples](../../tools/renaissance/context-play-frame.mjs) the same actors and [landmarks](../../tools/renaissance/context-landmarks.mjs) used by the fitted replay. A cast can show approach, grip, start, load, apex, descent, contact, reaction, both wrestlers ready and the next accepted Punch. An earlier reversal can deny the throw before its start. That branch has no throw to measure. A deliberate Grab miss has no paired defense.

The [checks](../../tools/renaissance/context-play-evidence.mjs) require the actual trusted key events, capture and dispatch IDs, matching translated commands, event and HP, exact decision clock, continuous WebGL submissions and exact in-browser replay. Both branches must agree until the detected intervention. Full-state differences across engines remain visible separately. A projected landmark still in frame may be hidden by an object. Neither a wrist target nor a landmark separation proves surface contact. Results are local diagnostics and supply no release, physical device, latency, desktop menu or F acceptance.

### Independent control attempts

Add `--extended` to start a separate schema 2 collection. Repeat that flag on **every** resume, shard and verification. A schema 1 collection remains independent. This option preserves the primary attempt and retries only the `analog-or-unmapped` and `simultaneous` holds from the original seed. It replans the clean branch and its defense together. Both must independently reproduce the alternate commands from the bell. Check `originalHold`, `alternate` and `pointer` on the row before comparing with the primary schedule.

```sh
node tools/renaissance/context-play-job.mjs --extended --out "$PRIVATE/alternate" --pick pull_out --pick runway_kick
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/alternate" --pick pull_out --pick runway_kick --verify
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/alternate"
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/alternate" --verify
```

Digital approaches choose full keyboard directions and move one player at a time. The partner can clear the aisle or walk to the apron before the attacker advances. Runway Kick needs a smaller component along the approach. The browser holds the visible pad 24 CSS pixels from center and uses the keyboard for Run and Kick. Each such row requires the actual pointer events. Neither a successful alternate path nor its replay establishes that the original proportional or simultaneous walk can be performed on one keyboard.

An alternate still has to pass the native selection, response and recovery checks. The two deliberate misses have no defense. Arranged scenery and generic comparisons remain unplanned. The separate `fullStateHolds` count covers any tick with a different state across engines, including branches with the same inputs and observable decisions.

## Compare both roles against the ordinary forecast

Use `--arithmetic arm-reference-v1` for the [detached comparison](STANDING-PLAY.md#compare-with-a-fixed-node-recording). Use a separate output and repeat both the control and arithmetic flags for all operations on that directory. The local reference entry accepts only new current matches. A recorded result, restored match, altered contact policy or different arithmetic profile cannot enter it.

```sh
node tools/renaissance/context-play-job.mjs --extended --arithmetic arm-reference-v1 --forecast --out "$PRIVATE/reference-pairs"
node tools/renaissance/context-play-job.mjs --extended --arithmetic arm-reference-v1 --forecast --resume "$PRIVATE/reference-pairs" --verify
node tools/renaissance/context-play-job.mjs --extended --arithmetic arm-reference-v1 --resume "$PRIVATE/reference-pairs" --pick dockyard_powerslam
node tools/renaissance/context-play-job.mjs --extended --arithmetic arm-reference-v1 --resume "$PRIVATE/reference-pairs" --pick dockyard_powerslam --verify
```

The forecast runs the complete seat schedule in Node without a browser. Read `forecast.json` for the exclusions, unplanned rows and changed branches. The source command and full state sequence each have a digest. The comparison keeps the opening result and the first differing command, full state and decision ticks. A difference on a planned branch returns 1 after the report is written. Repeating `--forecast --verify` regenerates the report.

Omit `--forecast` for actual trusted-input observations on the pinned build. The original native plan remains the expected sequence. Each branch requires its own fixed Node agreement and full reference-browser agreement in addition to the usual playback checks. The entry loader verifies the compiled bytes before starting two independent matches. These studies provide no ordinary recording, room, gameplay, qualification or release credit.

## Check repeated commands against an omission control

Use an ordinary clean checkout with one version of Node. Create the directory once and pass `--extended` for every command on it. This CPU pass does not open the browser. The same directory can then collect the ordinary browser shards without `--refusals`.

```sh
node tools/renaissance/context-play-job.mjs --extended --refusals --out "$PRIVATE/paired"
node tools/renaissance/context-play-job.mjs --extended --refusals --resume "$PRIVATE/paired" --verify
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/paired" --shard 1/8
```

Both refusal commands return 1 when a trial stays held, even after byte verification. Inspect `refusals.json` for the counts, per-seat fields and hashes. The inventory includes both deliberate misses. An arranged opening, comparison or unplanned edge never enters a trial. The reference profile is ineligible.

Two independent openings must reproduce every state through the original start receipt. Both repeat the same controls with new press IDs until an immediate refusal, for at most 30 ticks. At the first refusal the control removes just that new action and its ID. The comparison follows both versions until the next action, a settled stance or the end of live play, with a 410-tick recovery limit and a 1,024-tick overall limit. It excludes only the issuer's receipt, press, feedback and tactical read fields listed in `context-pressure.mjs`. Changed excluded fields are reported separately. The first eight differences and the last differing tick are retained. Even a single divergent gameplay tick or a refusal on a later action holds the observation. No result proves that a human used the device, that a browser rendered a refusal or that a route is qualified.

## Inspect the skin and landing on the submitted frame

`surface` is independent of input delivery, result and state agreement. The [selector](../../tools/renaissance/context-surfaces.mjs) chooses the named limb and body region from the fitted action. The [sampler](../../tools/renaissance/skin-patches.mjs) reads the visible mesh's posed vertices with more than half their weight on that joint, including fingers and toes for hands and feet. A two-region torso is measured against both the abdomen and chest. A two-hand strike requires two observations. Each row retains the chosen joint names, sample counts, vertex indices, world coordinates and projection before any rounding.

A measured strike requires a visible pair within 100 mm for **each** declared limb. A measured throw needs both loaded hand patches at the original load tick, the active instance, both grip targets, and the receiver's ring or ringside landing on the actual throw event. The checker takes the lowest visible sample from the pelvis, chest and both upper arms. It holds a clearance above 100 mm or a penetration deeper than 50 mm in any sampled region. These are review thresholds. A small distance does not prove a convincing response, correct normals, no mesh intersection or freedom from occlusion. Unsupported grips, props, raised surfaces or separate outcomes need their own checks. An early reversal records a denial and cannot count as a landed strike.

The [offline regression](../../tests/helpers/renaissance-surface.mjs) uses the original roster rigs, a fixed synthetic camera and the ordinary authority tape. It refreshes the world matrices after the last constraint to reproduce the transform work done by the renderer. The browser sampler runs **after** actual submission. Node results carry no browser or release credit.

## Record ordinary paired evidence

Use the exact revision and Node build from the ordinary qualification run. First complete the ordinary `--refusals` pass and all eight `--shard N/8` browser collections on the **same** private directory. Do not mix the base, extended and fixed arithmetic jobs. Repeating a completed shard reuses its immutable captures. Then run the following from the clean checkout.

```sh
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/paired" --summary
node tools/renaissance/context-play-job.mjs --extended --resume "$PRIVATE/paired" --verify
node tools/renaissance/stabilization-review.mjs --revision "$REV" --run "$RUN" --supplement "$EXTRA" --standing "$PRIVATE/standing" --context "$PRIVATE/paired" --out "$PRIVATE/engineering"
```

`--summary` reads an existing complete browser schedule without launching a browser. A missing or changed checkpoint stops it. The [reader](../../tools/renaissance/context-receipts.mjs) regenerates the native plans, replays all refusal controls and checks each capture against the selected plan, original time, browser identity and digests. It writes bounded, owner-only artifacts to ignored test output and compares the order, counts and bytes of both summaries. A spot check, fixture or reference job is ineligible.

A complete named action requires both seats, a real input adapter start, a fitted contact on the submitted result, a common prefix through the defensive choice, a block or verified early reversal, the actual loss and response, every captured frame in view, exact state agreement, recovery and a new accepted action. Both refusal controls must remain unchanged through recovery. The independent stabilization checker decides which records count. Open cases and separate-route roles remain in the private index, including deliberate misses, comparison rows and arranged props. `context.json` gives counts by issue. A move can have multiple issues.

This does not grant approval for a batch, device, deployment or user handoff.

## Compare rejected grip modifiers

The [private overflow trial](../../tools/renaissance/grip-overflow.mjs) builds one detached `grip-overflow-v1` candidate. Only a queue-full rejection during the named grip path can restore the original physical Guard and Run buttons. The trial uses the native angle calculation, ordinary seeds and fixed 60 Hz. It has no entry in the release build, room, saved-state loader, replay decoder or receipt importer.

```sh
node tools/renaissance/grip-overflow.mjs --out "$PRIVATE/overflow"
node tools/renaissance/grip-overflow.mjs --verify "$PRIVATE/overflow"
```

The second run reconstructs the bundle and both simulations and compares the bytes of `comparison.json`. Both commands return 1 on a regression or an unresolved refusal trial. The original declarations, repeated press IDs, receipt order, omitted-edge states and next action must stay intact. A correction requires exactly one changed tick at rejection, from held to released Guard, with every other state field identical. Changes to a clean branch, its defense, another move or any other tick are regressions. An uncorrected later-instance refusal stays held. These results cannot authorize a silent migration of older tapes.

### Observe an Irish whip during recovery

```sh
node tools/renaissance/grip-overflow.mjs --whip --out "$PRIVATE/rope"
node tools/renaissance/grip-overflow.mjs --whip --verify "$PRIVATE/rope"
```

The [second local profile](../../tools/renaissance/whip-profile.mjs) keeps the six grip overflow checks and tests an earlier decision about Run + Grab. In an ordinary two-person Irish whip the initiator recovers for twelve ticks. The ordinary queue can accept another Grab on the first eleven and cancel it one tick later because the partner is moving away. The first immediate busy refusal in the dense input study belongs to a subsequent missed Grab. That native case stays held.

The comparison admits only a new physical Grab while the original opponent is still travelling outwards. It excludes the release tick, returning or corner throws, eliminations, equipment ownership, occupied queues, Guard, CPU decisions and a two-step margin before the rope. A rejected press gets its own receipt before target selection. It cannot become a pending action, update a tactical read or overwrite the previous action choice.

The [follow-up study](../../tools/renaissance/whip-queue-study.mjs) keeps all 55 ticks of the original burst and recovery. It also runs single presses, different cadences and the actual recovery boundary. Every pattern has a simultaneous ordinary control that omits only the presses that the native rule queued and then canceled. It retains Run, direction, Guard and the later legal inputs. The comparison with this control excludes only press bookkeeping and feedback. The comparison with the original repetitions also tracks the old queue, intent and read differences. The two players, next actions, resources, timing and events must stay intact.

The output lists `immediate` separately from the earlier `corrected` overflow results. Changing an adjudication changes replay state. The ordinary recordings, rooms, acceptance receipts, live UI and release bundle do not select this profile.

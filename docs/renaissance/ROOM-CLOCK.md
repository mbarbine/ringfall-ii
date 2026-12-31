# Local room timing study

An earlier [private Brawl](../../tests/browser/multiplayer-input.spec.js) completed 36,048 active ticks on both clients with zero browser errors. At room tick 7,244 the server frames stopped arriving at both clients for about 4.63 seconds while browser drawing continued. The original test rejects a five-second gap. A passing result can still contain a severe interruption.

Use the original test and the observer separately on a clean checkout. Choose fresh paths in a private directory outside every checkout. Set `FRWF_CHROMIUM` for the installed Chromium executable when required. Use one writer at a time on each port. The local observer uses port 4197. It needs both actual client connections, the local Worker, a foreground renderer and ten active minutes. Keep the original timeout and 36,000-tick requirement. Run a second observation with the other heavy workloads quiet.

```sh
FRWF_BRAWL_OUT="$PRIVATE/control" npx playwright test tests/browser/multiplayer-input.spec.js -g 'ten-minute uninterrupted'
FRWF_BRAWL_OUT="$PRIVATE/observed" FRWF_ROOM_CLOCK_OUT="$PRIVATE/timing" \
  npx playwright test --config tools/renaissance/room-clock.config.mjs -g 'ten-minute uninterrupted'
node tools/renaissance/room-stalls.mjs --run "$PRIVATE/observed" --timers "$PRIVATE/timing"
```

The observation entry imports the existing [Worker](../../edge/worker.js) and inherits the room. On each simulation interval the base implementation passes its clock to input expiry. The subclass records that value after expiry runs. It never changes the step, lease, credit cap, frame format or result. Only the dedicated development launcher selects this entry. It runs Wrangler locally on loopback and forwards a bounded set of numeric records. Production configuration is unchanged.

- The [host](../../tools/renaissance/room-clock-host.mjs) checks its own event loop every 100 ms. It writes a numeric heartbeat roughly every five seconds and after a 250 ms or longer delay.
- The [Worker observer](../../tools/renaissance/room-clock-worker.mjs) reports callback spacing on the monotonic and wall clocks, the tick before stepping, the number of missing seats and the sequence. A single run must not combine room epochs. Console forwarding can arrive after the observed time. Compare the pulse's own wall clock with packet receipt.
- The [wire observer](../../tools/renaissance/room-cadence.mjs) counts frames as the harness receives them. It retains the first 128 gaps of 250 ms or more. The client records frame, input, authority and render service along with actual tick progress. Browser samples inside a gap can show whether submissions continued and whether pose time advanced. Short gaps may contain too few samples to decide.
- [Correlation](../../tools/renaissance/room-stalls.mjs) requires compatible wall intervals and the prior four-tick transmission boundary. It keeps unmatched intervals, incomplete evidence and the original pass status separate. An overdue Worker callback can coincide with browser stalls. It does not establish the cause of delay inside or outside a process. A local observation does not establish a production incident.

Keep the observation files private. The timer log whitelists numeric fields and excludes room links, tickets and payloads. Browser capture is disabled for the room test. The logs contain local timing and environment data. Compare CPU and memory under similar workloads before suggesting a change to scheduling. A long callback must never generate invented movement or bypass the room's existing input-expiry rules.

## Confirm concurrent show bookings

Add `FRWF_ROOM_WATCH=1` to the observed Playwright command to make one local spectator request at the first timing pulse. The test-only Fight Lab wrapper writes `shows.ndjson` beside the timer log for completed channel alarms. Each entry records start, finish, monotonically assigned candidate batch number, current and next boundaries, retry count and host receipt time. Count only completions inside the two-client observation window, with a new sequence and zero failures. A missing file or no new completed bookings cannot demonstrate that the multiplayer room stayed responsive during booking. This observer never selects an opponent, changes an alarm deadline or keeps an unplayed result.

Pass `--shows` to the correlation command for a watched run. It reads all three bounded files and reports their digests. `broadcast.contained` counts complete alarms within the common match window, including retries. `confirmed` requires an observed predecessor, one new sequence, the previous successor becoming current, a future successor boundary and no failure in either record. `progressOnBoth` additionally requires at least two distinct time samples per seat inside the alarm, with submissions, pose advances, wire ticks and displayed ticks all increasing. Read the per-alarm delayed packet and callback counts as well. Progress somewhere in a booking does not exclude a shorter freeze. Missing interior intervals return `null`. Probe times do not measure human perception or the time individual pixels reached the display.

## Scheduled simulation

[Channel bookings](../../edge/channel.js) and [Fight Lab rotations](../../edge/fight-lab.js) share the existing [bout driver](../../src/card-lab.js) with their synchronous tools. Scheduled calls return to the host event loop after each 32 completed simulation ticks. A single zero-delay timer resumes work. A failed wait propagates to the scheduler retry path. Existing serialization still applies for each channel. No new timer, wait, time credit or input grace is applied to a player room. The synchronous API uses the same generator with yields disabled. The [scheduler checks](../../tests/renaissance-lab-turns.test.js) compare serialized outputs and cover a room during a booking. Verify the dry-run bundle, the room integration and real concurrent rotations before considering this candidate. Watch the booking duration and the time between current and successor cards as well as player delivery. Roll back the scheduling change as a unit, retaining channel storage and room recordings.


`sharedWindow` keeps loading separate from play. For each seat it reports delays of at least 250 ms fully inside the intersection of both sample windows, those outside, and those crossing a boundary. A null in-window maximum means no complete delay at the reporting threshold. The count of displayed ticks inside this narrower window excludes each unmatched endpoint. Use the original soak's per-seat endpoints when reporting its 36,000-tick requirement.

## Browser event timing

For an instrumented Brawl, set `FRWF_ROOM_CLIENT_CLOCK=1` alongside `FRWF_BRAWL_OUT`. The Chromium-only probe adds `browserCadence` to each client in `brawl.json`. The same ten-minute active and 36,000-tick minimums still apply. Use the loopback Worker and leave traces and screenshot capture disabled.

The probe joins every received frame in order, including repeated ticks. It compares the browser protocol interval (`browserMs`) with the Playwright observer interval (`callbackMs`). A gap at either layer of at least 250 ms records both readings and the longest overlapping animation-frame and test-process timer intervals of at least 100 ms. Those overlaps use the observer wall interval. The two monotonic clocks have unrelated origins. A delivery lag apparent only in the test process does not imply a player saw a freeze. Browser gaps can reflect multiple upstream causes. An animation-frame callback does not by itself establish that the pose advanced.

A skipped middle frame, changed order, lost socket or overflow invalidates the comparison. One unmatched tail event is counted explicitly. Records contain only timings, ticks, counts and classifications. The probe never stores packet bodies, seat tickets, invitation links or browser protocol identifiers. Preserve the ordinary uninstrumented run for comparison.

## Time the end of the Worker send

Set `FRWF_ROOM_DISPATCH=1` and `FRWF_ROOM_CLIENT_CLOCK=1` for an uninterrupted Brawl on the diagnostic entry. Pass `--dispatch` as well as `--shows` to the correlation command when running a watched study. The local binding records tick and wall time after each synchronous `sendFrame` call returns. The initial `start` message has no matching dispatch. A return does not prove successful delivery to either seat. No socket object, player ID, command, payload or ticket is recorded.

The host writes `dispatch.ndjson` in bounded batches of twelve with early flush on a delay of 250 ms. Compare `dispatch.late` and the reported browser gaps by tick. `browserMinusWorkerMs` subtracts the interval between two completed send attempts from Chromium's corresponding interval. It cannot give an absolute one-way network time. The Worker clock may be quantized. A larger browser interval can also reflect queueing, buffering or host scheduling. Each seat retains its unflushed or unmatched tail in ticks. A null duration indicates no valid pair of sends. Missing middle records, repeated or discontinuous ticks, an unrelated active window or a missing browser observation invalidate this comparison. Keep using the original unobserved test for the actual ten-minute requirement.

## Delayed delivery on both screens

Run `npm run test:browser -- tests/browser/multiplayer-input.spec.js -g 'delayed and reordered room samples'` on the local Worker. The two cases swap desktop and touch host roles. The [browser scheduler](../../tests/browser/room-delivery.mjs) is test-only and limited to loopback. It delays compact match callbacks by 250–375 ms, skips every eleventh, repeats every ninth surviving sample at that index 15 ms later and allows old ticks to arrive after new ones. The operating system can delay delivery further. Neither command submission nor server timing is intercepted.

The numeric `delivery` rows in the two-seat attachment count actual late arrivals, dropped and repeated callbacks, delivered samples and the time range. They fail if a page never receives an old tick, moves backwards, misses a new accepted tick, exceeds 32 outstanding callbacks or cannot move past its last delayed sample. The ordinary attack checks still follow each seat's three press IDs through authoritative start, multiple submitted poses, visible miss and ready state. This models callback delivery after receipt on a real local connection. It gives no physical-phone, wide-area network or TCP loss measurement.

### Recovering from two missed samples

A current v4 client requests `history=3` on entry and resume. The room keeps two previous boundaries in memory and compares retained changes against the oldest one. A regular four-tick interval plus those two intervals lets an accepted frame recover up to two missed samples. The Worker reprojects the current authority's retained rows per viewer on every send. Explicit caps are eight pose transitions and sixteen input receipts per fighter and twenty-four events total. A row evicted before delivery cannot be recovered. Full refresh on ownership change and a new match clear the window. No new socket messages, simulation steps, timers, durable writes or changes to archived readers. Older servers ignore the option and older clients still get one interval.

The decoder takes only newer event serials and keeps existing transition and receipt identity rules. This protects the HUD, sound and haptics from repeat events. It cannot make an already missed paint appear on time. Charge the extra bytes on active bouts as well as quiet periods. Revert the client query to restore ordinary one-interval sends.

### Measure the message cost

`rows=1` asks for a separate [lossless encoding](../../src/room-rows.js) of the already redacted live rows. It works with the original history length or the recovery window. Three nonnegative 31-bit masks per fighter mark non-null positions. Zero, false, null, an empty history and an absent traversal tail remain distinct. The two history columns may use fixed tuples for keys that are present, with optional fields in a final object. Missing fields never acquire a placeholder. Reject invalid widths, masks, tuple lengths, duplicate fields and oversized histories before admitting a newer tick. Rejoining negotiates both options afresh. A server which ignores either option remains compatible. The recording codec is unchanged.

Run `node tools/renaissance/room-window.mjs` on the checkout under review. The [comparison](../../tools/renaissance/room-window.mjs) drives three room senders from one match, counts actual serialized UTF-8 messages and checks the complete decoded view against uninterrupted original deltas at each send for each possible base in the recovery window. Use all six rows. Quiet means empty commands, CPU means ordinary built-in opponents and presses means synthetic commands with explicit press IDs driven by bot decisions. The exercise excludes the handshake, WebSocket framing, encryption, transport compression and host accounting. Check both seats in the delayed and ordinary browser cases as well as the room integration. Roll either option back by dropping that query key independently.

### Overlapping keyboard and controller attempts

Run `npm run test:browser -- tests/browser/multiplayer-input.spec.js -g 'overlapping keyboard and gamepad'` with the real local Worker. A virtual standard pad and Chromium keyboard drive separate desktop contexts, exchanging roles on the second booking. Each overlapping pair must be admitted before either returns to ready. A matching press ID in the other seat cannot claim a result. Both players must see their own out-of-range contact on screen. These checks cover polling, input ownership and HUD presentation with browser emulation. Hardware drivers and physical rumble remain separate.

When successive events are unanswered misses at most one four-tick interval apart, the current room viewer sees their own miss. Any intervening hit, block, evasion or other action ends this grouping. Keep normal event order and timing for damage, haptics, audio, local play and old archives.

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

Keep both files private. The timer log whitelists numeric fields and excludes room links, tickets and payloads. Browser capture is disabled for the room test. The two files contain local timing and environment data. Compare CPU and memory under similar workloads before suggesting a change to scheduling. A long callback must never generate invented movement or bypass the room's existing input-expiry rules.

## Confirm concurrent show bookings

Add `FRWF_ROOM_WATCH=1` to the observed Playwright command to make one local spectator request at the first timing pulse. The test-only Fight Lab wrapper writes `shows.ndjson` beside the timer log for completed channel alarms. Each entry records start, finish, monotonically assigned candidate batch number, current and next boundaries, retry count and host receipt time. Count only completions inside the two-client observation window, with a new sequence and zero failures. A missing file or no new completed bookings cannot demonstrate that the multiplayer room stayed responsive during booking. This observer never selects an opponent, changes an alarm deadline or keeps an unplayed result.

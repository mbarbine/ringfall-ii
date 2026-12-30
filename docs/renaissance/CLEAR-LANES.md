# Open-floor cover and grip study

An ordinary backstage card with Beer Bandit Ted and Gil produced a long delay between contacts while the match continued to advance. Run `node tools/renaissance/lull.mjs` to reproduce the unchanged rules, rail positions, attempted inputs, cause of the first separation and two steering experiments. The roster order, seed and resolved gameplay options come from the [development case](../../tools/renaissance/lull.mjs). No player recording or independent AI evaluation enters this study.

## Scope

`lanePolicy: "clear-lanes-v1"` is a local Singles option for rules 39 at Yard, Backstage and Underground. [The comparison driver](../../tools/renaissance/lanes.mjs) selects it explicitly. Standard openings omit it. The match retains the named option so ordinary command tapes reproduce the same choices. The old rule archive, default menu, room negotiation and input protocol are unchanged.

- The authority uses the intact, nonportable rectangles from the existing equipment list. It ignores released projectiles, broken pieces, objects in custody and scenery outside the playing floor. It rechecks acquisitions when commands execute. A legal gear pickup on the current side remains available.
- The [cover planner](../../src/pin.js) can decline either side. The [clearance check](../../src/clear-lanes.js) follows the same curved entry and count timing on temporary coordinates. It checks both boot paths, the prone centre line and crown sweep, the closing span and the final trailing leg. A longer safe approach is allowed. With no clear route, the input receives a visible obstruction reason. The same eligibility check feeds the context label.
- The mat preview and execution check the body, drag and recovery paths. A landing over the table can also bend a second breakable object if at least 20 cm of the settled lower-body or trunk line lies within its unexpanded footprint. The existing hit carries `secondaryProp`. The table retains the impact bonus. There is one damage award, one floor mark and no duplicate hit, audio cue or attack identity.
- An eligible CPU with a blocked line walks toward the next visible corner. Both seats search from the same canonical direction. A bounded graph uses four possible corners per intact fixed object and the table. Ordinary player control, in-progress commitments, carried equipment, airborne states and paired states take priority. The solver supplies stick direction only. Original movement, acceleration, collision handling and the 60 Hz clock remain active. Choosing movement in place of a CPU decision changes subsequent random draws.

## Reproduction

Run on a clean, identified source tree with installed dependencies.

```sh
node --test --test-concurrency=1 tests/renaissance-lanes.test.js tests/renaissance-lull.test.js
node tools/renaissance/lanes.mjs
```

The comparison covers the original pair, its reverse and 36 public synthetic bookings in both seat orders, spanning the three open floors, 23 fighters and three difficulties. Each side runs twice. A mismatch in final state or streamed event digests aborts the comparison. Each JSON line includes the original options, counters, terminal hashes and up to 16 incident witnesses. The last line aggregates outcomes.

Measure the longest interval between grips, hits or blocks including the opening and finish. The split metric counts uninterrupted ticks in ready, attack or dodge with an intact fixed object between the two roots. It excludes cover and lock frames. The crossing counters use a separately implemented segment test with the original unexpanded dimensions. Skyward releases and other impact lines remain separate. The secondary contact field can be inspected when a landing spans two surfaces. Root tests cannot prove hand, body, garment or camera clearance. The CPU comparison is a development diagnostic and cannot establish improved AI or qualification of a new default. Recheck rendered motion and sound, interruptions, input responsiveness, held-out pacing and owner approval before any default change.

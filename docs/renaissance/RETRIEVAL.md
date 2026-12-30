# Fitted motion retrieval study

`fitted-retrieval-v1` asks whether a supervised representation improves the near-term motion of a numerical nearest neighbor across original game rigs. The only output is an offline receipt. No playback, clip compilation, policy changes, capture import, gallery export or promotion path exists here.

## Reproduce

Use the locked project dependencies, Node 24.24.0 and a clean isolated checkout of the source revision. Run from the repository root. Redirect the receipt outside the checkout if saving it.

```sh
node --test --test-concurrency=1 tests/renaissance-retrieval.test.js
node tools/renaissance/retrieval-study.mjs
```

The CLI takes no arguments. It verifies the checkout before and after the study and records the original model paths and SHA-256 digests. The JSON fields are `result`, its `sha256`, and separate wall-clock `profileMs` measurements. The model, poses, input tapes and gallery remain in memory. Budget limits are 35 serial episodes under 512 ticks each, at most 8,192 development windows, and 25 minutes checked between ticks and study stages. An incomplete run cannot emit a complete receipt.

## Source and split

The fixed plan uses the game's legal Motion Lab opening at 60 Hz, rules 39, Dome, seed 17. Each fresh exchange starts from ordinary commands, proceeds through both-ready recovery, and is independently replayed from its own input recording. The replay must reproduce every command, event and complete match-state digest. Both actors are fitted chronologically on the original rigs. The study uses no take, archived episode or imported grant. Existing Dockyard eligibility, rights, review and expiry rules remain unchanged.

| Partition | Ordered original pairs | Variants |
| --- | --- | --- |
| Development gallery and fit | Chad/Dale, Atlas/Vex, Nova/Brick, Thomas/Sonny | Both initiating slots × slam or counter |
| Held-out queries | Chelsea/Wrecking Ball, Steve/John, Justin/Mondo, Beer Bandit Bill/Beer Bandit Ted | Both initiating slots × slam or counter |
| Isolated control | Gil/Josh | Slam, fresh repeat, legal counter |

All four variants of a roster stay together. The first eight pairs use an opening delay of `1 + (7 × pairIndex + 9 × variantIndex) mod 29` ticks, zero-based. The control uses 43 ticks. Duplicate identities, original rig bytes or paths fail the plan. Duplicate full command, state, fitted pose or observation trajectories fail the learning split. The control's deliberate shared history never enters either learning partition. Model fitting finishes before generating held-out query episodes. The fixture family shares one venue, opening script, seed and small move repertoire. Waits vary start timing. They do not establish generalization to new actions, venues or players.

## Offline eligibility

Both arms search exactly the same current-tick bucket. A two-seat key must agree on rules, mode, venue, seed, match phase, initiator slot, observed action stage, current events, each actor's slot, mode, move, instance, target, age, duration, throw progress, interaction flags, left/right floor masks, grip patch regions, sides and loaded contacts. The initiator remains unknown until a grapple command is observed. Roles are never swapped. Stage follows only emitted events and current ready modes. The completed episode timeline, future counter choice and recovery marks never enter the query. An empty bucket abstains.

The fitted observations use CPU skin before shader displacement and the flat review mat. Reject penetration beyond 1 mm on observed boots, hands or landing surfaces. Reject upright feet without a measured sole within 6 mm, point or edge support, more than 40 mm near-plane travel per tick and detected pose handoff snaps. Check loaded contacts against the fitted grip samples, triangle surfaces and independent wrist and palm containment. Hold missing loaded pairs, bearing margins under 5 mm, reported palm residual or measured gap over 15 mm, intersections, buried hands and uncertain volume. Counts can overlap. The first frame and the frame after an observed hold lack a usable backward sample. These are local diagnostic checks. They cannot certify whole-body clearance, force, visual quality, complete Dockyard review or safe clip reuse.

Every cross-roster comparison also checks the live `compatiblePair` predicate and fails if identity overlaps. Cross-roster distances compare numbers only. Different identities and transforms remain an absolute veto on pose transfer. The positive control instead requires live eligibility, exact complete authority digest, same semantic bucket and clean observations before either distance. An eligible independently replayed frame must be retrieved at zero cost. A legally divergent third trajectory shares the opening but fails eligibility after the counter alters state. Held probes must return no result. Identity replay measures gate behavior only.

## Descriptors and fixed comparison

Both competitors contribute to all nine blocks. Fields have no trajectory identifiers, raw future commands, post-episode labels or future state.

| Block | Values |
| --- | --- |
| Skeletal pose | 16 fitted landmarks per actor relative to the pelvis, in facing coordinates |
| Joint velocities | One-tick backward world differences × 60 in current facing coordinates |
| Root velocity | Backward fitted root motion and current authority velocity |
| Desired trajectory | Hold the consumed movement command for 0.10, 0.25 and 0.40 s, expressed in command-seconds |
| Body orientation | Heading sine and cosine, fitted chest up and forward axes |
| Ground contact | Per-side sole and hand contact masks and fitted boot heights |
| Combat action | Role, mode, move flags, interaction and loaded-contact count |
| Opponent relative position | Opposing root and pelvis offsets |
| Motion phase | Observed phase and current normalized action progress |

Fit dimension means and one inverse RMS energy scale per block on complete development windows. The conventional arm searches the resulting full descriptor first. The learned arm uses supervised partial least squares with multiple outputs, up to 12 sequential axes and six deterministic power iterations per axis. Each axis scores the residual input and weights it by the length of its fitted motion loading. The target is the 96-coordinate world displacement of both actors' 32 landmarks over four ticks, expressed in their respective starting facing frames. Only the development fit and post-search scoring can use these labels.

Both arms search exhaustively with squared Euclidean distance and a stable record ID tie break. The timing includes encoding on demand, vector caching and linear scans. The receipt reports visits, peak eligible pool and cached vector bytes. There is no approximate index. Consider one only after exact-search profiling on a larger representative gallery.

## Reading a receipt

All clean current observations enter the gallery, including end frames without future labels. The future four ticks must remain clear for a displacement to be scored. A later hold censors that label and never changes the selected neighbor. There is no second-choice substitution. Report rejected observations, empty buckets, candidates, changed selections, each arm's scorable count and common coverage. Stationary and backward constant-velocity forecasts contextualize errors on the common set.

The primary stratum requires at least two distinct eligible development roster pairs and both methods' chosen labels. Use mean Euclidean displacement error in metres across both actors' 32 landmarks. Average first within each held-out roster and then equally across the four rosters. A positive `crossRoster.macroDirectMinusLearnedM` favors the learned representation. The field stays null if a roster lacks a paired measurement. Read it alongside `usableCoveragePreserved`, `lowerErrorRosters`, `byRoster`, `byEpisode`, `byPhase`, `loaded` and `all`. Overlapping windows are correlated. Four held-out pairs do not support a population-level superiority claim. No result here changes any release, learning admission, runtime or owner gate.

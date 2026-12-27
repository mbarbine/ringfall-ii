# AI Combat Pass — human-vs-computer single-player (Dec 19, 2026)

## December 26 — player-informed refinement

Full-scope AI development is authorized. The [refinement toolkit and schedule engineering](AI-REFINEMENT-AND-SCHEDULING.md) implement consent-attested offline player cohorts, separate reproducible proxy evidence, both-seat tier-specific proposals, development/holdout separation, bounded scheduling and receipt retention. Existing anonymous submitted telemetry is not reclassified as training data. Actual consent-aware collection, native evaluation, candidate training and deployment remain separate execution and evidence obligations. Preserve the pinned difficulty-table versions, deterministic authority, fairness invariants and no automatic model promotion.

Michael's directive: laser focus on human-vs-computer AI combat. Three
requirements, in priority order: **(1) no unfair advantage for the
computer, (2) every fight unique, (3) a metrics loop that feeds ongoing
improvement.** This pass builds on the Phase 6 charter
(`docs/ringfall-unleashed-plan.md` §Phase 6) and the Dec 19 environment +
connected-world upgrade. It does not touch stagger (held charter
question), does not bump the rules epoch (all behaviour gates at rules
39), and keeps every charter line: deterministic authoritative outcomes,
replay compatibility, **no LLMs in the sim loop**, presentation never
alters combat results, explicit player intent never overridden.

## What existed before this pass

- `bot()`/`decide()` in `src/simulation.js` — a large hand-tuned policy
  whose difficulty (`rookie`/`normal`/`hard`) is dozens of probability
  constants scattered through the policy body.
- `src/intent-model.js` — bounded Bayesian reads of the opponent built
  from **committed motion only** (controls are never evidence).
- `src/adaptive-personality.js` — personality utility profiles, live
  only inside the offline cadence probe (`src/tactical-probe.js`).
- `src/card-lab.js` + the Fight Lab DO — deterministic CPU-vs-CPU
  measurement on the 6-hour rotation.

The old policy is **not replaced**. It remains the legal-move engine:
every command the new layer emits starts as a command the old policy
produced, from the same legal command set a player can send.

## Architecture

```
player commands ───────────────────────────────► cleanInput ─► sim
CPU seat: bot()/decide() (classic policy, unchanged)
          └─► src/cpu-brain.js (this pass) ─────► cleanInput ─► sim
                 │  personality × difficulty table × delayed reads
                 └─► uses ONLY initiative.js sample() streams
                     (never the outcome RNG, never pending input)
telemetry: finished match ─► src/match-telemetry.js record
          ─► Fight Lab DO aggregate (existing storage, existing cron)
          ─► src/telemetry-analysis.js report + PROPOSED table
          ─► promotion = harness gate + versioned commit (a human act)
LLM (offline/presentation only): src/persona-forge.js prompts +
          template fallbacks; edge/persona-forge.js runs Workers AI
          in the Corner Coach pattern (validated output, cached,
          authored fallback). Generated text never reaches the sim.
```

### The decision layer — `src/cpu-brain.js`

Engaged for CPU seats when `match.options.cpuPolicy !== "classic"`
(createMatch defaults it to `"brain-v1"`, mirroring the `intentPolicy`
precedent; `"classic"` reproduces the pre-pass behaviour exactly, which
is also how the harness A/B-measures the old AI). Never engaged in
training mode, and never on the opt-in Open Rules runner path. Direct
`bot()` callers (tests, tools) still get the classic policy — the brain
is a match-policy layer at the `step()` seam, like the cadence probe.

Per CPU fighter the brain keeps a small plain-data state on the fighter
(`f.cpuBrain`: mood, last issued act, spot bookkeeping). Everything else
is **derived from committed evidence** — the match event log (the
authority's bounded last-24-events window) and physical fighter state —
recomputed per decision, the `adaptiveProfile` pattern. All randomness comes from `sample(m, f, epoch, salt)` streams,
so a replay with the same seed and inputs makes the same choices, and
brain decisions never advance the pin/damage RNG sequence.

Decision flow, only at an **act onset** (the classic policy proposes an
offensive act and the CPU's previously issued command had none — a
committed action is never interrupted or rewritten mid-flight):

1. **Adaptation.** From the delayed event window (below), if the rival
   has repeated one move family and is attacking with it again in
   range, the brain may convert the proposal to a guard + step, with
   probability `adaptationRate × personality.adapt`. Bounded: window
   720 ticks, counts decay, conversion only against a family seen ≥3
   times in the window.
2. **Hesitation (reaction delay).** If the rival's last committed
   action began inside the reaction-delay window, an offensive proposal
   is held to its movement component — the CPU visibly reacts late
   instead of counter-poking instantly. Waived by desperation (below).
3. **Execution error.** With probability `errorRate × personality.
   composure⁻¹`, the proposal becomes a misread: a movement-only step
   at an angle, no act. Errors never become a different damaging act.
4. **Personality tilt.** A proposed punch/kick may swap family with
   probability from the archetype's strike tilt, capped by the tier's
   `tiltCap` (move-pool sophistication). Grapples, throws, covers and
   releases are never tilted — the grip system owns those.
5. **Spots (seeded surprises).** At dramatic moments the brain may
   substitute or permit spectacle, at `spotRate × personality` rates
   with event-derived cooldowns: a showboat taunt while the rival is
   down (movement-only ticks only — it never replaces an attack), an
   environment spot (a `prop` proposal is kept or vetoed by the
   archetype's env propensity; held-piece swings are never held or
   tilted for improvisers), and the comeback gamble — when clearly
   behind late, hesitation and error are waived so the CPU presses with
   better *decisions*, never better numbers.

**Per-match expression (mood).** At first engagement the brain derives
a mood from the match seed: aggression, patience (±2 ticks of delay)
and spot appetite scalars inside the archetype's own ranges. Same
fighter, same archetype, different seed → a measurably different fight;
never outside the personality.

### Personalities — `src/cpu-personalities.js`

The charter's eight archetypes (Brawler, Technician, Powerhouse, High
Flyer, Opportunist, Showman, Defensive Specialist, Unpredictable) plus
an All-rounder default, expressed as data: strike tilt, risk appetite,
env propensity, taunt rate, desperation threshold, patience, composure,
adapt rate. Roster assignments extend the `adaptive-personality.js`
map (pressure→Brawler, technician→Technician, powerhouse→Powerhouse,
aerial→High Flyer, opportunist→Opportunist, counter→Defensive
Specialist, trickster→Unpredictable, balanced→All-rounder).

### Difficulty — `src/cpu-difficulty-table.js`

Difficulty is **data, versioned**: a registry of tables keyed by
version (`cpu-diff-v1` ships with this pass). A match pins its table
version in `match.options.difficultyTable`, records it in telemetry and
replay metadata, and resolves identically forever from seed + pinned
version; an unknown version disables the brain (classic fallback)
rather than guessing. A tier may contain **only** decision parameters:

- `reactionDelayTicks` — how old committed evidence must be before the
  brain may act on it, and the hesitation window.
- `errorRate` — execution-imprecision probability at an act onset.
- `adaptationRate` — how fast in-match adaptation converts reads into
  guards/counters.
- `spotRate` — seeded-spot frequency scalar.
- `tiltCap` — cap on personality tilt probability (move-pool
  sophistication).

`validateDifficultyTable()` rejects any table carrying another key —
damage, health, stamina, odds or stat fields can never enter through
the tuning loop. v1 values mirror the repo's own delay table
(rookie 14 / normal 10 / hard 7 ticks).

## Fairness invariants (testable; enforced by tests + the gate)

- **F1 — No pending-input reading.** The brain's inputs are the match
  event log, intent-model reads and fighter state. It never receives
  the commands object. (Structural: its signature is
  `cpuCommand(m, f, cmd)`.)
- **F2 — Delayed evidence.** Adaptation and hesitation decisions are
  computed from events with `t ≤ tick − reactionDelayTicks` only.
  Test: brain output is invariant when events inside the delay window
  are added or removed.
- **F3 — Decision-only difficulty.** Tier tables contain only the five
  decision parameters above; `validateDifficultyTable` enforces the
  whitelist and ranges. Difficulty never touches damage, health,
  stamina, or resolution odds — those code paths are not modified.
- **F4 — No resolution rubber-banding.** Comeback pressure acts only
  through decision quality (hesitation/error waivers). No outcome,
  damage or pin math reads the score.
- **F5 — Determinism.** Same seed + same inputs + same pinned table
  version ⇒ identical result and event stream. Brain randomness uses
  `sample()` streams only; it never draws the match outcome RNG.
- **F6 — Committed actions are sacred.** The brain intervenes only at
  act onsets and on movement-only ticks (taunt spots). It never
  rewrites, cancels or replaces an action already in flight — the CPU
  analogue of "explicit player intent never overridden."
- **F7 — Legal commands only.** Every emitted command is the classic
  policy's own proposal, that proposal with its act held/swapped
  between punch and kick, a guard, or a taunt — all inside the command
  set `cleanInput` accepts from a player.

## Uniqueness mechanics

Seeded mood per match (above); eight-plus archetypes with distinct
tilts, spot appetites and desperation behaviour; in-match adaptation
that makes the CPU's *second* half differ from its first against a
habitual player; seeded spots (showboat taunts, env improvisations,
comeback gambles) at personality-dependent rates; the 80-piece
environment catalogue reached through env-propensity-gated `prop`
proposals and held-piece swings. The harness measures it: distinct
moves per match, move-sequence uniqueness across matches, env
interaction rate, spot frequency, match-length spread.

## Telemetry — `src/match-telemetry.js`

One record per finished match (`frwf2.match-telemetry`, schema v1),
accumulated incrementally by the host (`observeMatch` after each step,
`finishMatchRecord` at the result) because the authority retains only
the last 24 events:
match seed, rules version, cpu policy, difficulty tier **and pinned
table version**, venue, fighters with archetypes, per-fighter move
attempts/hits/blocks/counters by move id, environment interactions,
landed-hit timeline in 10-second buckets, match length, result
(winner, method), per-fighter repetition stats (top-move share,
longest same-family run — the adaptation-tuning signal), and spot
counts. Aggregate counters by default; **no free-text player data, no
inputs, no identifiers** — the record is built from the event log the
match already keeps. The balance harness uses this same schema. Matching a
schema does not establish the provenance or truth of a client submission.

**Storage and provenance:** the existing Fight Lab DO runs scheduled matches
on its six-hour rotation. Its server-evaluated records now use
`evaluated-telemetry-v1`, `evaluated-telemetry-report-v1` and
`evaluated-telemetry-proposal-v1`. The completed card, aggregate, report and
proposal are saved together in one atomic multi-key storage write. A failed
write cannot leave a completed-card marker that causes a retry to skip its
missing evidence. An empty proposal replaces an earlier proposal when the
current aggregate no longer justifies it. The namespace begins with fresh
scheduled evidence; historical `telemetry`, `telemetry-report` and
`telemetry-proposal` values remain retained for review, but may contain mixed
client and server data and are not silently relabeled as verified.

Public submissions use `submitted-telemetry-v1` and
`submitted-telemetry-report-v1`, atomically written together. They do not enter
the scheduled aggregate or generate CPU proposals. The telemetry API preserves
its `report` and `proposal` fields for scheduled evidence, adds
`source: "scheduled-evaluations"`, and returns client summaries separately under
`submitted` with `source: "unverified-client"`. The normal Fight Lab response
also labels its telemetry source. Reports may be empty until a fresh scheduled
evaluation completes after this change. An already-completed card is retained
without re-counting it: on rollout within a completed cycle, the new aggregate
normally starts at the next six-hour evaluation. That expected reporting gap
does not delete the historical card or mixed aggregate.

The public POST endpoint requires its own origin and JSON, counts actual body
bytes up to 64 KiB, and uses the existing admission ledger for 30 accepted
submissions per rotating source digest per hour. Devices sharing a public IP
share this best-effort submission allowance; it does not affect play. Current rules, difficulty,
roster IDs, archetypes, controls, distinct seat slots, bounded move-key maps and
finite nonnegative integer counters are checked before forwarding. The Durable
Object repeats the byte and schema checks. Only fields used by aggregation are
copied; surplus fields and free text are discarded. Origin and rate checks do
not authenticate a match, which is why client observations remain unverified.
This reuses existing bindings and does not provision a service. Actual storage,
request and inference charges still depend on account usage.

## The refinement loop (offline, gated, reversible)

```
played matches ─► telemetry records ─► aggregate (Fight Lab DO)
   ─► analysis: win rates by tier × archetype, diversity, length,
      repetition — vs the fairness targets
   ─► PROPOSED table (bounded ±10% per parameter per cycle,
      decision parameters only, schema-validated)
   ─► gate: tools/check-difficulty-table.mjs — schema + determinism
      + self-play fairness bands via tools/balance-harness.mjs
   ─► promotion: a versioned commit adding the new table version to
      src/cpu-difficulty-table.js (human act, rollback = revert)
```

Nothing auto-applies. A proposed table that fails the gate stays a
proposal in DO storage, visible in the Fight Lab report, and changes
nothing. Because matches pin their table version, promoting a new
table never rewrites history: old replays keep resolving under the
version they were played with.

## LLM surface (offline / presentation only)

`src/persona-forge.js` builds, from data the game already has:
persona cards for CPU fighters (archetype, traits, style summary,
rivalry hooks) with a prompt for generated colour text and a complete
authored-template fallback; and post-match recaps from a telemetry
record (prompt + template fallback that reads the actual finish,
turning points and spot counts). `edge/persona-forge.js` serves them
in the Corner Coach pattern — Workers AI (`@cf/meta/llama-3.1-8b-
instruct-fast`), strict output validation, DO-storage caching with
TTL, authored fallback when inference is unavailable. The optional-AI helper
races the provider response against a 2.5-second timeout and uses authored
fallback on timeout or failure. Storage work and event-loop/platform delays
can extend total request latency; this is not an end-to-end response guarantee.
Concurrent requests for the same note coalesce. While a provider call remains
unresolved, the same in-memory AI binding instance in that isolate cannot
start another call. A late result cannot overwrite the cached fallback. The
helper does not cancel provider computation or establish an account-wide
concurrency or spending cap. Persona and recap GET requests can write caches
but no longer occupy the Fight Lab queue used by bookings, scheduled work and
telemetry. Corner coaching uses the same helper. Generated text is presentation
only; it is never parsed back into a combat decision.

The targeted regressions are `tests/edge-telemetry.test.js`,
`tests/edge-optional-ai.test.js` and the existing Fight Lab, admission and Corner
Coach tests. Component tests establish these application boundaries; deployed
permissions, actual AI service latency, Durable Object metrics and production
acceptance require separate account and live evidence.

## What this pass deliberately does not do

- No rules-40 epoch bump; no stagger work (held).
- No change to `bot()`/`decide()`, damage, pin, or resolution code.
- No new Cloudflare bindings, D1, KV or R2.
  (If telemetry volume ever outgrows DO storage, Analytics Engine is
  the named next step — a Michael decision, not taken here.)
- No auto-promotion of tuned tables, ever.

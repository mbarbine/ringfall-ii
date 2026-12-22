# Environment + Connected World — power upgrade (Dec 19, 2026)

Michael's directive: "laser focus an FRWF2 power upgrade to Environmental
interaction and connected world." Two workstreams, nothing else. Stagger
was not touched. No rules bump: the repo treats a rules-number change as
an epoch decision requiring a frozen archive manifest for the outgoing
rules, so — following the pattern every recent tranche used — all new
behaviour is gated at the current rules version (39) and every pre-39
path is unchanged (proven by `moveAt` returning `undefined` for env moves
below 39 and by the object-action fallbacks).

## A. Environmental interaction

**Before:** the environmental repertoire was 4 catalogue entries (`prop`,
`prop_throw`, `prop_pickup`, `prop_drop`) against the 80-move family
target — the second-largest hole in the C-1 inventory. Scenery existed as
one-off code: a table `broken` flag, scenery pieces that bend/break on
whip/stagger impacts, and two portable props (chair, bin) with their own
combat path.

**Now:**

- `src/object-families.js` — material data (mass, durability, debris) for
  14 object families: chair, bin, ladder, case, pallet, rail, steps,
  door, speaker, lamp, table, post, apron, wall. A leaf module (no
  imports) so league/environment/moves can all read it without a cycle.
- `src/environment-system.js` — the unified lifecycle. Every venue seeds
  an authoritative piece list from the real set-piece layout plus the
  table plus venue fixtures (ring: 4 posts + 2 apron edges; open venues:
  2 walls + a door; backstage: a second door). Each piece carries
  condition 100 → stage intact (>60) → damaged (1–60) → broken (0).
  `applyEnvironmentImpact` removes condition as a deterministic function
  of force and family durability — same impact tape, same stages, same
  debris, live and in replay. Damaged/broken pieces and fixtures obstruct
  their footprint (`obstructedAt`); intact portable pieces do not.
  `environmentDamageDebt` summarises a match's destruction as one number
  for the connected world, and `createEnvironmentState(venue, { wear })`
  lets a venue start a show pre-damaged by exactly that debt.
  Serialisation is a versioned, sanitised record (`readEnvironment`),
  the season.js pattern.
- `src/environment-moves.js` — 76 new catalogue entries: 9 families × 8
  interactions (sweep, overhead, thrust, hurl, slam, drop, leap, crash)
  plus 4 table specials. **Environmental catalogue: 4 → 80.** Each entry
  has distinct timing/damage/cost/knockback derived from family mass and
  the interaction (the C-1 generated-variant distinctness rule, same as
  the spotbook books). The five presets support six held actions across
  chair and bin. Thrust, drop and leap account for 29 catalog entries
  without an input or impact selector. See the [route evidence](research/combat-atlas/README.md)
  for the distinction between held attacks, gear placement and surface events.
  - held-piece **swings** resolve as the named env move at ≥39
    (punch with a chair starts `env_chair_sweep`, guarded starts
    `env_chair_overhead`); `simulation.js`'s held-gear spend path accepts
    env swing ids at ≥39;
  - held-piece **throws** record `env_<kind>_hurl` and the projectile
    impact resolves with it (damage identical to `prop_throw` by
    construction; the event keeps `move: "prop_throw"` for legacy
    consumers and carries the env id as `moveId` — projectile damage is already differentiated by the
    object system's per-kind mass/speed profiles, and the recorded data
    must equal the damage the authority applies);
  - **landing/scenery finishes** tag their break events with a `moveId` of
    `env_<kind>_crash` / `env_<kind>_slam` at ≥39 (`recordLanding`,
    `breakOnDescent`, `sceneryImpact`) — the events' recorded `move`
    field keeps its legacy value, so existing event consumers and pins
    are untouched.

## B. Connected world

**Before:** career persistence was rated 0.25 — a season remembered a
fighter's per-venue wins, but venues never changed, nothing carried
between shows, and the Showground's gates were a menu.

**Now (`src/world-system.js`, `src/world-store.js`):**

- **Venue graph:** 7 nodes (the five playable venues + Training Hall +
  Federation Cup) with the Showground's walkable edges, symmetric, in two
  regions (fairground / backlot). `venuePath` walks it (BFS).
- **Persistent venue state:** condition, shows, breaks, repairs, closed
  flag. `recordMatchOutcome` is the one writer: a match's environment
  damage debt and broken pieces reduce venue condition; below 35% the
  venue is **wrecked and closes**. `finishWorldFromMatch` is the
  season.js-shaped adapter that folds a finished match object in.
- **Continuity:** a closed venue's bookings `rerouteVenue` to the
  nearest open playable neighbour; `advanceWorld(days)` repairs closed
  venues to a worked-on 70 (not pristine 100 — a repaired venue remembers)
  and lets open venues recover slowly. The next match at a damaged venue
  starts with `createEnvironmentState(venue, { wear })` — outcomes in one
  match visibly change the world the next match happens in.
- **Fighter standing:** reputation, per-venue wins/shows, and a mastery
  unlock at 3 wins in one venue, all recorded in a bounded (80) world
  events feed (breaks, damage, wrecks, repairs, mastery, shows).
- **Persistence:** versioned plain record, sanitised on read like
  `readSeason`; `world-store.js` adapts any `{ get, put }` storage
  (Durable Object storage or localStorage shape) under one key. No new
  storage service is provisioned and no D1 is added.

## Named decisions for Michael

1. **The world's server home.** `world-store.js` is storage-agnostic on
   purpose. Options: client storage beside the season record (zero new
   infrastructure, world is per-player), or a sixth Durable Object
   (shared world, needs a wrangler binding change + a room/ladder-style
   edge surface). Not chosen here.
2. **RingRoom live qualification** is unchanged by this work and still
   owed: the room path has never hosted a real production match (I-5).
   The connected world is designed to fold room results in through
   `finishWorldFromMatch` once a room result carries venue + breakage.
3. **Rules 40.** When an epoch bump is wanted, the env book is the
   natural first citizen of it: every env move already carries
   `since: 39` and the ≥39 gates become ≥40 gates mechanically.
4. **Object AI (W-4)** — CPU fighters choosing env moves tactically —
   remains a separate tranche behind the Phase 6 fairness gates; this
   work gives the CPU the same legal env actions a player has through
   the existing object-action path, nothing privileged.

## Tests

New: `tests/environment-system.test.js` (6), `tests/environment-moves.test.js`
(5), `tests/world-system.test.js` (6) — all pass. Touched-surface suites
(`object-combat`, `object-regressions`, `table`) pass unchanged, including
the projectile damage expectation (86 hp) that pins the hurl decision
above. The .glb rig tests cannot run in this environment (fixtures absent
from the text mirror) and remain Mac-proof items, as before.

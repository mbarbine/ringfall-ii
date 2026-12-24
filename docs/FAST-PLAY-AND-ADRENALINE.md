# Fast match entry and adrenaline

Michael authorized this scoped addition on December 24, 2026 after PR #129 merged: simplify the landing page while keeping every game option, use the two supplied royal portraits, and add a tunable once-per-match adrenaline boost. The existing engineering and release gates remain in effect. See the [batch receipt](evidence/fast-play-adrenaline-2026-12-24.md) for actual verification and delivery status.

## Entering a match

**Play now** starts a normal local singles match in FRWF Arena with the selected pair. The compact pairing shows the current wrestlers above the two main buttons. Background preparation still warms their existing original models without creating a WebGL renderer on the landing page.

**Play with friends** opens one menu with Create room and Join room. Hosts can choose two-player singles or four-player Tornado Tag. Join accepts the complete room code or an invitation from the same game site; Enter submits it. Existing direct `?room=` invitations retain priority. The host's current wrestlers, venue and match rules remain available through **Choose wrestlers & match options**.

The rest of the desk uses native expandable sections:

- **Customize match:** all 12 modes, wrestler/custom selections, five venues, six rule choices, difficulty, style, training drills, daily/featured challenges and saved matchups.
- **Practice:** the existing first-exchange, counter, throw, mat-defense, Open Gym and Open Mat Practice routes.
- **More ways to play:** Wild Card, Open Rules Exhibition, Royal block party and Film room.
- **Install & play offline:** installation and offline maintenance. Errors, pending invitations and update/recovery work reveal this section automatically.

Direct setup links and saved `#booking=` links open their containing section. Closing a section does not discard a selection. The initial choices and their click paths do not change resolution, rendering detail, crowd, animation or game options.

## Supplied King and Queen photographs

The compact pairing and expanded wrestler cards use the owner's supplied photograph bytes. Their provenance, source names, dimensions and SHA-256 digests are recorded in [the portrait manifest](../public/portraits/royal-sources.json). The King's AVIF and Queen's PNG are retained in their original formats. Existing portraits remain in the repository.

Portrait metadata is separate from the established six-field royal wrestler design, so appearance references do not change recorded character identity, stats, motion or room compatibility. This pass updates selection portraits; it does not claim a newly scanned or photo-derived three-dimensional face.

## Adrenaline rules

A living, non-eliminated wrestler becomes eligible when all three conditions are true:

| Condition | Default |
|---|---|
| The wrestler's total health | 25% or less, inclusive |
| The wrestler's fatigue | 75% or more, inclusive |
| At least one living opposing wrestler's health | 50% or more, inclusive |

Fatigue is measured against that wrestler's own full stamina capacity: `100 × (1 − current stamina / capacity)`. The opponent's fatigue is irrelevant. Teammates cannot supply the opposing-health condition in Tornado Tag, and eliminated wrestlers cannot qualify either side.

The match selects a seeded random delay between zero and two seconds of eligible simulation time. The delay advances only while someone satisfies the conditions, and every condition is checked again at activation. If several wrestlers qualify, a separate seeded selection chooses one. **The entire match has one activation allowance**, shared by all wrestlers and all scored falls. A fresh rematch receives a fresh allowance. A match that never meets the conditions has no boost.

Once activated, the wrestler has **10 seconds of fatigue immunity**, exactly 600 ticks at the fixed 60 Hz authority. Existing action readiness, movement, guard, grapples, carries, CPU decisions and stamina deductions see full effective reserve during that interval. The underlying reserve is preserved and restored at expiry, so the boost does not permanently refill stamina. Health damage, physical injury, interruption and knockdowns still apply. A legitimate between-falls full recovery still restores normal reserve without granting another boost.

The countdown follows match ticks. Local pause pauses it. Ending the match or eliminating the recipient ends the effect. A steady **Adrenaline · Ns** badge identifies the recipient and remaining time; the stamina meter also describes the immunity. Existing optional captions can report the earned activation. There is no added flash, camera effect or sound.

## Tuning

Open **Controls → Adrenaline boost · match rules**. Changes persist in the browser and apply when booking a new local match or private room. Rematches and saved matchups retain their booked settings. Ranked bookings receive server-owned defaults. Scripted training, Open Gym/Open Rules practice, built-in Film room scenes and historical recordings retain their existing behavior.

| Setting | Default | Allowed range |
|---|---:|---:|
| Enabled | On | On / Off |
| Fatigue immunity | 10 seconds | 1–30 seconds |
| Wrestler health at or below | 25% | 1–100% |
| Wrestler fatigue at or above | 75% | 1–100% |
| Opponent health at or above | 50% | 1–100% |
| Maximum eligible random wait | 2 seconds | 0–5 seconds |

Setting the wait to zero activates on the next eligible authority tick. **Restore adrenaline defaults** restores all six settings. Disabling the feature preserves ordinary stamina behavior for the next new booking.

## Authority, rooms and recordings

The match card explicitly records version-one `adrenaline` tuning. Unmarked historical cards remain unmarked; current menu preferences are not injected into replays, replay branches or older saved matchups. Shared matchup links keep the complete normalized tuning. The separate seeded draw does not consume the existing combat random stream.

The server owns activation in private and ranked rooms. Private host settings are normalized at both the public request and durable booking boundaries. Guests receive the same earned activation, recipient and simulation interval. Full and compact frames expose only the public activation record; the pending draw and preserved fatigue are omitted. The existing compact player-row layout remains unchanged.

The internal match record carries the original reserve through JSON and structured-clone checkpoints. The authority restores its effective-reserve adapter before the next simulation step and removes it at expiry. This is portable authority-state continuation, not a claim that public snapshots contain a resumable authority checkpoint: public frames deliberately omit the preserved reserve and pending draw. Highlight seeking and sparse room interpolation use the public activation interval, including crossings of the ring boundary and early match/recipient termination.

Room persistence has a separate boundary. A same-isolate reconnect resumes the existing live match and its booked tuning. The Durable Object stores the booking and a started marker; it does not persist and restore the complete active match. If an isolate loses that live state after the match starts, the existing interruption path returns `410 room-interrupted` and requires a new room. JSON/structured-clone continuation tests do not qualify restoration after a Durable Object restart.

## Reproduction and evidence

Focused authority and routing checks are in `tests/adrenaline.test.js`, `tests/adrenaline-entrypoints.test.js`, `tests/adrenaline-room.test.js`, `tests/seed-book.test.js` and `tests/quick-match.test.js`. They cover eligibility and once-per-match behavior, consumed-allowance reset on a fresh rematch, active full/compact-frame privacy, sampled activation and expiry, highlight seeking and portable checkpoint continuation. The actual Worker integration script contains separate assertions for private host tuning in two- and four-player starts, unused activation records, same-isolate reconnect, new ranked defaults and retained tuning plus a fresh unused allowance after unanimous rematch. That network scenario does not first consume the boost or reconnect during an active boost. Browser checks live in `tests/browser/landing.spec.js` and `tests/browser/adrenaline.spec.js`; the batch receipt identifies which cases ran and their results.

The ordinary-input fixture `tests/fixtures/adrenaline-recording.json` starts Chad and Dale at their normal health and stamina, seed 1, brawl rules and default adrenaline tuning. It records normal movement, Jump and Get up commands against the ordinary CPU. It does not edit health or stamina. The resulting boost begins at tick 2270 with approximately 23.45 health and zero reserve, while the opponent still has 100 health. The effect expires at tick 2870. The fixture includes provenance and the complete command changes for deterministic replay.

Component, room, browser, visual, physical-device and production results are separate. This guide describes the implemented contract; the linked batch receipt records which checks actually ran and any failures or remaining gates.

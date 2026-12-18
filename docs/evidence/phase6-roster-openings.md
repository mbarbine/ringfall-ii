# Phase 6: Roster opening audit

Run from the repository on Node 24:

```sh
node --test tests/fight-lab-roster-openings.test.js
node tools/fight-lab-roster-openings.mjs --verify-determinism > roster-openings.json
```

This offline, read-only diagnostic uses the real current-rules simulation with
both CPU seats on the default spectator strategy and normal difficulty. It
observes the first 12 simulation seconds. Six fixed scenarios cross two anchor
opponents (Dale, Nova) with Dome, Underground, and Backstage, at distinct seeds.
Each wrestler takes both seats. Anchor self-matches are excluded in both
orientations; Dale and Nova have only half the exposure and are not included in
the common-fixture between-wrestler comparisons.

The report gives per-fixture openings, first recognized action, first landed
contact with a named move, empty-action/contact counts, and per-wrestler action-type mix.
These counts are actor-attributed event types (using outcome attacker or plain-event
slot), which may include unsuccessful attempts,
not controller commands or different fighter animations. The reported contact
mean excludes no-contact rows; use its missing count alongside it. `seatDistance`
is the total variation distance between the two seat action mixes (0 means
identical proportions, 1 means none overlap); cross-roster comparisons use the
same metric, pooled across both seats and only equally exposed wrestlers.
`null` means one side had no recorded actions and is not evidence of sameness.
Slot-salted CPU randomness changes with the seat, so seat distance is a
sensitivity check, not an estimate of a causal seat or venue effect.

The diagnostic doesn't certify subjective fighting personality, fairness,
human controls, full-match variety, or legacy replay parity. The cohort is small,
opponent coverage is limited, and scene and format vary together. Similar
profiles are leads for gameplay review, not a reason to tune against this
cohort. Keep the existing cadence candidates held under their separate gates;
this tool doesn't change, activate, or publish a gameplay policy.

# A-series evidence — locomotion batch 1

**Tranche:** A-series first batch (locomotion family build-out, per the
A-2a clip inventory §5) · **Date:** Dec 18, 2026

## What landed

`src/locomotion-profiles.js` — **120 catalogued procedural clips** under
the A-2a counting standard (a discrete, named, deterministic parameter
set consumed by the pose layer):

| Family | Profiles | Notes |
| --- | ---: | --- |
| gait | 16 | 8 gaits × fresh/tired; parameter sets restate the authored gaits in `motion.js` |
| sprint | 16 | directional sprinting context |
| start | 16 | acceleration from rest |
| stop | 16 | deceleration / settle to rest |
| turn | 16 | pivot and direction change |
| backpedal | 16 | retreating locomotion |
| lateral | 16 | side-stepping |
| stance | 8 | stance transitions, fresh only |
| **Total** | **120** | catalogued: 290 → **410**; approved remains 0 (A-1 has not run) |

Each profile carries a complete set — stride length, lift, bounce, sway,
duty shift — in the `variations.js` table idiom, with ids of the form
`locomotion/<family>/<gait>[_tired]`.

## Consumption — what is wired and what is not

- **Wired:** `movement()` in `src/motion.js` selects the profile for the
  context it is in — `sprint` at speed ≥ 3, otherwise `gait`, in the
  tired variant once hp is at most half — and takes lift, bounce, sway
  and the duty shift from it. `gaitProfile` keeps the phase clock,
  stride length and duty base. This is a presentation-layer change
  only: `movement()` is pose code, no simulation module reads the
  catalog, and no outcome can change because a profile exists. One
  known simplification: profile lift/bounce are absolute per gait,
  where `gaitProfile`'s formula scaled lift by fighter height; the
  height term is A-2b/A-4 follow-up, recorded here rather than hidden.
- **Not yet consumed:** the start, stop, turn, backpedal, lateral and
  stance families are catalogued with their parameter sets complete;
  their consumers (drive-pose / ensemble transition paths) are later
  wiring work. They are counted as catalogued, not as consumed, and
  this record does not claim otherwise.

## Status

Written and landed Dec 18, 2026 under Michael's blanket approval of the
production-pass build scope and his instruction to skip testing for
this push sequence; no suite or gate run is claimed for this batch.
Qualification against the A-1 reference standard remains future work —
the approval count is unchanged at 0, and the catalogued count is the
only number this batch moves.

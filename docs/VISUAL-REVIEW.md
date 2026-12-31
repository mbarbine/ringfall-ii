# Visual quality review and picture library

[Replay feedback and retest procedure](REPLAY-FEEDBACK.md) · [Flagged moves and grapples](evidence/replay-feedback.csv) · December 31 candidate. Player observations and measured results remain separate.

[Browse and export HTML reviews](evidence/reviews/README.md) covering strikes, defense, grapples, ringside and wrestler presentation.

Existing repository images illustrate review workflow, not a fresh game capture or 1.0 proof.

| Earlier archived frame | Subsequent archived frame |
|---|---|
| ![Before review reference](evidence/rendered/before.jpg) | ![After review reference](evidence/rendered/after.jpg) |

*Existing before/after filenames; consult [contact review](evidence/contact-review.md) for provenance and boundaries. No new measurements or screenshots created by this docs pass.*

![Existing exhibition screenshot](media/exhibition.jpg)

| Review station | Purpose |
|---|---|
| [Index](evidence/index.html), [quality viewer](evidence/quality.html), [CSV](evidence/move-quality.csv) | Per-move register and review |
| [Grapples](evidence/FRWF2-Grapples.html), [Roster](evidence/roster.html) | Grip, lift, release, size mismatches |
| [Corner aerials](evidence/aerial.html), [test notes](evidence/aerial-review.md) | Keyboard runs, before and after, two rigs, three cameras and motion at 60 ticks per second |
| [Corners](evidence/FRWF2-Corners.html), [Top rope](evidence/FRWF2-Top-Rope.html) | Approach, post, launch and recovery |
| [Mounts](evidence/FRWF2-Mounts.html), [Covers](evidence/FRWF2-Covers.html) | Ground, pin and escape |
| [Move atlas](evidence/FRWF2-Move-Atlas.html), [Roster atlas](evidence/FRWF2-Roster-Atlas.html) | Joint diagram, staged/CPU evidence |
| [Ground review](evidence/ground-review.md), [contact review](evidence/contact-review.md) | Explicit sample scope and residuals |

Open HTML from full extracted checkout with companion rendered data; GitHub may display source. [Archived powerbomb video](media/dome-powerbomb.mp4) and [exhibition video](media/exhibition.mp4) are existing media. Raw Playwright capture/trace stays local; curated originals with provenance may enter evidence library.

## Review rubric

The [referee, crowd and signage review](evidence/arena-life-2026-12-21.md) adds actual native-bout stills, silent frame sequences, matched baseline cameras and ordinary-input journeys to the saved visual review package. Its page labels compact/full crowd density separately from motion and records native versus post-result presentation ticks.

- Normal-speed actual play first: input continuity, no frozen pose, unnatural loop, snap or obstruction.
- Then multi-angle phase review: approach, anticipation, grip/load, contact/release, receiver recoil/fall, recovery. Inspect both performers.
- Geometry: final bone positions relative to body, boot plant, slide, palm grip, floor clearance and head, mesh/cloth/hair/props. Solver residual not skin contact proof.
- Physically coherent weight, mismatched sizes, directional falls, no teleport or forced fall after every kick.
- Presentation: resolved event camera/light/audio/haptic, crowd visibility, blood/reduced motion and quality settings.
- Creative: matched original FRWF footage, normal speed and close-up, identity/anatomy/material/lighting/lens; documented reviewers and failures.

Record SHA, input/route/seat/venue/seed, tick/pressId/actionInstance, device/backend/preset, outcome and review. Separate staged/CPU/proxy/authority/browser/device evidence; no picture-only pass. [Capture guide](FRWF-CAPTURE-PRODUCTION.md), [testing](TESTING.md), [coverage](GAMEPLAY-COVERAGE.md).

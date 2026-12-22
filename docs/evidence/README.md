# Evidence library

[Strike geometry, paired falls and climbing](paired-physics.md) covers the full roster sweeps, the two-wrestler barricade fall, continuous garment contact, touring cases and lighting tower.

[Mesh climbing, rigid bodies and cloth](mesh-physics.md) includes controls, reproducible geometry checks and the 383-pose comparison, plus half-tick and two-wrestler table checks.

[HTML review archive](reviews/README.md) · Offline combat films, character studies, motion atlases and standalone export instructions.

[Turkey Dome equipment, chair escape and dive recovery](turkey-dome.md) covers both attackers, the held-object controls, replay checks and clothing measurements.

[Cloth contact in deep holds](cloth-contact.md) compares 383 posed frames, including rear holds, powerbomb pickups and two different slam pairings.

[Arena polish](arena-polish-2026-12-22.md) records the current referee, crowd-count and signage corrections, native/GLB regressions, matched views and ordinary-input browser checks.

[Match desk recovery and Kinetic timing](kinetic-timing.md) covers static asset delivery, missed grabs, stamina, counterplay, rope sampling and two paired motions.

[Ringwear in motion](ringwear.md) compares fitted clothing across 23 wrestlers, slow-motion kicks, paired slams and the Turkey Dome finish.

[Kinetic pickups and portrait camera](kinetic-pickups.md) shows the paired releases, the phone landing fix and the crowd rendering measurements.

[Wrestler expressions from the bell to the finish](face-performance.md) covers opening comparisons, 1,000 facial studies, seeded rematches and the FRWF1 archive.

[Visual index](index.html) · [Signature finishers](signatures.html) · [Aerial landings](landings.html) · [Impact methods and gaps](impact-review.md) · [Mounted combat](ride.html) · [Rope exchanges](ropes.html) · [Rope and mount methods](rope-review.md) · [Rear releases](rear.html) · [Rear methods](rear-review.md) · [Inside the grip](clinch.html) · [Clinch methods](clinch-review.md) · [Throw and collision review](continuity.html) · [Continuity methods](continuity-review.md) · [Reversals and combos](exchange.html) · [Exchange methods](exchange-review.md) · [Running and flight](flight.html) · [Flight methods](flight-review.md) · [Quality viewer](quality.html) · [Move quality CSV](move-quality.csv) · [Corner films](aerial.html) · [Aerial review](aerial-review.md) · [Ground review](ground-review.md) · [Contact review](contact-review.md) · [Roster move audit](roster-move-audit.md) · [Roster atlas](roster-atlas.md).

Open from full extracted checkout with companion rendered data. [Visual review guide](../VISUAL-REVIEW.md) includes existing pictures and acceptance rubric. Historical results retain SHA, environment and scope; [0.5.1 validation](0.5.1-validation.md) is not current release signoff. [Original gates](unleashed-gates.json) cover 0–10; [testing](../TESTING.md) and [qualification](../UNLEASHED-QUALIFICATION.md) explain extension. Do not convert staged, CPU, selector or proxy evidence into actual rendered/input acceptance. Raw traces/screenshots local; curated media only with provenance. [Current gaps](../CURRENT-STATE.md).

## Historical authority diagnostic

[Rules 15, seed 17 capture](authority-snapshots/dump-15-17.json) was moved byte-for-byte from the repository-root `dump-15-17.json` at source revision `ac4f6b912b72eb7d24ac55abf919e3eeff970f1e`. It remains a historical debugging artifact, not an approved baseline or a current passing result. The [diagnostic tool](../../tools/dump-rules-state.mjs) now writes new snapshots under ignored `test-results/authority-snapshots/`; the existing assertion fixtures remain unchanged.

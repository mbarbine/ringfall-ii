# Prevent auto-repeat from reacquiring standard arena input — December 27, 2026

Base 66ee88c6788ccac3c02609ed4fe83eae9f103ceb. Preserve the independently integrated [standard arena input ownership fix](standard-input-ownership-2026-12-27.md), all existing test wiring, and concurrent AI holdout/replay work. Verified eleven source, test and adapter pins against the complete nontruncated base Git tree.

## Defect and fix

A consumed keydown or input reset can leave no admitted keyboard hold. The original candidate rejected repeated strike edges but still added a repeat-only notification to the held set. Movement, Run and Guard could therefore reappear without a fresh physical press. Reject repeat notifications when the key has no admitted hold; retain ordinary repeats of an already owned hold, releases, accessible button activation and new deliberate presses. No rules, authority, timing, physics, visual, or wire-protocol changes.

## Executed validation

Actual Node 24.11.1 fixture execution. The original pre-ownership source failed nine of 584 cases (575 pass). The previous candidate passed eight of the expanded ten ownership regressions; both newly added repeat-ownership tests failed. Final combined run and independent repeat each passed 584/584, zero skips and cancellations. The ten-case file is already in test:controls; no script overwrite.

Exact tested source 49471aa1b9b5d0b2145b242c39312e54189f3d65, test ca991a8979a09a3518df16e6b94a09abe3948835. Prior candidate source c2841743eb9b92c1248a4f2b7ea15be8f79a2659, prior regression file 485228f24aa93d901b0bb0c8a3b14e093cae4580. Local private FRWF2-Standard-Input-Ownership-Reconciled-Evidence.zip: 60901 bytes, SHA-256 3cca9f19bcda1ff0ae42c8b28ffcd0633ada1a7919914f78b8deb613869db94e, 17 files plus manifest; all member hashes verified.

Boundary: exact input, reservation receipt, thumbstick and existing repository test files, controlled DOM/gamepad fixtures, exact queue helper excerpts, pinned currentRules=39 and haptic adapter. Not a full checkout, real browser/game authority or physical device acceptance. Source integration under owner approval, no independent production promotion. Infrastructure operational work remains deferred; no provider setting changes or explicit deployment command. Full gameplay and F00–F10 acceptance remain required. Revert this isolated change if necessary.

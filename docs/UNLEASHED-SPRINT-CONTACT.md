# Unleashed — sprint access, actual GPU contact feedback and input trace

Base `a2990c9a383632ee2f6291357d3f49998f4c73ed` includes merged PR #62. Local singles: deliberate forward Run + Punch/Kick can request the existing rush routes after nine sprint ticks without an artificial 18-tick upper limit. Neutral stick with confirmed forward facing also qualifies; retreat, lateral direction, defense, recent guard-return timing, invalid routes and unavailable stamina retain ordinary commands. Running jump + deliberate forward Run attack may access the existing aerial rush route. No changes to ranked authority, damage, contact volumes or replay schema.

GPU arena: replace the benchmark-only artificial periodic deck impulse with the actual match event timeline. Add a bounded stock-material instanced contact-effects pool (144 instances maximum) using observed hit/block events, approximate posed victim landmarks and deterministic trajectories. No effects for misses, blood-disabled red particles or reduced-motion capture. This is a first stock-material effects implementation, not production effects parity.

Main game input readout displays the original physical button and locally translated command when they differ. GPU diagnostics preserve physical versus sent controls and join actual receipts by press ID, with explicit unconfirmed state; a started receipt is not proof of a hit. No invented event-to-press attribution.

Run `node --test tests/simple-combat-rope.test.js tests/gpu-impact-samples.test.js`, the match-stepper suite, full browser build and hardware tests. Pure routing and particle/trace checks executed while authoring; actual shader compile, visual feedback, hits and browser tests remain unverified. R2 remote provisioning and the wider Unleashed scope remain open.

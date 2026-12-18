# Mobile steering: short-touch qualification

Rules 39 already preserve an isolated short keyboard direction between simulation samples. This change extends that to a brief, normally released thumbstick gesture only if no sample already saw it. A gesture at most 95 ms long can produce one steering sample; the control paints neutral immediately on release. The pending sample also expires after 95 ms. Neither timeout mandates another tick. Live steering, Guard, and deliberate move inputs take precedence. A canceled, already sampled, inactive, or long drag does not add another step. Mouse, gamepad, replay formats, and combat authority are unchanged.

## Checks

- Run `node --test tests/touch-flick.test.js tests/thumbstick-release.test.js tests/pointer-input.test.js`. The test exercises the same bound input handlers with deliberate capture failure and ensures the next sample is always neutral once used or canceled.
- On a physical phone, open a training match. Tap the right rim and lift quickly; watch for exactly one small adjustment. Hold and then release the rim, switch orientation, and cancel with a browser gesture. None should continue movement. Try a quick left tap while holding Guard or tapping Kick; deliberately held input must win. Repeat using a second finger and with the browser dock visible.
- Keep this separate from hardware latency qualification. The gesture window is a correctness bound, not a physical latency measurement.

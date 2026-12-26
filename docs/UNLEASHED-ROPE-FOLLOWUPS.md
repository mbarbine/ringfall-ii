# Unleashed: ring transitions back into combat

In current-rule local singles, tap Punch, Kick, Headbutt or Grab in the final ten
ticks of ring entry or exit to act on the first ready tick. The opponent
must still be on the destination floor. Deliberate Punch/Kick/Headbutt edges retain
FIFO order through the crossing and hand off one per normal authority tick,
including a fresh ordinary strike on the first ready tick. The local tail is
bounded to ten; overflow receives an explicit local refusal. Guard, pause,
focus loss, changed target, invalid posture/motion or a contextual override
closes the affected reservation. Ordinary strikes also retain the original
target posture classification before the first ready tick; a standing target
fall or a grounded target rising cancels the old edge without blocking a fresh
legal input. The HUD shows the next queued action. Only
dispatched commands get recorded; combat authority and older tapes do not
use the local reservation.

The rear German suplex also keeps both hands at the waist as the
throw begins, then releases the lead and trailing hand separately.
This changes the pose fitter, not impact, damage or release timing.

`node --test tests/{local-rope-followup,rear-german-waist}.test.js`
covers entering and exiting all four sides in both seats, real
Punch/Kick/Grab outcomes, cancellation, and parity with direct input
at the ready tick. The throw check uses the actual game sequence
with synthetic hand rigs. Native rigs, live touch and production
delivery are not part of this verification.

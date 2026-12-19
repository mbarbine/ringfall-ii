# Unleashed: ring transitions back into combat

In current-rule local singles, tap Punch, Kick or Grab in the final ten
ticks of ring entry or exit to act on the first ready tick. The opponent
must still be on the destination floor. Guard, pause, focus loss, a
changed target or a newer action cancels the reservation. The HUD shows
the queued action. Only the ordinary dispatched command gets recorded;
combat authority and older tapes do not use the local reservation.

The rear German suplex also keeps both hands at the waist as the
throw begins, then releases the lead and trailing hand separately.
This changes the pose fitter, not impact, damage or release timing.

`node --test tests/{local-rope-followup,rear-german-waist}.test.js`
covers entering and exiting all four sides in both seats, real
Punch/Kick/Grab outcomes, cancellation, and parity with direct input
at the ready tick. The throw check uses the actual game sequence
with synthetic hand rigs. Native rigs, live touch and production
delivery are not part of this verification.

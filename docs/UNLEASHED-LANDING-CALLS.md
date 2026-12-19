# Unleashed: landing calls and rope release

In local singles, a close throw now previews four landing calls: Leg Drop,
Mount, Plunge and Senton. The pad appears on the compact touch layout as
well as the expanded layout. You can select a follow-up up to 30 ticks before
landing; early choices are held locally until the existing 15-tick
command window. The chosen button stays lit. Guard, pause, loss of focus
or a new action clears an early reservation. Unaffordable
calls disappear, and the menu is withheld if the current predicted endpoint
is out of ground-move reach. This is a preview, not a guarantee of contact:
the existing match checks revalidate the real landing. No recorded or
online command changed.

Ring entry and exit now end the lead hand's brace earlier than the trailing
hand's, with separate return curves. This is render-only and leaves the
existing crossing path/timing in charge.

Run `node --test tests/{landing-call-pad,rope-arm-release}.test.js`.
The pad fixture exercises its actual resolver and the simulator: all four
calls start once and land in both seats, whether selected early or within
the standard window. A direct-at-window rehearsal and an early reservation
produce identical authoritative frames. Guard cancels a reservation.
The crossing fixture exercises both edges and entry/exit against the
actual crossing clock. Browser layout, physical controls and full-roster
renders have not been qualified.


## Senton recovery

On a confirmed landing, the lead hand plants first, then the other hand.
Boot support follows, then releases into the stand. An evade or older rule
revision retains its original recovery. The support timing test uses the
actual match simulation in both seats, including timed evades; it does not
qualify skinned-rig placement or browser performance.

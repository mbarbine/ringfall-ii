# Unleashed: landing calls and rope release

In local singles, a close throw now previews four landing calls: Leg Drop,
Mount, Plunge and Senton. The pad appears on the compact touch layout as
well as the expanded layout. It previews before the existing 15-tick
command window and lights the queued choice. Guard cancels. Unaffordable
calls disappear, and the menu is withheld if the current predicted endpoint
is out of ground-move reach. This is a preview, not a guarantee of contact:
the existing match checks revalidate the real landing. No recorded or
online command changed.

Ring entry and exit now end the lead hand's brace earlier than the trailing
hand's, with separate return curves. This is render-only and leaves the
existing crossing path/timing in charge.

Run `node --test tests/{landing-call-pad,rope-arm-release}.test.js`.
The pad fixture exercises its actual resolver and the simulator: all four
calls start once and land in both seats, and Guard cancels a reservation.
The crossing fixture exercises both edges and entry/exit against the
actual crossing clock. Browser layout, physical controls and full-roster
renders have not been qualified.

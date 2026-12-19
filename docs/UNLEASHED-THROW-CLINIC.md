# Unleashed: Throw Clinic

Open **Practice throws** on the Ringfall desk, select **Throw clinic** in
the Gym dropdown, or use `?gym=throw-clinic`. The lesson teaches a front
throw, gives the partner time to stand, and then teaches switching behind
for a German suplex. It earns progress only when the actual match records
your tie-up or throw landing; a move that merely starts is not enough.
A different rear throw leaves the German checkpoint incomplete.

The practice partner only uses normal movement to close the distance
between attempts. The lesson changes no combat rules and uses the existing
local Gym lifecycle: Reset starts fresh, no progression or replay is saved,
and Quick match is available after completion.

Run `node --test tests/throw-clinic.test.js` for the two real throw paths,
the wrong-release and missed-Grab checks, and the no-authority-write check.
This does not certify physical input, browser layout or production.

## Frog Splash contact

A confirmed Frog Splash from the top rope now fits toward the receiver's
posed chest and pelvis instead of relying only on the diver's own fixed
cushion. The correction is bounded, keeps the head clear of the floor, and
fades if the receiver starts getting up. Misses, standing targets and legacy
rules do not use the fitter. It does not move the receiver or the match state.

`node --test tests/frog-splash-fit.test.js` uses real hit events from both
seats and synthetic rigs, including the miss and recovery exclusions. Native
rigs, live device controls and production rollout remain unverified.

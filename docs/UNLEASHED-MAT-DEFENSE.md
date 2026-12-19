# Unleashed: Mat Defense Clinic and low-kick checks

Choose **Practice mat defense** on the desk, select **Mat defense** in the
Gym dropdown, or open `?gym=mat-defense`. You play the grounded wrestler:
roll clear of the elbow drop, guard the mount, then keep Guard held and tap
Grab during the bridge opening. The clinic does not finish until you regain
your feet. Missing the opening returns you to another mount-defense attempt.

The partner uses existing move inputs, and the clinic observes existing mat
outcomes. It neither changes match rules nor saves wins or replays.

A correctly checked low kick now aims its rendered contact along the raised
shin between the knee and ankle, rather than at the knee joint itself.
The adjustment is current-rules presentation only; it does not change the
block outcome or the unguarded and historical contact paths.

`node --test tests/{mat-defense-clinic,checked-shin-target}.test.js` checks
the full drill, genuine failed and repeated attempts, and the shin target
on synthetic segments after actual game blocks in both seats. Browser
layout, roster rendering and live rollout are not covered by these checks.

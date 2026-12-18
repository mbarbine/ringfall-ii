# Strike, ground contact, and defensive read

This increment builds on the Powerbomb and cinematic replay pass. All additions consume observed match state or confirmed events. They do not change hit reach, AI, damage, input priority, match clocks, packets, or replay authority.

- **Punch vs. Kick:** standing Punch uses a compact, brighter contact pop; Kick sweeps laterally and stays readable longer. The single contact sprite and existing spray cap are reused. Already-marked strong hits get a brief, bounded size accent, not artificial blood for a miss, guard, or unmarked hit. Blood-off, reduced motion, graphics tiers and historical presentations keep their controls.
- **On the mat:** Jumping Leg Drop's visual contact settles toward the torso on a hit or the shielding forearm height on a block. A timed evade keeps the normal miss. No opponent root or hitbox is moved. The ankle floor and two segment lengths stay constrained.
- **Running opponents:** the local coach distinguishes closing, crossing, escaping, and catching a fleeing runner using observed position and velocity. It suppresses advice when the path is obstructed or a more urgent guard, combo, or hold cue is active. Punch and Kick remain explicit commands. There is no prediction of hidden input or hit confirmation.
- **Guard and reversal:** gamepad effects distinguish actual clean strikes, a block, a timed parry, a reversal, and a heavy landing. Only one fresh contact involving the local seat is selected per draw. Reversals have a short cloth/grip sound rather than a landing thud. Misses, unrelated wrestlers, replay and reduced motion do not trigger new rumble.

## Checks and limits

- Browser/SwiftShader contact fixture at gameplay framing: the Punch contact was brighter/compact and Kick was wider and still visible on the tested late tick. Plain misses and reduced FX were dark. Strong marked droplet bounds were checked in Three.js; the native sprite measurement is not the droplet test.
- An actual rules-39 grounded Kick produced separate hit, held-Guard block, and timed-Dodge evade outcomes. A real Three.js two-bone fixture used production IK: bounded render correction, both leg lengths, floor clearance, and no state mutation. This is not an actual character-rig beauty or clipping pass.
- Eight rules-39 fixtures drove normal keyboard Punch and Kick against a running opponent. Both attacks landed against a closing runner from either seat and missed against a fleeing runner out of reach. Separate cue tests cover obstructions and movement classifications. Sound and controller-envelope tests check selection and bounds; native OfflineAudioContext checks levels and mute. Physical controller feel and a full native-GPU match are still open.
- The [charter gate inventory](UNLEASHED-QUALIFICATION.md) remains authoritative for broader phase signoff. This is a combat-feel increment, not a completion receipt for phases 0–10.

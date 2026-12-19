# Open Rules Exhibition

Choose **Open Rules Exhibition** from the match desk, or select it in the Gym. It starts a local singles match with the fighters and venue selected at the desk. It is deliberately separate from Quick Match, shared rooms, and published Exhibition tapes.

Mount a downed opponent with **Guard + Punch**. While on top, choose head and body strikes or Smack, use Grab to apply or release the game's stylized hold, or Dodge to dismount. Timing and stamina still matter. From underneath, Guard absorbs a strike, and Grab or Dodge can escape when the cue shows an opening. The normal opponent CPU still drives unmounted combat; a gated mount policy lets it continue fighting rather than sit on top indefinitely.

No wins, unlocks, bookings, or replay tapes are saved. Finish offers **Rematch** or **Match desk**. A fresh match object must explicitly opt in; saved or reconstructed snapshots cannot turn it on. The ordinary match entry, archives, and rules number remain unchanged.

The browser test covers entry, two fighters, exit and unchanged desk records. A complete-asset rendered run and physical controllers are separate release checks.

## Mounted elbow (local only)
After the open mount settles, use the Elbow move card or existing Slam control. A distinct body attack (mat_elbow): eight stamina, ten-tick wind-up and 21-tick cadence. Guard absorbs the strike and defender escape/reversal windows remain. Folded-arm presentation and a distinct receiver recoil. Only opt-in practice and Open Rules runners execute it. Ordinary rooms and tapes do not activate it. Full match-step, actual rig and production qualification are outstanding.

Focused validation: 2 test functions and 27 assertions passed in isolated JavaScript against the module and test bodies with an injected assertion harness. Full Node integration fixture `tests/open-mat-elbow.test.js` is authored but NOT RUN. No rendered rig test or deployment receipt.

## Mounted headbutt and CPU heavy attacks (local only)
The Headbutt control and fourth open-mount card now request mat_headbutt. Nine stamina, 12-tick anticipation, 24-tick cadence, base damage 11. Both hands brace during the authored upper-body motion, with separate confirmed head-contact recoil. The ordinary Dodge control remains the dismount route. Local CPU power wrestlers can vary their second unblocked mounted beat with elbow or headbutt instead of always alternating punches/body hooks. No change to ordinary recorded/room matches, existing guarded beats, or first attack policy. The pose is an authored candidate, not a measured brow-to-target fit.

Focused evidence: 5 test functions / 61 assertions passed in isolated JS (headbutt, previous elbow regression, CPU selection), using injected test/assert functions. Full match-step headbutt fixture authored, not run. Real rig, browser and full release qualification remain open.

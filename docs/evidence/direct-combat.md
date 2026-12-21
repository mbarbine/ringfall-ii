# FRWF2 direct combat review

[Move atlas](./FRWF2-Move-Atlas.html) is the original offline snapshot from 24 CPU bouts. Open the downloaded HTML in a browser. It contains 218 match-sampled actions, 205 staged entries, 65 context-dependent entries and 40 landing proxies. Regenerate separately with `node tools/move-atlas.mjs`. The snapshot predates this control pass.

## Fresh local singles and royale

| Situation | Existing input | Result |
| --- | --- | --- |
| Front tie | Fly, neutral | Blue Ridge Cutter |
| Front tie | Fly toward the opponent | Quarry Drop |
| Front tie | Fly across the opponent | Mill Wheel or Switchblade Toss |
| Rear tie | Fly | German suplex |
| Perched | Kung kick, Smack, Fly | Dive kick, elbow, splash. A twisting elbow call over a downed rival uses the splash. |
| Down with a nearby standing rival | Kung kick, Smack | Backspin sweep, spring uppercut when recovery permits |

Saved cards without the ring-v1 directRoutes option retain their earlier controls. Existing grip timing, stamina, reversal and target restrictions still apply.

Run `node --test tests/direct-routes.test.js` for the simulation checks. For manual review, try Drag, Smack, Headbutt, Kung kick, Slam at close range. Watch the hands during the tie and the receiver through landing. Repeat with a guarded opponent to test interruption. Verify live camera framing and touch controls separately.

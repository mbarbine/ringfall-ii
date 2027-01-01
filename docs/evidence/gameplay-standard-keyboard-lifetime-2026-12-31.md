# G01/R06 standard keyboard physical lifetime recovery — 2026-12-31 Eastern

Trusted base: `6b8b3b45cc5340a1b50203e5d16470ff306311df`; tree `474ddc0abd0f98fa39e171c3f8615eb804842b5f`. Owner: gameplay. Original source `8dc892eef1ce15d4955e32fb26ccc0963f04bc2c`; corrected source `61fadbd920890dfdd23575f39051d419d2859eb5`; original controls test `4dd4f897dbd39b91d61c5153f2b8b4fdb5845bcf`; expanded test `67d7b31a53a2b13a53eda1201758216274217543`. The standard control now retires stale holds on trusted non-repeating keydown in capture phase, following the GPU precedent. Existing bubble handler alone admits the edge. Existing test:controls wiring remains unchanged. No authority, rule, archived asset, balance, damage, presentation, package-script, or shared-entry changes.

## Matched evidence

Chromium 144.0.7559.96 / Linux / Playwright: exact baseline handler excerpt `ce4cb1f7946578d69fcb8262d1e8e90bc5991d7e` and candidate excerpt `570871f30e6c3022f066fb59a790ddaa97c177e6`. Trusted automated DOM events, deliberately suppressed release and controlled adapter; not the full Input module, physical hardware, multiplayer, or authority. Fresh matched rerun baseline 4/8, exit 1, candidate 8/8, exit 0. Ten Action/Kick downs: 2/10 captured baseline, 10/10 candidate. Raw JSONL SHA-256 baseline `5f3060b3cf5803ea86147d6218d2e027d82126a362f035be2140ce74ad3eb627`, candidate `2824cfb21f7ebc6e7f523614cac5825be8501c10ececd1111ca8bb9ee7d6a89d`. Previous identical candidate repeat also 8/8. Private local handoff archive contains original logs and probe.

Additional full Input source diagnostic: connector JavaScript isolate with original test functions, exact thumbstick and reservation-receipt source, exact queue helper/limits excerpt, league currentRules=39, controlled DOM/gamepad, custom test/assert/clock/microtask and haptics adapters. It is NOT the repository's Node test runner, a complete dependency graph, or a supported Node 24 run. Expanded matched baseline 12/15; candidate 15/15 twice. Existing 11 test functions passed in both. New ordered capture/dispatch, stale movement/Run and Guard/text ownership cases failed baseline and passed candidate. No authority-start or rendered-outcome claim. Exact dependency pins:

- `src/input.js`: `8dc892eef1ce15d4955e32fb26ccc0963f04bc2c`
- `src/thumbstick.js`: `39b0f8ad99b05661a4f01a429f5b978993e0ab6f`
- `src/local-reservation-receipt.js`: `c30b772823ec6c3684087de845acaf5b1a0a6a56`
- `src/command-queue.js`: `9eb2df5c9a7eab96b10e76ce15fd986bd2db708b`
- `tests/standard-input-ownership.test.js`: `4dd4f897dbd39b91d61c5153f2b8b4fdb5845bcf`
- `src/league.js`: `89249c94b30c34db699e30c7dd96de0fc22fc000`
- `docs/workstreams/ownership.json`: `ecc69367ef31207291a6d058d0ba96bc7d1d3485`
- `docs/FRWF2-MASTER-EXECUTION-PLAN.md`: `e15da3cebe5e8c8d42a3a51ffb79daaf1cc44854`

Raw diagnostic result rows:

```json
{
  "baseline": [
    {
      "name": "a consumed combat key never creates a capture or steering edge",
      "pass": true
    },
    {
      "name": "IME composition cannot become combat, movement, or Guard",
      "pass": true
    },
    {
      "name": "native form controls and editable descendants retain their keys",
      "pass": true
    },
    {
      "name": "duplicate non-repeat keydowns and repeat notifications cannot synthesize another attack",
      "pass": true
    },
    {
      "name": "duplicate Guard notifications do not refresh a physical brake tap",
      "pass": true
    },
    {
      "name": "focused native buttons own Space while ordinary running attacks remain available",
      "pass": true
    },
    {
      "name": "focused composite and activation widgets retain native navigation keys",
      "pass": true
    },
    {
      "name": "consumed pointer and accessible click events do not dispatch duplicate actions",
      "pass": true
    },
    {
      "name": "a consumed Guard release still clears pointer ownership but cannot become a strike",
      "pass": true
    },
    {
      "name": "an auto-repeat notification cannot acquire movement, Run or Guard after a consumed keydown",
      "pass": true
    },
    {
      "name": "clearing input requires a fresh physical press instead of a repeat rearming prior holds",
      "pass": true
    },
    {
      "name": "ten fresh trusted Action and Kick presses survive lost keyup with ordered dispatch receipts",
      "pass": false,
      "error": "Error: deepEqual: [[1,\"action\",\"captured\"],[2,\"kick\",\"captured\"]] != [[1,\"action\",\"captured\"],[2,\"kick\",\"captured\"],[3,\"action\",\"captured\"],[4,\"kick\",\"captured\"],[5,\"action\",\"captured\"],[6,\"kick\",\"captured\"],[7,\"action\",\"captured\"],[8,\"kick\",\"captured\"],[9,\"action\",\"captured\"],[10,\"kick\",\"captured\"]]"
    },
    {
      "name": "a fresh trusted down consumed by a widget retires stale movement and Run without capturing",
      "pass": false,
      "error": "Error: deepEqual: {\"x\":0,\"z\":-1,\"guard\":false,\"run\":true,\"act\":null} != {\"x\":0,\"z\":0,\"guard\":false,\"run\":false,\"act\":null}"
    },
    {
      "name": "a trusted fresh down diverted to text editing retires stale Guard before a followup",
      "pass": false,
      "error": "Error: deepEqual: {\"x\":0,\"z\":0,\"guard\":true,\"run\":false,\"act\":\"kick\",\"pressId\":1} != {\"x\":0,\"z\":0,\"guard\":false,\"run\":false,\"act\":\"kick\",\"pressId\":1}"
    },
    {
      "name": "trusted autorepeat and untrusted duplicates cannot retire a held action",
      "pass": true
    }
  ],
  "candidate": [
    {
      "name": "a consumed combat key never creates a capture or steering edge",
      "pass": true
    },
    {
      "name": "IME composition cannot become combat, movement, or Guard",
      "pass": true
    },
    {
      "name": "native form controls and editable descendants retain their keys",
      "pass": true
    },
    {
      "name": "duplicate non-repeat keydowns and repeat notifications cannot synthesize another attack",
      "pass": true
    },
    {
      "name": "duplicate Guard notifications do not refresh a physical brake tap",
      "pass": true
    },
    {
      "name": "focused native buttons own Space while ordinary running attacks remain available",
      "pass": true
    },
    {
      "name": "focused composite and activation widgets retain native navigation keys",
      "pass": true
    },
    {
      "name": "consumed pointer and accessible click events do not dispatch duplicate actions",
      "pass": true
    },
    {
      "name": "a consumed Guard release still clears pointer ownership but cannot become a strike",
      "pass": true
    },
    {
      "name": "an auto-repeat notification cannot acquire movement, Run or Guard after a consumed keydown",
      "pass": true
    },
    {
      "name": "clearing input requires a fresh physical press instead of a repeat rearming prior holds",
      "pass": true
    },
    {
      "name": "ten fresh trusted Action and Kick presses survive lost keyup with ordered dispatch receipts",
      "pass": true
    },
    {
      "name": "a fresh trusted down consumed by a widget retires stale movement and Run without capturing",
      "pass": true
    },
    {
      "name": "a trusted fresh down diverted to text editing retires stale Guard before a followup",
      "pass": true
    },
    {
      "name": "trusted autorepeat and untrusted duplicates cannot retire a held action",
      "pass": true
    }
  ],
  "repeat": [
    {
      "name": "a consumed combat key never creates a capture or steering edge",
      "pass": true
    },
    {
      "name": "IME composition cannot become combat, movement, or Guard",
      "pass": true
    },
    {
      "name": "native form controls and editable descendants retain their keys",
      "pass": true
    },
    {
      "name": "duplicate non-repeat keydowns and repeat notifications cannot synthesize another attack",
      "pass": true
    },
    {
      "name": "duplicate Guard notifications do not refresh a physical brake tap",
      "pass": true
    },
    {
      "name": "focused native buttons own Space while ordinary running attacks remain available",
      "pass": true
    },
    {
      "name": "focused composite and activation widgets retain native navigation keys",
      "pass": true
    },
    {
      "name": "consumed pointer and accessible click events do not dispatch duplicate actions",
      "pass": true
    },
    {
      "name": "a consumed Guard release still clears pointer ownership but cannot become a strike",
      "pass": true
    },
    {
      "name": "an auto-repeat notification cannot acquire movement, Run or Guard after a consumed keydown",
      "pass": true
    },
    {
      "name": "clearing input requires a fresh physical press instead of a repeat rearming prior holds",
      "pass": true
    },
    {
      "name": "ten fresh trusted Action and Kick presses survive lost keyup with ordered dispatch receipts",
      "pass": true
    },
    {
      "name": "a fresh trusted down consumed by a widget retires stale movement and Run without capturing",
      "pass": true
    },
    {
      "name": "a trusted fresh down diverted to text editing retires stale Guard before a followup",
      "pass": true
    },
    {
      "name": "trusted autorepeat and untrusted duplicates cannot retire a held action",
      "pass": true
    }
  ]
}
```

Local Node v22.16.0 is below package minimum >=22.19.0; DNS lookup for supported Node download failed; no authorized complete checkout or native two-seat runner. Full Node controls, ownership CLI, provider build/served version and R06 freeze/host-mobile join, ten visible attempts, contact, recovery and 600s/1800s soak remain unverified. Do not certify release. Complete-tree connector review is required before integration. Rollback: revert the isolated source/test/evidence commit while preserving subsequent history.

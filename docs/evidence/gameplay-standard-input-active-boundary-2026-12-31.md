# G01/R06 — retire keyboard ownership at an observed inactive gameplay gate

Trusted base `ecd531286314b3a98f3955aa761b261c0380b58d`, tree `f4ca306ecd99b4355ac85870fc1062090e755a24`; owner gameplay, policy `ecc69367ef31207291a6d058d0ba96bc7d1d3485`. Existing standard keyboard lifetime fix is already integrated. No duplicate merge.

## Reproduction and correction

On current rules, a timer or sample observing an inactive gate discards queued actions but previously retained keyboard holds. The next active sample reanimated steering, Run and Guard; a fresh Kick inherited old direction/Guard despite the previous Action having an explicit cancellation receipt. Clear only physical keyboard holds on the existing modern inactive-poll branch. Keep legacy rules, active polling, touch/gamepad code, receipt identity, archive, graphics, authority and shared entrypoints unchanged. This addresses a controlled source-level defect, not an observed multiplayer freeze.

## Matched tests

Linux Node v24.11.1 (Playwright bundled executable), `node --test --test-concurrency=1 tests/standard-input-ownership.test.js`. Exact full Input, thumbstick and reservation-receipt source, exact queue admission helper/limits excerpt, controlled DOM event phases/gamepad and currentRules=39/haptics adapters. Not a complete checkout or native authority. All 15 original regressions retained; phase-aware fixture and four cases added. Baseline 17/19 (exit 1); candidate 19/19 (exit 0); repeat 19/19 (exit 0); zero skips/cancellations. First baseline failure: expected neutral, got z=-1, run=true, guard=true. Second: expected fresh Kick pressId=2 with neutral modifiers; got x=1, guard=true. Candidate preserved active Action/Kick ordering, cancellation and dispatch IDs and fresh presses.

- Input before `61fadbd920890dfdd23575f39051d419d2859eb5`, after `66c8ff4a7618a89cd19b18b71f74a774d2fb61d6`.
- Test before `67d7b31a53a2b13a53eda1201758216274217543`, after `239de8f9c03bc4948cd6301c8f3d336ad8b606d2`.
- Thumbstick `39b0f8ad99b05661a4f01a429f5b978993e0ab6f`; reservation receipt `c30b772823ec6c3684087de845acaf5b1a0a6a56`; queue source pin `9eb2df5c9a7eab96b10e76ce15fd986bd2db708b`.
- Raw logs SHA-256 baseline `31a35d7b5bea52c8cbc8cbd84a84d8ab5ec9ba2f2026f955d947f3349aa5ba10`, candidate `a2f82e4c2c033972aca0881fb4d1c2f944198bdffb11934571ff22ea17110931`, repeat `d9b62fdfe9711e567a9ce4ead4f1c134f03cbfac8066846f57a13e65005a5889`. Private local handoff retains raw failures and successes.

Complete trusted-base tree scope review required before any ref update. No independent provider operation. Full dependency/control suite, native host-mobile freeze reproduction, actual rendered starts/hit/block/miss and 600s/1800s soak, provider build and served revision, physical/human approval remain open. Rollback by reverting this isolated source/test/evidence increment without erasing concurrent history.

## Reconciliation before main integration

Main advanced to `27ef209572ff5ae3ab52cebb186688ec022b81fe` (tree `f28ec4529964bcdfaa12f9a04f6a0240cc7900f5`) during expected-head preflight; no ref was written. Compare against the original base: four new commits, changes limited to intelligence motion and its two tests. Exact input, control test, thumbstick, reservation receipt, queue, haptics, simulation, master plan and ownership policy blobs remain identical. Re-executed both matched variants with Node 24.11.1: baseline 17/19 (exit 1), candidate 19/19 (exit 0), zero skips/cancellations. Reconciled raw log SHA-256: baseline `7315bde195158f3f7160e0bab8feb6639fa77f6fd5efd224d8c7e99b1c0b7a29`, candidate `e3ac6c4455232c883c76c0afc48d151eaca16f2923995a91daa2c9974cb4edba`. Preserve detached candidate `8dabe25b6c9a28fd42461a345226117d2e67c68b` in ancestry. No provider or native qualification claim.

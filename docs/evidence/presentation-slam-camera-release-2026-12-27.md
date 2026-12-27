# P03 — Settled throw camera release (December 27, 2026)

Trusted main: 92305cad0d1b4054238f9f1b4ef418ac2b69346e, tree eff1bfeaf7313c44ebf93dada93b06e4f78d165f. Policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. Reproduced a presentation-only discontinuity: the settled recorded throw held full dolly and vertical focus until its 30-tick event window expired, then snapped to neutral. Preserve the active lift and first five ticks of the authored shot; ease the settled event to neutral over the remaining 25 ticks, without a new stateful camera clock. Preserve exterior wide composition and mobile scaling, no new authority, render quality, archived rules, input, assets or shared entrypoint changes. This does not address a lift that is still active when the recorded event expires.

Exact source/test identities:
- baseline src/exchange-cinema.js: 86d253a6bb5f82b57b090071b00771decaec96f8
- candidate src/exchange-cinema.js: e030841efd29df9c885c1e7ca029da6318f7918f
- unchanged tests/exchange-cinema.test.js: b59b1acf2a98c9b438e0b17ec31aa7ff0dd5b38f
- new tests/presentation-slam-camera-release.test.js: 1e33db82eaaa8ee971200a04d1ffb4af43aff6a1

Linux x86_64, Node 24.11.1, recovered exact source and existing test in isolated ESM fixture. node --test --test-concurrency=1 tests/*.test.js: matched expanded baseline 6/10, four failures (desktop/mobile ring and exterior release); candidate 10/10 twice, no skips/cancellations. Compare script additionally checked exact equality of 2664 unaffected cue objects, covering 12 situations, 37 ticks, desktop/mobile and three venue inputs. Ring expiry offset delta 0.12 -> 0.00056064 (99.53% smaller); peak release step 0.12 -> 0.00719616. These are camera cue units, not measured native camera motion or GPU/frame timings. No native gameplay, full application build, browser screenshot, or provider qualification claimed.

Raw SHA-256:
- baseline.log 073425cdfe9d6f8c8981cf125a6a144e13a6267ded203a6e04fbe41f8b8c3ee3
- candidate.log e6f4c9c53059219d261c5c6fa0bfccf812360102150e2a548b7627faa21aa337
- candidate-repeat.log 138eb093cfb62793c558103e3dbdd9ef58567562a6f8be6a5af289a70148613f
- compare.log acc715b883eaf4ede81d5eee0b4c68f73f3158205e29870dbb76229b0d3486ba
- compare-cues.mjs 75ddf274336f8488e68b388dd8a28608c86bffb60107f69fc96541e6bea9fd49

Raw evidence capsule FRWF2-P03-slam-camera-evidence.zip accompanies the specialist run. Rollback restore previous source blob and remove new test with ordinary scoped revert; retain evidence and concurrent history. Coordinator alone advances remote refs while D01 is active. No provider mutation or additional build triggered by this candidate. Authenticated capacity, original failed logs, serving, and native acceptance remain open.

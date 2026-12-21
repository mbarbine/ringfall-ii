# Gym observer lifecycle — December 21, 2026

## Defect and repair

The browser's `resetGym()` replaces a practice match and restarts its tick,
event, receipt and action-instance sequences. Its diagnostic observers retained
the preceding match. A real First Exchange → Punch → Reset journey on runtime
revision `1e8e5176187b0f56b1d74c5eba3a9a0bce62546d` reproduced
`authority-reversed` at tick 0 after tick 167. The old Punch receipt and its
rendered-motion row remained in the replacement bout's evidence.

The repair resets the visual-action audit, gameplay evidence and independent
liveness observer after successful replacement-match creation. The existing
input queue and Watch → practice triggering edge retain their ownership.
The runtime fault latch is preserved. These observers are available only in
opt-in loopback qualification; authority, animation and production controls
are unchanged.

The [browser regression](../../tests/browser/gym-evidence-reset.spec.js) follows
normal controls and requires fresh rendered articulation, with no injected
match state. Its second case exercises a single Punch taking Hardline from
Watch to practice. Both cases require at least two rendered frames and at
least 0.08 units of pelvis-relative action motion.

The baseline observations below are from `1e8e517`; the repaired observations
are from the final integrated source parent
`b3fe4a05e363ece1106130784f70c5816bd717ae` plus this repair. In that final run,
Reset followed tick 109 and the Watch → practice press followed tick 29.

| Observation | Before repair (`1e8e517`) | After repair (`b3fe4a0` + patch) |
| --- | --- | --- |
| Reset at new tick 0 | One `authority-reversed` issue | Zero issues |
| Prior Punch receipt / visual row | Retained | Cleared |
| New Kick | Not executed before repair | Press 2, action instance 1, four frames, motion 0.99845 |
| Watch → practice triggering Punch | Not executed before repair | Press 1, action instance 1, three frames, motion 0.50276 |
| Missing receipts in the replacement bout | Not qualified | Zero in both browser cases |

## Execution record

The initial `1e8e517` runtime source was retrieved through authenticated GitHub
access and checked against the commit's complete inventory. That inventory reconstructs Git tree
`bbe771e30fa6fa2fe9bcf15d872114c720db0bbb`. All 2,917 materialized files matched
their committed blobs before applying this patch. All runtime code, tests,
configuration and original game assets were present. The 169 omitted files
were documentation media, rendered review payloads and research sheets.
The local Git history is a sparse source snapshot, not the remote commit
graph; recorded source identity and local Git HEAD are kept separate.

Upstream visual-review documentation and tools from
`97a15bcea5ba7d194c1db5eeb0f4d39a413bf1ca` are preserved through the Git tree.
Subsequent source synchronization verified 20 changed blobs from
`3cf20dfd1a64ff63213c2336b9d235935b4396ee` and 28 changed blobs from
`b3fe4a05e363ece1106130784f70c5816bd717ae`. The current candidate preserves that
upstream context/mount work and adds the three observer resets, the browser
regressions and the controls-gate update. The results below distinguish this
latest candidate from checks executed against the earlier `1e8e517` runtime;
they are not a claim that the full suite ran on `b3fe4a0`.

Execution used Linux x64, Node 24.24.0 / npm 11.21.3, Playwright 1.66.1 and
Chromium 158.0.8127.0 with SwiftShader and software compositing. Browser tests
used the real built client through the repository's static-preview setting.
Required room/API tests are separate from that browser configuration.

### Latest integrated candidate: `b3fe4a0` + observer repair

| Check | Observed result |
| --- | --- |
| Repaired Gym Reset + Watch → practice | 2/2 passed; zero skips or flaky results; 74.421 seconds wall time |
| `npm run test:controls` | 404/404 passed; zero failures or skips |
| Focused native checks for integrated context/mount changes | 126/126 passed |
| `npm run check:modern` | Passed |
| `npm run test:legacy` | Passed |
| `npm run test:timing` | Passed; 39.896 seconds |
| `npm run test:contact` | Passed; 35.472 seconds |
| Extended normal-pace liveness | 1/1 passed at 960 × 540: 120.994 active wall-clock seconds, 609 advancing ticks, 10.15 simulated seconds; total command time 150.105 seconds |
| Full `npm test` on this source parent | Not run; the earlier source's native result is recorded separately below |

### Earlier runtime: `1e8e517` + observer repair where applicable

| Check | Observed result |
| --- | --- |
| Baseline Gym Reset browser regression, before repair | Failed on the actual clock-reversal defect |
| Repaired Gym Reset + Watch → practice | 2/2 passed; zero skips |
| `npm run test:controls` | 400/400 passed; zero failures or skips |
| Original art | 136 runtime files, 24 venue assets and 15 responsive images verified |
| Archive inventory | 6,936 entries verified; private heritage bytes were not checked |
| Normal Quick Match entry with real input | Passed in the recorded entry run |
| Adjacent combat browser checks | 5/5 passed: controller stall recovery, four keyboard strikes, grapple/slam, sprint combinations and rear switch/release |
| Native phase of `npm test` | 5,340/5,340 passed; zero failures or skips; 969,599.695912 ms |
| CPU card phase of `npm test` | All 252 matches passed across seven formats; overall `npm test` exited 0 after 1,222.929 seconds |
| Thirty-wall-second-only liveness probe | Superseded: heartbeat checks passed, but only 135 ticks advanced, ending at tick 178 |
| Extended 600-tick liveness probe | Failed the strict input-heartbeat limit at 5,020.4 ms while other channels advanced; cause remains unestablished |

`test:controls` now includes all nine `rear-review.test.js` regressions next to
target/lock coverage. Every existing controls test remains in place.

### Reproduction commands

Run from the repository root with dependencies installed and the stated source
parent plus the patch. These commands reproduce the checks; listing them does
not imply a completed result beyond the tables above.

```sh
# /workspace/scratch/3af779d49508/frwf2
npm run check:modern
npm run test:controls
npm run test:legacy
npm run test:timing
npm run test:contact
npm test
```

The focused 126-test check used these integrated-change suites:

```sh
# /workspace/scratch/3af779d49508/frwf2
node --test tests/input-readout.test.js tests/kinetic-mount.test.js \
  tests/open-mat-catalog-rigs.test.js tests/call-shortcuts.test.js \
  tests/landing-call-pad.test.js tests/mounted-guidance.test.js \
  tests/continuation-receipts.test.js tests/context-call-revalidation.test.js \
  tests/arena-context-calls.test.js tests/object-context-calls.test.js \
  tests/ground-defense-calls.test.js
```

Run browser checks after CPU-intensive native/card jobs finish. The executable
path below is the Chromium binary used in this environment; use the equivalent
installed binary elsewhere. The static preview builds and serves the real
client. It does not run room/API qualification.

```sh
# /workspace/scratch/3af779d49508/frwf2
export FRWF_CHROMIUM=/tmp/chromium
export FRWF_STATIC_PREVIEW=1
export FRWF_SOFTWARE_COMPOSITOR=1
export FRWF_EVIDENCE_REVISION=b3fe4a05e363ece1106130784f70c5816bd717ae+gym-diagnostic-reset
npm run test:browser -- tests/browser/gym-evidence-reset.spec.js --workers=1 --trace=off
npm run test:browser -- tests/browser/full-speed-liveness.spec.js --workers=1 --trace=off
```

## Freeze-reproduction boundary

The [normal-pace liveness probe](../../tests/browser/full-speed-liveness.spec.js)
uses a normal Quick Match and real keyboard inputs until both thirty active
wall-clock seconds and 600 advancing authority ticks have been observed. At the
fixed 60 Hz simulation step, this crosses ten seconds of simulated combat.
It independently checks frame, input, authority and render channels,
external observer responsiveness and a fresh rendered strike after its opening
input. Raw startup frame gaps remain in its evidence and are reported separately
from activity-aware combat liveness. The five-second active stall threshold is
unchanged.

An earlier thirty-wall-second-only run passed its heartbeat checks but advanced
only 135 ticks and ended at tick 178. That run covered less than five simulated
seconds. Its evidence is retained, and the regression was strengthened with the
600-tick minimum so slow software rendering cannot hide that coverage gap.

The extended probe then failed on the earlier `1e8e517` candidate when the input
heartbeat gap reached 5,020.4 ms; frame, authority and render channels continued
to advance. The strict five-second threshold remains in place. That run occurred
while a long native job was also executing, but this does not establish the
cause of the gap. The final `b3fe4a0` candidate passed after the native jobs
finished, at the same 960 × 540 viewport with the unchanged thresholds.
Its active observation advanced 609 ticks over 120.994 wall-clock seconds,
covering 10.15 simulated seconds. Maximum active gaps were 1,291.1 ms for
frame callbacks, 3,327.9 ms for input service, 1,288.8 ms for authority and
1,298.6 ms for rendering. Nine later strike receipts had distinct post-opening
press/action identities and articulated frames. There were zero invalid
observations, runtime faults, page/shader errors or failed required assets.

The observed authority rate was 5.03 ticks per wall-clock second under software
rendering. This successful liveness check is not a real-time performance result.
Both the earlier failure and the source/environment differences remain in the
execution record; the later pass does not identify the cause of the earlier gap.

This repair establishes evidence-session correctness. It does not establish the
cause or resolution of the owner's original five-second combat freeze. Software
rendering does not qualify physical input latency, 60 Hz execution or native GPU
performance. Ten-minute combat, thirty-minute rematches, full device/venue
coverage and release acceptance remain separate requirements.

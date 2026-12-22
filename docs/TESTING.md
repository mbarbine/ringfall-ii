# Testing, Playwright and release evidence

## Expanded cinematic and platform evidence

[Quality rubric and matched reference review](CINEMATIC-QUALITY-BAR.md) · [Cross-host conformance strategy](COMBAT-SIMULATION-PLATFORM.md) · [Spatial device acceptance](SPATIAL-AR-ARCHITECTURE.md). Future SDK tests must demonstrate same-tape deterministic parity across two host prototypes; optional AR requires actual supported-device, consent, tracking-loss/fallback and replay equality. Keep all original gates, record not-run, do not substitute comparative videos for real gameplay.

## Proposed end-to-end qualification flow

![Proposed performance and release evidence architecture](architecture/png/20-release-quality.png)

[Future tooling and performance recommendations](FUTURE-STATE-RECOMMENDATIONS.md) · [Architecture atlas](architecture/README.md). Current gate limitations remain open; this diagram is a proposal.

Qualify the actual game, not just selector arithmetic. Use a full authorized checkout, original GLBs, npm lockfile and installed dependencies; source retrieval alone cannot test the complete application. CI uses Node 26.15.1 with npm 12.2.3 and also runs `npm test` on Node 24; package minimum ≥22.19. No fake pass, missing asset replacement, blind baseline regeneration or skipped mandatory stage presented as green.

## Reproducible runbook

`npm test` and every mode of `./cloudflare-deploy.sh` share an exclusive
`.frwf-checkout.lock` directory. A second run exits before it can reinstall
dependencies under an active test. The full deploy keeps the lock while it
runs its own suite. Use separate worktrees for parallel runs. Standalone
`npm ci` and direct `node --test` commands bypass the lock, so run them
sequentially. If a process was killed, confirm no test or deploy is still
running in this checkout before using `rmdir .frwf-checkout.lock`.

```bash
git status --short
git rev-parse HEAD
npm ci
npx playwright install chromium
npm run check:modern
npm run test:controls
npm test
npm run test:legacy
npm run verify:archive
npm run verify:art
npm run build
npm run test:timing
npm run test:contact
npm run test:rooms
npm run test:gameplay-evidence
npm run test:browser
npm run test:fight-lab
npm run test:fight-lab:reciprocal -- --gate
npm run test:show
npm run audit:unleashed
```

Record SHA, clean/dirty tree, Node/browser, lockfile, asset digests, command, exit code, duration, counts/skips, seeds, settings, raw artifact and reviewer. Failed/missing evidence blocks applicable acceptance. Collect unrelated safe evidence after failure without marking unrun stages pass. Full suite includes card. Run existing roster/ground/standing/grip tools per [tool catalog](../tools/README.md). No deployment implied.

## Playwright and actual gameplay

[Arena life](evidence/arena-life-2026-12-21.md) separates `arena-life.spec.js` (ordinary desktop/touch throw-drill input), `arena-referee.spec.js` (ordinary Quick Match) and `venue-audio.spec.js` (native offline audio). The loopback evidence flag also exposes detached `window.frwfArenaEvidence()` snapshots. `tools/arena-life-native.mjs` and `tools/arena-life-browser.mjs` record seeded CPU bouts with selected review cameras; those captures are not normal-input journeys or frame-rate benchmarks.

[Kinetic recovery checks](evidence/kinetic-recovery.md) use `node --test tests/kinetic-recovery.test.js tests/kinetic-weight.test.js` for fixed-clock behavior, input recordings and fitted bodies. Run `node tools/kinetic-balance.mjs` separately for matched CPU openings and full singles bouts.

[Contextual action discovery](evidence/contextual-actions-2026-12-21.md) covers the object, carry, rope, aerial and responsive-control pass. Its committed specs are `object-context-actions.spec.js`, `arena-context-actions.spec.js` and `context-layout.spec.js`. They use normal application entry, actual inputs and read-only evidence; the existing table-carry and phone/tablet rotation cases provide integration regressions.

[Contextual follow-through](evidence/context-follow-through-2026-12-21.md) covers moving pickups, carry reserve, contested climbs, Guard slides and focused button activation. `context-follow-through.spec.js` uses normal match entry, native browser touch drags and focused Space/Enter presses. `verify-perch-pad.mjs` is a separate staged, paused-tick DOM/input/native-stepper check; it does not qualify normal gameplay or rendered combat. Each run retains its actual source identity, including failed baselines.

[Configuration](../playwright.config.js): one worker, 180-second timeout, 960×540, port 4187. The default builds and starts local Wrangler. Apple Silicon Macs use ANGLE Metal so brief contact windows can be sampled. Other hosts use SwiftShader. Set FRWF_SWIFTSHADER=1 to reproduce software rendering on a Mac. Static preview only for render-only checks, not rooms/API. FRWF_CHROMIUM optional executable; FRWF_SOFTWARE_COMPOSITOR=1 for SwiftShader with software compositing; FRWF_RECORD_VIDEO=1 in gameplay evidence spec enables review video (measure performance separately). Record the renderer with evidence. Headless Metal does not qualify physical device input.

```bash
npx playwright test --list
npm run test:gameplay-evidence
FRWF_STATIC_PREVIEW=1 npm run test:gameplay-evidence -- --grep 'corner aerial'
npm run test:browser -- tests/browser/visual-action-qualification.spec.js
npm run test:browser -- tests/browser/gamepad-stall.spec.js
npm run test:browser -- tests/browser/match-entry-regression.spec.js
npm run test:browser -- tests/browser/showground-route.spec.js
npm run test:browser -- tests/browser/venue-audio.spec.js
npm run test:rooms
npx playwright show-trace path/to/trace.zip
```

Use actual keyboard/touch/gamepad events via normal match-desk route. Poll fresh press identity, actionInstance and actual relative limb motion; join the authoritative outcome, HP/cost and recovery. A button label, queued status or screen capture does not prove an action moved or hit. Test guard, evade, invalid timing, reversal and failed grapple. Attach JSON with tick brackets, local screenshots/trace, console/page/asset failures. Screenshot may not be exact impact tick. Loopback-only ?gameplayEvidence=1&visualAudit=1 exposes read-only window.frwfGameplayEvidence(true) and window.frwfVisualAudit(). No public diagnostics exposure. [Actual spec](../tests/browser/gameplay-evidence.spec.js), [fresh strike helper](../tests/browser/fresh-strike.mjs), [observer guide](UNLEASHED-GAMEPLAY-EVIDENCE.md).

Proposed test outline (not a drop-in passing fixture):

```js
// After a real match-desk helper establishes an eligible attack:
const before = await page.evaluate(() => window.frwfVisualAudit());
await page.keyboard.press('k');
// Poll a new pressId/actionInstance and its own rendered limb motion.
// Join started / resolved outcome, HP and cost, and legal recovery.
// Assert zero unexplained runtime faults; retain revision + trace.
```

CI shards three ways; verify current workflow rather than assume job success. Text/JSON artifacts retained 7 days (acceptance) and 14 days (live); raw screenshots/traces remain local. Curated review library is separate from raw test artifacts. Check complete workflow output, not only a green-looking status.

## Evidence layers

| Layer | Requirements |
|---|---|
| Component | Exact module, boundary cases, disclose stubs |
| Authority | Actual stepper and normal commands, both seats, outcome/HP/cost/recovery and replay |
| Rig | Actual fitted GLBs, palm/boot/head landmarks and support, contact and floor clearance |
| Browser | Normal route, receipt + motion + outcome, no page/asset faults, independent liveness |
| Physical | Real keyboard, controller, multi-touch, remap/focus, iOS Safari/Android and desktop engines, native GPU/fallback and thermal |
| Human | Normal-speed FRWF creative/playability review, sample size, device, scores, adverse observations |
| Network/ops | WAN, ordering, reconnect, leases, room/show soak, exact production and rollback |

Freeze protocol: reproduce the original ~5-second stall; separate simulation progress, render progress, frame callbacks, input-service completion, UI/audio exceptions. If the browser cannot report, use external timeout/trace. Same-tick render heartbeat is not articulation evidence. Capture CPU/GPU, settings, exact rig and input history. Root cause and fix required, not merely containment. Verify 10-minute active match and 30-minute repeated rematch; hosted 24-hour exhibition separately. Measure 60 Hz authority, eligible ordinary press-to-start p95 ≤100 ms, queue/capture and pose/display/device latency separately; 60 FPS desktop balanced and 30+ mobile targets are not currently verified.

## Local qualification wrapper and remaining gate limits

Candidate wrapper: `npm run qualify -- --revision "$(git rev-parse HEAD)" --receipt /absolute/path/receipt.json`. Run from a complete clean checkout with dependencies and original assets. The receipt may also live under ignored test-results; keep it detached from the candidate. The wrapper acquires the same checkout lock as npm test/deploy, verifies HEAD and git status before and after every subprocess, and passes a byte-pinned receipt copy to the existing checker without shell interpolation. Output is a unique ignored test-results/qualification-*/receipt.json with each planned stage recorded as pass, fail or not-run; an invocation that fails preflight produces no qualification receipt. It does not deploy. A successful run is local-checks-passed, never release authorization.

The existing [38-group matrix](evidence/unleashed-gates.json) still covers phases 0–10 only, including future charter requirements. Preserve every original group. The proposed [phase 11–20 extension](evidence/unleashed-program-gates.json) adds 24 groups (62 combined). Opt in with `--scope program` on the checker or wrapper; default charter behavior is unchanged. Program accounting is not a freeze exit or production approval. G10 remains open for owner review, integrated qualification and separate freeze-specific accounting. Reciprocal, physical-device, creative, soak and authenticated production checks remain separate obligations. The checker does not independently establish the truth of a submitted attestation.

Explicit checker invocation:

```bash
node tools/check-unleashed-gates.mjs --revision "$(git rev-parse HEAD)" --receipt path/to/actual-receipt.json --json
```

No fabricated records or automatic approval. [Coverage](GAMEPLAY-COVERAGE.md), [gap ledger](CURRENT-STATE.md), [Cloudflare](CLOUDFLARE-ARCHITECTURE.md).

### Fast deployment and Cloudflare challenges

`./cloudflare-deploy.sh --fast` checks frwf2.ja1.io first. Only an HTTP 403 with
`cf-mitigated: challenge` permits a fresh check on plathorm-frwf-2.phear.workers.dev.
That receipt verifies the production Worker ID, package, rules and the full static build on that origin. It reports `customDomainStatus: "unverified"`.
Check the custom domain separately before claiming public availability.
Ordinary 403s still fail. Full and skip-tests deployments require the custom domain.

Every deploy mode compares the public files with their copies in `dist` before
upload. After publication the verifier checks the type and SHA-256 of every
served file, including the HTML, lazy modules, character models, portraits and
audio. It checks the Worker version again after the last file. The `assets` list
and `entryAssetDigest` cover entry dependencies as before. Use `staticFiles`,
`staticBytes` and `staticDigest` for the complete inventory. Workers consumes
`_headers` as configuration. The verifier ignores macOS `.DS_Store` files.

Each complete check transfers roughly 128 MB before compression. Four requests
can run concurrently. The check confirms delivery from the verifier’s location.
Run `npm run test:browser -- tests/browser/desk-startup.spec.js` for the
separate browser checks covering roster startup, a missing dependency,
persistent HTTP 403, manual retry and match entry with restricted devices.

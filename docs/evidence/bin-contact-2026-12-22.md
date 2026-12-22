# Bin sweep contact and source qualification — December 22, 2026

This pass improves the already reachable `env_bin_sweep` presentation. The
[66 exact-ID gaps](../research/combat-atlas/README.md#what-remains-open) retain
their previous status. A nearby command, surface event or visual improvement
does not earn another catalog ID.

## Source and implementation

Baseline: [`9aedf0cdaecabbd92e16ec5c9accd57f7cd1102f`](https://github.com/mbarbine/plathorm-FRWF-2/commit/9aedf0cdaecabbd92e16ec5c9accd57f7cd1102f),
tree `1f2f0ced92bb7a020d0474f0b5d97a5b8c15ee0a`, plus the changes accompanying
this record. Every runtime source, shipping public asset, test, tool and
dependency lock was restored against the authenticated upstream Git tree.
The local verification snapshot has a different commit identity but the same
baseline tree. Documentation/media were sparse; required documentation fixtures were restored
byte-for-byte during qualification. Publication
preserves their upstream entries.

The three production changes share a native-clock envelope. The qualified
first-use bin sweep adds at most 0.28 m of forward body transfer before the existing foot and hand
solvers, and rotates the bin at most −0.32 rad about the paired wrist dock.
The envelope ends by attack age 45. It has no receiver tracking, hit-state
retargeting or authority writes. Chair, overhead, hurl and archived paths
remain unchanged. The correction is enabled only for the named current bin
sweep's recorded `objectMove.side === -1` direction, with finite timing
parameters. Positive, missing or invalid directions retain their previous
path. The direction is recorded by native authority at action start; the
renderer adds no durability field or mutable contact tracking.

An initial receiver-directed experiment was rejected because it used the
wrong torso/forearm target and drifted on repeated draws. It is absent from
the final code. Native clean sweep receipts specify a leg hit; measurements
therefore select the recorded leg rather than whichever leg is closest.

Final review also exercised two consecutive native sweeps. On the second
use, the recorded side changes to +1 and the bin breaks at contact. The
unrestricted candidate amplified the existing release discontinuity; that
candidate was rejected. The final direction guard preserves the positive-side
path, while separate native-sequence regressions cover consumption, break,
release and the next legal command. The existing broken-bin contact origin
and release motion remain unqualified; this pass does not earn contact credit
for the released mesh.

All eight revised second-use cases match the upstream presentation from
second attack start through the next Dodge, with identical authority histories.
The rejected candidate increased the break-frame prop-origin jump by
349.6–359.8 mm. The final guard removes that added jump. The inherited
718–883 mm origin jump and 943–1,307 mm selected-leg gap at the broken mesh
remain recorded as open presentation defects.

## Exact contact measurements

The test compares finite hip–knee and knee–ankle centreline segments with all
2,928 triangles of the shipping bin. Clean hits select `event.legSide`; Guard
uses `guardContact.side`. The same 120 mm regression limit applies throughout.
These measurements establish centreline clearance, not signed skin or cloth
separation.

| Attacker → defender | Outcome | Baseline | Candidate |
| --- | --- | ---: | ---: |
| Chad → Dale | Hit | 443.625 mm | 104.785 mm |
| Chad → Dale | Guard | 454.550 mm | 95.466 mm |
| Dale → Chad | Hit | 360.815 mm | 17.249 mm |
| Dale → Chad | Guard | 326.788 mm | 6.971 mm |
| Wrecking Ball → Chelsea | Hit | 373.142 mm | 36.357 mm |
| Wrecking Ball → Chelsea | Guard | 389.160 mm | 46.390 mm |
| Chelsea → Wrecking Ball | Hit | 413.405 mm | 119.748 mm |
| Chelsea → Wrecking Ball | Guard | 383.177 mm | 95.815 mm |

All eight first-use candidate cases pass; no selected segment intersects a bin
triangle at these samples. Chelsea → Wrecking Ball has only 0.252 mm of
margin to this centreline gate. Its initial five-point approximation was
120.730 mm. The exact finite-segment calculation removed that sampling
overestimate without changing the motion or threshold. Both receipts are
retained. Four chair cases remain unchanged controls, without new contact
credit.

## Continuity, native commands and rendered evidence

The independent presentation review covers 24 complete native-command
fixtures: both seats, hit/Guard/Dodge miss, normal/light/reduced modes for
Chad/Dale, and both seats with all three outcomes for Wrecking Ball/Chelsea.
Repeated draws and fresh/rewind attack-phase samples agree. Both wrist docks,
limb lengths and planted boots stay within floating-point error. Match state
is byte-equivalent before and after presentation. Each fixture accepts the
next legal Dodge.

For the primary pair, maximum sampled hand/prop-landmark movement is
0.184/0.204 m per tick, versus 0.193/0.221 m upstream. Two real headbutt
interruptions preserve the existing outgoing-pose blend: a fresh seek and
continuous rendering can differ briefly during stun, as they already do
upstream; the additional reach is gone by stun age 6. Unrestricted transition
seek equivalence is not claimed.

The native follow-through matrix checks 240 scenarios: two props, three
verbs, five venues, both seats and hit/Guard/miss/interruption. Every case
accepts the first ready-tick Dodge with one started receipt. Throws also
complete their native projectile settling.

The matched Chromium 158 render matrices contain 432 images of Chad and Dale:
two props, both seats, three outcomes, three presentation modes, three phases and two
angles, before and after. They use the original shipping models and native
commands after a staged starting formation. They qualify isolated fitted
pairs; ordinary match entry is a separate check. Human review of the sampled
contact/recovery views found a reduced visible gap without gross prop
cross-through. The defender's high-arm Guard remains visually inadequate
for a low-leg defense, and skin penetration remains unmeasured.
All 108 matched chair before/after pairs are byte-identical; all 108 bin
pairs change. This is a control check, not new chair-contact acceptance.
The images retain their original pre-direction-guard capture metadata.
Exact serialized pose/material/world-transform hashes match across all
36 captured combinations and 2,484 native frames under the final guard;
all 108 capture poses also match their geometry, index and morph bytes.
The two camera angles share each pose. This establishes render-input parity
for image reuse without relabeling the images as newly captured.

`fitted-data.js` retains 108 runs, 52 IDs and 2,170 paired samples. Only the two
`env_bin_sweep` pose rows change. Their command, event, recovery and sample
metadata are preserved; the other 106 rows are byte-identical.

## Test and hosted results

The final contact/continuity/distance suite passes 28 tests, including twelve
geometry/control cases, six continuity tests spanning eighteen scenarios,
and ten analytical or witness tests for the exact distance utility. The
earlier frozen baseline fails all eight bin contact cases under the same
exact method while retaining the four chair controls.

The final candidate passes all 153 targeted native tests and all 82 tests in
`npm run test:combat-review`. The latter also checks 67 SVG sheets / 26,720
scenario panels, the 108 fitted runs, an offline Chromium viewer at 1366 and
390 px, and all 30 real-input shortcut fixtures. These groups overlap; their
counts must not be added as independent coverage.

Art, archive, modern-source and production-build checks pass. The archive
check matches all 6,936 entries against the pinned tree. The final build
manifest covers 232 files, including `_headers`. Two missing local research
fixtures initially blocked the combat-review stage; their original upstream
bytes were restored before that stage was rerun. The initial failure and
restoration receipts remain in the evidence archive.
Archive validation here covers inventory and provenance; a full historical
object-byte scan was not performed.

The unchanged upstream runtime passes the complete `npm test` pipeline:
5,694/5,694 native tests, with zero failures, cancellations, skips or TODOs,
followed by all 252 fight-card matches across seven formats. Node reports
3,556,885.715273 ms for the native suite (59 minutes 16.886 seconds).
The whole command's log-emission span is 63 minutes 36.903 seconds; it exits
with code 0 and releases the checkout lock. This is a full baseline result,
separate from the candidate's focused validation.

The two native CI job budgets increase from 45 to 90 minutes. The browser
budget remains 15 minutes and every command and product/test deadline stays
in place. The measured local run leaves approximately 26 minutes of budget
for setup and the primary job's timing, contact, legacy and room checks.
Those later stages were not timed in this run, and local headroom is not a
hosted-runtime guarantee or a diagnosis of the runner-admission failure.

The ordinary Bin sweep browser journey passes 1/1 without retries against
the final guarded build: pickup, drop, pickup, placement, pickup, sweep, recovery,
throw and recovery, with More closed. All seven started-input receipts,
both native hits and all four stage screenshots are accounted for. Runtime,
asset and impact-integrity errors are zero. All 232 build-file hashes and the
browser-harness hashes match before and after. This existing training/throw
fixture reports `kineticPolicy: null`; it is separate from the native
`timing-v3` fixtures. Chromium 158 uses SwiftShader at 390 × 844, so the run
does not establish physical-device performance or human motion acceptance.
The initial candidate also passed this journey; its earlier receipt remains
separate under its original build identity.

The hosted Game acceptance run
[`50995753449`](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50995753449)
and Live federation run
[`50995753400`](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50995753400)
for the baseline failed before a runner was assigned: their job steps are
empty. Both workflows are active. The current account admission reason
could not be independently retrieved; earlier billing context is not a new
diagnosis. Cloudflare reported a successful baseline build check and Worker
version, which does not verify public served bytes. No billing or workflow
enablement setting was changed. Game acceptance now runs the existing
combat-review gate once on browser shard 1.

## Touch observability and remaining acceptance

The Quick Match touch test now records bounded passive native pointer/touch
events, event-processing timing and long tasks. Its success assertions
require all 32 trusted down/up pairs in chronological order with matching
pointer IDs, no cancellation and no held pointer. Diagnostic reads,
attachments and cleanup have finite deadlines. The original input count,
tap timeout, batch clock checks and final clock target are preserved.

The final guarded build's touch opening fails after 29/32 completed inputs.
At input 30, the control passes the initial actionability check, then the
victory overlay's **Watch replay** button intercepts the native dispatch.
Playwright preserves its interception guard and reaches the unchanged
5,000 ms deadline. The result is a legitimate Queen of England pinfall
after 43 simulated seconds. All 29 completed taps have trusted down/up
pairs, no cancellations and no held pointer. Three completed clock batches
progress from 4:59 to 4:26; the failure capture reads 4:18. No forced or
synthetic input, assertion change or test rerun is used. Playwright's normal
actionability retries remain inside the original tap deadline. An early match result
does not satisfy the required 32-input gate.

The final opening harness retains action traces, source attachments and
ordinary test screenshots, with per-action trace screenshots and DOM
snapshots disabled. This reduces diagnostic capture work while preserving
locator actionability and every acceptance requirement. The comparison also
uses the final guarded build after the long native baseline has exited;
the earlier run overlapped that workload, and both Quick Matches were
unseeded. Its result cannot isolate capture overhead as the cause of the
timing difference.

The pre-guard build's keyboard opening passes all 32 inputs and all four
clock checks, ending at 4:38 with zero page errors. That earlier source and
trace configuration remain recorded; this is not a newly repeated keyboard
run on the final build. The same earlier build's touch opening failed after
24/32 completed taps when a pinfall exposed the result overlay at 51
simulated seconds. Its 24 trusted pairs, no cancellations and no held
pointer remain preserved as a separate observation.

That earlier retained touch trace shows substantial automation and software-rendering
delay: median pre-dispatch work is 2,787.7 ms and dispatch acknowledgement is
1,154.9 ms. The 23 retained pointer-down Event Timing samples have median
processing time 2.1 ms and maximum 4.0 ms; the first sample was evicted while
the raw trusted-event record remains complete. Trace-level totals include
separate pre/post API instrumentation and do not change the 5-second tap
deadline. These observations do not establish a runtime touch fix or a
complete diagnosis of the original five-second stall. Earlier baseline
16-tap/submission and isolated tap diagnostics remain in the archive.

The original freeze, complete touch acceptance, a convincing low Guard,
skin/cloth collision, thrown-prop handoff continuity, physical devices,
normal-speed human review and hosted acceptance remain separate work.

## Reproduce

```bash
node --test tests/object-strike-contact.test.js tests/bin-final-use-presentation.test.js tests/portable-next-command.test.js tests/segment-triangle-distance.test.js tests/prop-presentation.test.js
npm run test:combat-review
npm run verify:archive
npm run verify:art
npm run check:modern
npm run build
node tools/capture-portable-contact.mjs test-results/portable-seat1
FRWF_CAPTURE_SEAT=1 node tools/capture-portable-contact.mjs test-results/portable-seat2
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/object-context-actions.spec.js --grep 'bin sweep pickup'
FRWF_STATIC_PREVIEW=1 npm run test:browser -- tests/browser/quick-match-opening.spec.js
```

The capture tool accepts `FRWF_CHROMIUM` for an installed Chromium path and
`FRWF_CAPTURE_CASES` for explicit `kind:outcome:mode` selections. Record source
identity, hashes and renderer settings. Keep the baseline and candidate
rendering roots distinct. Use the ordinary production server for rooms/API
qualification, per [the testing runbook](../TESTING.md).

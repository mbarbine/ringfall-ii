<!-- docs/evidence/performance-multiplayer-2026-12-24.md -->
# Full-quality CPU and multiplayer investigation — December 24, 2026

## Scope and source

Michael reported choppy presentation on an M2 Mac and a keyboard host who could move but could not attack immediately after a mobile opponent joined. The inactive reported room did not retain a recoverable failing exchange. This pass prioritizes that admission boundary and reduces measured CPU work while preserving graphics, drawing-buffer dimensions, animation, collision coverage and the fixed 60 Hz authority.

The runtime baseline is `103e6f01bd475c9401825e9509c742c6585db7ce`. Main subsequently advanced to the documentation-only `8d5ba510215a2f45bbe4f86105a8afc1a46df4ce`; all three incoming documentation files were verified by Git blob ID and merged into the working candidate without changing the measured pose modules. No original failure is relabeled as a pass by this reconciliation.

## Implemented changes

1. **Exact garment computation reuse.** A bounded compressed sparse row table skips shell pairs that share an actual raw vertex and therefore already fail the original narrow test. Immutable drape coordinates retain Float64 precision and original arithmetic grouping. Surviving pair order, correction order, solver passes, continuous collision detection, material detail and motion remain unchanged.
2. **Optional frame attribution.** The existing stats switch adds bounded local simulation, arena/submission and HUD timing; complete multipass draw/triangle counts; and asynchronous GPU-command timing where the browser supports it. Disabling stats stops the added clocks and query work. This is measurement, not an adaptive quality controller.
3. **Owned-seat room acknowledgments.** Online capture history now receives only the admitted seat's validated authority decisions, including decisions delivered between slow paints. The on-screen readout can distinguish started, queued, rejected, canceled and expired presses. It does not create a room press-to-pose measurement or expose an opponent's private commands.
4. **Accurate join preparation.** After both connections are admitted, the overlay says the match is preparing, explains when controls activate, and retains a Leave match action. It no longer leaves the host looking at Waiting for opponent while the arena and wrestlers load.
5. **Cloudflare preview review tooling.** A bounded GET-only inventory and offline retention plan retain all resources, redact foreign Worker/class details, and classify incomplete or ambiguous evidence for manual review. There is no apply/delete path and no namespace capacity has been freed by this batch.
6. **Connection-owned input ordering.** The real local-network regression reproduced a host-only missing first attack while both seats continued receiving live frames. Lobby/focus releases could retain a higher packet number while the match-start callback rewound the client counter. If a late release reached the new authority first, the host's subsequent packets were correctly rejected as stale. `joinRoom.sendInput()` now owns the counter, preserves it through starts/rematches and resets only when constructing a replacement physical socket. Both ordinary controls and focus releases use it. Server ordering and physical-press deduplication remain unchanged.

The multiplayer readout and preparation fixes address observed diagnostic/UI gaps. The transport change addresses a reproduced admission-ordering defect. **Verification of Michael's original physical Mac-host/mobile-guest symptom remains open.** The reproduced sequence reset can suppress host packets, but the exact failing Mac/phone session was not captured; the observation that movement remained possible is not fully explained by this receipt alone.

## Measured CPU result

The final original-rig comparison preserves all **362 pose/contact outputs** across eight rigs, ordinary movement, strikes, paired holds/slams, size mismatches, interpolation, rewinds, changed poses at the same tick and motion-policy changes. It uses Node 24.24.0, two warmups and five alternating measured rounds per sequence, totaling 830 measured poses per source. All 25 corresponding round means improved.

| Sequence | Baseline mean | Candidate mean | Mean reduction | Baseline p95 | Candidate p95 |
|---|---:|---:|---:|---:|---:|
| Movement, guard and strikes | 58.486 ms | 54.250 ms | 7.24% | 111.705 ms | 94.544 ms |
| Paired Slam | 55.262 ms | 51.612 ms | 6.61% | 74.259 ms | 68.066 ms |
| Rear hold | 46.878 ms | 45.110 ms | 3.77% | 59.605 ms | 65.219 ms |
| Small/large Powerbomb | 69.019 ms | 66.050 ms | 4.30% | 181.527 ms | 155.213 ms |
| Large-rig Slam | 51.451 ms | 49.400 ms | 3.99% | 78.940 ms | 78.225 ms |

The rear-hold p95 worsened despite a lower mean and median. The large Powerbomb tail remains substantial. These are executor CPU measurements with no renderer, GPU, browser hair-filament construction or actual input. They establish an incremental computation improvement, **not an M2 FPS gain or stability acceptance**. The [profiling guide](../PERFORMANCE-PROFILING.md) records algorithm bounds, exact module hashes, all means/medians/p95 values, reproduction and rejected experiments.

The separate versioned face-geometry/SAT cache has 11 passing synthetic equivalence fixtures. It is retained outside the runtime candidate because full-rig equality and performance are unmeasured. It is not included in the savings above.

## Multiplayer observations

The current in-memory RingRoom fixtures exercise the real admission and command logic with fixture sockets. They cover the host's first post-admission edge, independently reused press IDs, guest-only resume, preserved host history and ignored stale sockets. The combined room/owned-readout run passed 10 tests. This is distinct from actual transport or physical-device evidence.

Two fresh native Mac browser connections allowed the host and guest to attack. In a separate Backstage Fight Club trial with King/Queen, the very first host J press after its loading overlay cleared produced **Out of reach · Circuit Jab** at 4:59. That is a started miss, not a hit. The old stats line still said sent, unconfirmed, illustrating the readout gap. This is a two-connection Mac observation, not a physical phone reproduction or full animation acceptance. An earlier longer trial contained unexpected additional inputs and is not counted as a controlled attack sequence.

Four retained local Chromium/SwiftShader baseline attempts have explicit failures:

| Attempt | Result | Boundary |
|---|---|---|
| Cold start | Failed initial lobby deadline before any attack | The new case's initial lobby wait was then changed from 5 to 30 seconds; action and screenshot deadlines were not relaxed. |
| Guest startup | Guest preparation exceeded 60 seconds | No attack acceptance was established. |
| Host acknowledgment, traced | First host Punch was sent; no terminal receipt was observed within 10 seconds | Trace showed intervals up to 18,387 ms and GPU readback stalls. |
| Immutable baseline, no continuous trace captures | First host Punch was sent; no terminal receipt was observed within 10 seconds | Host observation ended at tick 736 while the guest reached tick 1,952, with timestamps only 1.271 seconds apart; page observations arrived in bursts. The readout showed 5,940.5 ms mean / 17,533 ms p95 and 6,295 ms input queue time. |

The fourth attempt uses immutable baseline frontend and Worker files, independent browser contexts, actual keyboard/emulated touch, full High detail, normal motion and unchanged render dimensions. Continuous trace screenshots and DOM snapshots were disabled; retained traces confirm zero screencast/snapshot records. Both pages nevertheless logged ReadPixels stalls, so trace capture alone does not explain the rendering failure. The game's quality and attack deadline remained unchanged. The divergent observed streams show delayed page progress, but do not identify the original physical-device failure or prove that an attack was processed by authority. Candidate and baseline results must remain separate.

A subsequent real-socket case without a renderer isolated a separate failure. Its first attempt failed an incorrect fixture assertion that all opponent receipt history must be absent; Rules 39 intentionally shares ordinary attack acknowledgments while redacting private commands. That failed run remains retained and supplies no attack conclusion. After correcting the assertion to the established projection contract, immutable baseline authority accepted the guest's Kick at tick 1 in 87 ms, while the host's reset-sequence Punch had no decision within 10 seconds. Both observers received 151 frames through tick 600. The fixture sent lobby neutral sequence 400 followed by reset sequence 1. This is an executed transport counterexample, not an FPS measurement or proof of the complete physical-device symptom.

## Qualification and delivery

At this receipt's initial preparation, the combined candidate production build passed. Its final clean-source Node, browser and actual HTTP/WebSocket results are pending. The public-room bug and native M2 performance comparison are open. No current-batch main publication or deployment is claimed by this preliminary receipt.

The connected native baseline observed 16–17 fps in the matched Ten kicks setup at High detail and a 3024 × 1436 drawing buffer. Browser adapter/acceleration was not attested. The [profiling guide](../PERFORMANCE-PROFILING.md) distinguishes the verified frontend asset-manifest association from the manually deployed Worker's unresolved edge-source identity.

The complete F00–F10 engineering handoff remains open. The isolated checkout retains 779 historical skip-worktree paths and an unmaterialized heritage gitlink. Full move/visual acceptance, original freeze recovery, native full-quality endurance, physical keyboard/controller/touch, WAN/soak and rollout/rollback have their own required evidence. No overall stability percentage is derived from the component test count or CPU reduction.

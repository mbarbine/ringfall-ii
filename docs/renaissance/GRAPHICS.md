# Renaissance graphics and Film Studio

The starting revision for this candidate is [36360d7c3ef2388c12bf90bdb5ee55cedfca2832](https://github.com/mbarbine/plathorm-FRWF-2/tree/36360d7c3ef2388c12bf90bdb5ee55cedfca2832). The selectable paths are [GPU Arena](../../gpu-arena.html) and [Render Lab](../../render-lab.html). Run them at `/gpu-arena.html` and `/render-lab.html` on the same origin as the game. The match desk retains its default WebGL renderer and the historical renderer loaders. Deployment and release approval remain with Michael.

## Play and review

1. Pick a singles pairing, one of the five existing venues, a difficulty, a renderer and a profile. Auto prefers an initialized native WebGPU adapter and falls back to WebGL 2. The explicit native choice surfaces errors for diagnosis.
2. Start the bout. Focus the canvas for keyboard play or use touch or a gamepad. Choose Auto tracking, Apron, Hard cam, Corner, Crane or Ringside. Mute disconnects the current mix and stops scheduled voices. Reduced motion combines the operating system preference and the local switch. The blood switch controls both the rig and venue effects.
3. Open **Instant replay**. The local clock pauses. Select an observed contact or the full recent buffer, step either way, or use the frame slider. Full pair, Reverse, Crane and Detail follow the selected exchange. Free camera uses orbit, elevation and distance. Set in and out points and play at quarter, half or normal speed.
4. Save a still, or use **Save silent video** where the browser exposes a supported encoder. Recording is limited to the selected cut and the existing 64 MiB canvas recorder. No microphone, upload, replay-library write or sharing route is involved. The recorded video follows browser pacing. Hidden tabs and cancellation discard an unfinished recording.
5. **Back to bout** restores the paused match. **Resume** continues from its original tick. **End bout** retires the arena, keeps the last diagnostic report in memory and releases the PWA maintenance gate.

### Edit camera cuts

Open **Camera cuts** in Film Studio. Choose a camera for the first shot, move the frame slider to the start of the second shot, then choose **Add cut**. Focus returns to **Replay camera**. Select an angle or set the yaw, elevation and distance under Free camera. Each camera change applies to the entire selected shot. Use **Jump to shot** to revisit its first visible frame. The strip below the timeline marks the active shot.

**Join previous** extends the preceding shot. **Undo edit** reverses up to 16 recent camera edits. Trimming and switching highlights preserve the rest of the same eight-second buffer. Even a trim that starts inside a shot retains that camera. Clear the trim to see all boundaries or join a shot to a predecessor outside the current trim. The [camera track](../../src/gpu-arena-cuts.js) holds at most 12 shots. Leaving Film Studio discards the edits.

Playback and silent capture use the same tick boundaries. If a display frame would cross two cuts, the editor submits the first frame of each in order. Browsers can still drop encoded frames. A lens change resets camera tracking and the native shutter history without reallocating the whole film pipeline. Diagnostics include the visible shots and their camera values. Admission requires both renderers, trim and undo, actual export, unchanged bout and event history, layout and accessibility review. The default match desk, recorded tapes and room clocks have no dependency on this editor.

### Render every frame

Use **Save silent video** to record playback as it runs. For a frame count you can inspect, choose **Render every frame** in Film Studio when WebCodecs is available. This produces a silent VP8 WebM using the playback resolution. A still on Capture can have a larger resolution. Keep the tab visible. If the browser rejects the VP8 configuration, use the live recorder or a smaller profile.

- Normal, ½ and ¼ speed encode every inclusive tick at 60, 30 and 15 frames per second. A trim of ticks 120 through 264 writes 145 frames at any of these speeds.
- Export seeks the verified cut and copies the canvas before presentation. It waits for encoder capacity. Each camera boundary requests a key frame. The local WebM writer places a keyframe seek index ahead of the clusters and checks order, count, display flags and keyframe dimensions. Check the saved file separately for decodability and visual continuity.
- **Cancel export**, tab hiding, loss of the renderer, an encoder error, a changed drawing buffer or a missing sample prevent a partial download. Output is limited to 481 frames, 64 MiB and three minutes of rendering. The live card, physical input list and event history remain paused. Playback exports never use the microphone, other tracks, a network muxer or a replay-library write.

For a browser exercising both backends, set `FRWF_REQUIRE_WEBGPU=1` and `FRWF_REQUIRE_FRAME_EXPORT=1` and run `npx playwright test tests/browser/gpu-arena.spec.js --workers=1`. The attached WebMs include separate seek and luma measurements. Check the decoded count, dimensions, timestamps and keyframes independently with `ffprobe -v error -count_frames -show_streams -show_frames -of json FILE.webm`. A file with a valid header and missing pictures does not pass.

### Local bookings

The Player and Opponent lists keep the original roster and the Chad versus Dale default. Both also offer the touring King of England and Queen of England from the [original card](../../src/royal-card.js). Each uses the supplied portrait and the same six-field design as the main game. These are singles bookings under the selected venue and difficulty. Choosing the touring pair does not enable the main game's special entrance or brawl format.

Choose **Create local wrestler…** in either list. Enter a ring name and choose a base wrestler, movement, build, gear color and trim. Movement and build are independent of the base. The build readout shows the stat changes before the existing game limits apply. Both seats can use the same base. The [editor](../../src/gpu-arena-cast-ui.js) previews a bundled portrait. The rig wears the chosen gear in the bout. Invalid designs block the start and focus the first incomplete seat.

Each seat has a separate draft in this page. Switching to a different wrestler preserves it for re-selection. Clear the draft to reset just that seat, or reload to reset both. The editor uses the [existing validator](../../src/creations.js) without reading a community roster, saving a profile or submitting a wrestler. Editing works offline after the page loads. Install the offline game files before disconnecting to load uncached venues, portraits and rigs.

The [booking adapter](../../src/gpu-arena-cast.js) resolves each choice to an original base ID and a canonical design or null. The WebGL and WebGPU hosts pass the resulting match options into the existing Arena, including after renderer recovery. Preparation checks the fitted creation against the recorded design and the player. The same check supplies `presentation.cast` in live and replay diagnostics. Its match flag describes the bound fields. Visual review of the rendered gear is still required.

**Local name privacy.** The live HUD, gear and arena signs can show a ring name. Photos and videos preserve what the camera sees. Diagnostics mark local seats in `privateSeats` and substitute null for each private design. They retain the public base IDs and suppress board, ribbon, apron and fan sign text, including clipped or capitalized variants. Renderer error messages become generic in those reports. Ending the bout retains this filtered report. It cannot recreate the private design.

## Architecture

[Presented audio](../../src/gpu-arena-cues.js) follows each fitted boot's transition from swing to stance and the jaw effort envelope. It suppresses discontinuities and replay cuts. Camera-right and distance control stereo placement and attenuation. The floor profile colours each step. The match result rings a short final bell. Muting, opening review or leaving the page retires the active graph including any scheduled tail. Diagnostic counts describe emitted cues and cannot verify speaker output.

[The host](../../src/gpu-arena-presentation.js) injects an initialized renderer and drawing-buffer policy into the current [Arena](../../src/arena.js). Both paths load the real card, venue textures, equipment, official, responsive deck, crowd and original rigs. The preparation pose populates visible geometry before asynchronous compilation. A presented camera record requires advanced renderer counters, submitted draws and geometry. Scene, lens, textures, probes and actors have explicit release paths. The caller retires its renderer separately. An Auto device failure pauses the bout and attempts to bind the same match to a fresh WebGL renderer. Recovery requires Resume. No new authority seed is generated.

[The native materials](../../src/gpu-arena-nodes.js) use Three.js TSL to generate WGSL for fitted facial motion, gaze, blink, condition-dependent skin roughness, cheek bruising and blood, woven kit detail, referee stripes, contact shadows, instanced gallery movement and haze. These graphs read the existing posed attributes, UV influences, individual arm hinges, garment loads and original maps. Three moving per-seat streams share a single vertex binding on WebGPU. The scene reuses the venue's HDR radiance through a half-float filtered reflection probe. Source materials are restored before ownership returns to the venue and actors. See [Three.js standard node materials](https://threejs.org/docs/pages/MeshStandardNodeMaterial.html), [prefiltered environment maps](https://threejs.org/docs/pages/PMREMGenerator.html) and the [WebGPU specification](https://www.w3.org/TR/webgpu/).

The [tracking director](../../src/gpu-arena-director.js) evaluates five same-side headings using fitted heads, chests, pelvises, hands and feet. It measures screen spacing, cropping, post and referee occlusion, continuity and recent contact. Axis reversals and camera positions inside a post are ineligible. Reconsideration waits for a quiet exchange and a 12-tick hold. A critically damped spring caps the correction at 0.52 radians per second. Authored lifts, pin counts, fixed angles and reduced motion leave tracking disabled. Existing final clearance and sightline checks still run. A score is a framing heuristic. Human inspection remains necessary for contact visibility.

[Instant review](../../src/gpu-arena-review.js) stores the last 480 authority ticks plus one checkpoint interval of ordinary local commands. It retains at most 17 detached checkpoints at 30-tick intervals. Opening a cut replays those commands and checks the canonical replay state and observed event list at each checkpoint and the live endpoint. Missing input or a mismatch blocks review. Scrubbing uses a private cursor and returns a detached copy. Commands, checkpoints, highlights and edits are process-local. The film desk never submits replay input to the live simulation.

## Quality and frame pacing

| Selection | Maximum output width | Arena detail | Lens |
| --- | ---: | --- | --- |
| Compatibility | 720 | Performance | Direct |
| Performance | 1024 | Performance | Direct |
| Balanced | 1280 | Auto | Linear composite with an output transform when supported |
| Cinematic | 1920 | Cinema | HDR when available |
| Ultra | 2560 | Cinematic | HDR when available |
| Capture / Film Studio | 1920 live, 3840 paused review | Cinematic | HDR when available |

Displayed dimensions are drawing-buffer ceilings, subject to CSS size, device limits, motion preferences and optional scaling. The inner HDR target has its own bounded pixel budget. A 3840-pixel output does not establish native 4K shading. Auto starts with a conservative device profile based on coarse input, reported cores and memory. Adaptive resolution gathers 120 foreground intervals, defers changes during actions, buffered orders, locks, counts and recent events, and moves in eighth steps between half and full resolution. Recovery requires three clean windows. Cooldowns follow each change. Profiles and the 60 Hz fixed clock remain independent.

Both cinematic lenses offer grade, vignette, a bounded scene exposure meter, bloom, grain and replay-only background focus beyond the farthest fitted body landmark. The [native lens](../../src/gpu-arena-film.js) additionally offers half-resolution ground-truth ambient occlusion, temporal reprojection AA in live play and a five-sample velocity blur in moving review. Temporal AA and velocity blur are opt-in. Reduced motion suppresses the variable exposure, bloom, grain, focus, temporal AA and blur. WebGL uses spatial antialiasing on supported higher profiles. No ray tracing, real-time global illumination, screen-space reflection equivalence or complete backend shader parity is claimed. Hair, garment, tattoo, portrait, signage and crowd details still require paired visual review.

### Comparing display colour

Balanced WebGPU applies its output transform to the composited frame. [Balanced WebGL](../../src/gpu-arena-output.js) now draws the real Arena into an RGBA16F target and runs the same ACES exposure and sRGB transfer after blending. This requires renderable half floats and four samples on the device. Otherwise the original direct WebGL path remains available. The comparison counts every submitted triangle including the colour transform. It rejects different workloads even on an identical device, camera and match. An unmarked buffer keeps its full pair, reverse, crane, detail and orbit views without creating a contact in the record.

## Measurement and promotion gate

**Diagnostics JSON** records the card, observed commands, resolved receipts, dropped wall time, recent frame intervals, step and render-submit CPU samples, available GPU timings, profile changes, viewport, geometry, current camera landmarks, official and crowd evidence. Input timing starts at an admitted browser edge or controller poll. The end of the measured path is CPU submission of a frame after action start. Compositor display time remains unmeasured. GPU sampling uses WebGL disjoint timer queries or native timestamp queries where available. Unavailable timing is distinct from zero latency. Reports and exported stills stay local unless the player chooses to share them.

For the full-scene comparison select **Full FRWF Arena · Balanced**. Both renderers use seed 418001, Chad and Dale in the FRWF Arena, a fixed viewport and the same command sequence. The first 30 frames warm up. The next 120 capture intervals and submission CPU times. Comparison requires identical tick, draw count and triangle count throughout the measured window plus an equal terminal replay state. Different backend render passes can legitimately yield a different workload. Run both orders at each resolution and retain both reports.

The focused qualification commands are

```sh
node --test --test-concurrency=1 tests/gpu-arena-*.test.js tests/arena-runtime.test.js tests/cinema-lens.test.js tests/pwa-secondary.test.js tests/render-lab-benchmark.test.js tests/presentation-render-lab*.test.js tests/presentation-cinema*.test.js
FRWF_STATIC_PREVIEW=1 npx playwright test tests/browser/gpu-arena.spec.js tests/browser/gpu-arena-cast.spec.js tests/browser/render-lab.spec.js
```

Use `FRWF_REQUIRE_WEBGPU=1` to make absent native hardware a failure on the hardware lane. The browser specification attaches local PNGs for review. Software rendering can establish functional behavior only. Verify repeated rematches and device loss, 60 FPS Balanced on the M2-class reference, at least 30 FPS on each admitted mobile device, and p95 input-to-action at or below 100 ms from measured runs. Preserve the regular game's reference dimensions and all existing [engineering gates](../TESTING.md). Inspect first contact, load, release, landing, recovery, prone and exterior views, crowd and referee clearance, reverse angles, reduced motion, mute with scheduled voices and blood off before promotion.

These are qualification requirements. The implementation itself establishes no pass, native hardware performance result, visual sign-off or production release. Exact candidate evidence belongs in the engineering receipt. Rollback is to return to the ordinary match desk, or choose WebGL and disable additional effects in the experimental arena. No save migration or authority rollback is required.

## Offline paired measurement

From a clean checkout with its own completed build, use a fresh output directory outside the checkout. The runner never builds or writes Git state. `--root` can identify a separate clean baseline checkout. Its built Render Lab must expose the matching full-scene and untimed still fixtures and both requested widths. Older builds without these capabilities report the missing fixture. A stock deck or stock-material run cannot stand in for the full scene.

```sh
node --test tests/renaissance-render.test.js
node tools/renaissance/render.mjs --root . --revision "$(git rev-parse HEAD)" --out /private/tmp/frwf-render-observation
```

The runner launches Chromium with the same Metal preference on Apple Silicon as the browser suite. `FRWF_CHROMIUM` can select a local executable. `FRWF_SWIFTSHADER=1` requests a software run. Each page uses a fresh browser context with service workers blocked. A Playwright request route serves only the chosen build's inventory-checked files under a loopback origin. There is no HTTP listener, public endpoint, GPU emulation by default or modification of the browser clock. The runner checks the clean Git revision, PWA inventory and used asset bytes again at the end. A measured page must report the same compiled revision as the checkout.

The first four retained JSON files cover 960 × 540 and 1280 × 720 at a pixel ratio of 1, with each backend first at each size. The 60 Hz target, 30 warmup frames and 120 timed frames remain fixed. Two further JSON files cover separate untimed still runs, one per size. The PNGs show the opening, the first observed player strike result or an explicitly labeled tick-30 exchange, and 24 ticks later. The runner checks the authority state, tick, drawing-buffer dimensions, image content and file identity before pairing views. A missing adapter still permits WebGL data and unpaired images. Captures and encoding never occur in a timing window.

The desk input is `render.json`. It records `kind=renaissance-render`, schema 1, revision, build and inventory hashes, browser, hardware classification, the four timing rows, raw report digests, screenshot records and errors. Each row supplies both backends' status, reported adapter label, frame p50 and p95, CPU and available GPU p95, counts of frames, late frames, draws and triangles, terminal state digest and comparison status. Screenshot records include relative paths, file and authority digests, backend, phase, dimensions, tick and pairing state. The original downloadable JSON files remain alongside the summary for independent review.

A missing native adapter, unknown or software device, unequal submission workload, stale revision or absent paired screenshot prevents a complete observation. Hardware classification uses the renderer's reported adapter information and fallback flags. It cannot attest to a physical device independently. `--require-hardware` sets a failing exit code for an incomplete observation. Runtime and integrity errors always fail. Completeness describes evidence coverage only. Frame budget, motion quality and owner approval remain separate decisions.

## Original versus candidate WebGL stills

The [external comparison](../../tools/renaissance/comparison.mjs) can measure the untouched original even though it predates the full-scene Render Lab. Use two distinct clean checkouts. The original must be exactly `884073e25a53d8befb68b9af8e20600486beaa93`. Run from the candidate with its locked dependencies installed. Neither checkout needs a `dist` directory. The output must be a new directory outside all checkouts.

```sh
node --test tests/renaissance-comparison.test.js
node tools/renaissance/comparison.mjs --baseline /path/to/clean-original --root . \
  --revision "$(git rev-parse HEAD)" --out /private/tmp/frwf-webgl-comparison
```

The same external browser entry and action recorder are bundled in memory against each checkout's own current Arena, original rigs, house lighting, lens and match authority. The runner checks Git object bytes, dependency versions and the digest of the shared Three.js inputs. It admits tracked local images and models through a Playwright route, blocks service workers and leaves both checkouts untouched. The Chromium selection and optional software override match the Render Lab runner.

The original runs first. Each of the four passes starts in a fresh browser context with seed 17, Chad and Dale in the Dome, Cinema, full motion and blood on. Hard cam and Ringside each follow the entire exchange with one ordinary Arena draw per 60 Hz tick. A legal approach, grapple and slam produce the Dockyard Slam. Later passes replay the original command pairs. Each must reproduce the complete canonical replay state and event history through the first tick with both wrestlers ready. The harness checks each detached state again after drawing it.

| Still | Observed point |
| --- | --- |
| Opening | Tick zero |
| Approach | Last tick before the grip |
| First contact | Grip event with reciprocal grip and held targets |
| Load | First throw stage at or above 0.51 with full support |
| Release | First stage at or above 0.81 with zero authored hand support |
| Landing | Recorded powerslam hit, health loss and down state |
| Prone | Receiver still down 12 ticks after the hit |
| Recovery | Both wrestlers ready again |

The grip and support markers select review frames. Visible palm contact, deformation, weight transfer and clean separation still require inspection. Hard cam and Ringside retain their own damping histories. Within each pair, matching requires the same tick, authority, world matrices for both rigs, camera transform and projection, lights, exposure and studio controls.

The 1280 × 800 CSS viewport at device scale 1 produces 1600 × 1000 Cinema drawing buffers. Each PNG comes directly from that buffer during the draw task, without resizing, retouching or overlays. The original lens samples live time for grain, so matched controls can yield different PNG bytes. The runner reports byte identity separately. Capturing stills supplies no timing evidence.

The private directory retains 32 PNGs, `commands.json`, `controls.json` and the local evidence desk input `comparison.json`. Each pair records both relative filenames, hashes and control agreement. A missing shot, changed dependency, authority drift, mismatched control or integrity failure prevents completion. A partial output can identify the failed stage. Keep it separate from completed observations. The comparison covers the ordinary WebGL path. Native WebGPU, replays with cuts, mobile devices, reduced motion and visual approval have separate gates.

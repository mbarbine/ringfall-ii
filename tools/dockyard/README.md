# Dockyard Motion Lab

An offline engineering viewer for the Dockyard Slam and its reversal. Start in the repository root with the locked Node dependencies installed. This tool loads the production GLBs and the existing 60 Hz engine on loopback. It has no entry in the production build, no upload endpoint and no training or release action.

```sh
node tools/dockyard/serve.mjs
```

Open [Motion Lab](http://127.0.0.1:4179/) in a current WebGL2 browser. Stop the local server with Ctrl+C. Use an alternate port as the first argument if needed.

## Inspect a movement

Choose Slam or Reversal, the initiating seat, and either a walk-in or a close start. The opening view pauses during the lift or switch. Jump to Approach or drag the slider to zero to see the entire take. Space plays, arrow keys step by one tick, and the chapters land on actual events. Drag to orbit, shift-drag to pan, or scroll to zoom. Automatic cinematic and face modes own their framing during playback. Switch to Ringside for manual control. Reduce motion removes automatic cinematic motion and rate changes. Blood is off.

Start at 1×, then inspect slow motion, reverse, low, overhead and face views. The local review stage uses custom lights, mat and guide layers. It is separate from the live arena camera. The cinematic option reads the existing highlight timing curve. The replay continues through both recoveries and 18 more ticks even when the highlight ends earlier.

- **Original fit** shows chronological `poseCard` solves cached before any review corrections.
- **Source guide** requires an attached packet. The lime model is the upstream candidate in its own frame. The image overlay uses cyan for manual image observations and amber for inferred landmarks. Missing landmarks are omitted. Inspect individual joint provenance in the inspector. No calibrated camera or physical contact is implied.
- **Support fit** adds constrained foot IK to the guided pose, or to the engine when no eligible guidance exists. The nearer boot on a stationary, upright, non-rear dome stance is an assumed support only within 18 mm of the bind-ankle plane. Gaps greater than 1 mm can be corrected. Reject an endpoint miss above 1 mm, excessive joint change above 0.16 rad, or worsening error. Preserve the airborne receiver, prone recovery, opposite leg, hand orientation and pair authority. The measurements use an ankle proxy, not a skinned sole mesh.

**Review hold for G02.** The AI Training author reported an initial 7.1% jerk increase for the short grounded guide. [658a3ee](https://github.com/mbarbine/plathorm-FRWF-2/commit/658a3ee838d6a68568279e75505a96055f9049bf) reports 12.19% lower supported-body jerk against the previous output after scoring post-grounding. The private before/after jobs are required to verify either result. Do not combine the percentages. The inventory compares iterations 1 and 2 within one export. It separately retains the scaled-proxy delta, selection scope and source-window metrics where supplied. Missing fields remain null. Neither smoother guides nor the Dockyard ankle estimates qualify source fidelity or contact.

## Where the motion paths meet

- [Video intake and candidate generation](../refinement-video/README.md) owns the original PTS, image measurements, cut and crop records, supplied annotations, gap ledger, optional support assumptions, BVH conversion and 60 Hz proxy exports. Its [viewer](../refinement-video/viewer.html) reviews the reference geometry with embedded crops. The author reports 61 pose-guided frames out of 2,161 decoded frames (2.82%), 12 silent exports and nine candidates. The private v2 Library package, execution report and corrected G02 preview are absent from the tracked tree at 658a3ee. Run the inventory on an authorized job to establish actual counts. A source-linked tick can include inferred 2D, authored depth and unobserved joints. A generated entry, continuation or reset supplies no new observation.
- The [native adapter](../refinement-video/runtime-adapter.mjs) replays a scripted throw. The [comparison](../refinement-video/compare.py) joins E01 to that fixture using authored phase anchors. It has no evidence of move equivalence. The [original GLB inspection](../../docs/evidence/ai-video-pipeline/NATIVE-RIG-INSPECTION.md) maps 15 of 46 joints by name. The abdomen, 30 finger joints and axial twist still require a native solution.
- Dockyard separately drives the legal Slam and reversal through both recoveries. It reuses the game actor builder and paired pose solver, and joins a verified reference only through an explicit reviewer binding. Seeing the game's skinned procedural pose alongside a proxy does not establish full skinned retargeting of the proxy. The optional wrist guide and foot fit are bounded presentation experiments. This viewer accepts local media only. Successful synthetic playback cannot qualify the private exports.
- The [fitted atlas](../combat-fitted-review.mjs), [grip continuity](../grip-continuity.mjs), pose, handoff, pair and foot-slide audits cover different slices of the game. Existing [capture requirements](../../docs/FRWF-CAPTURE-PRODUCTION.md) and [training gates](../../docs/REPLAY-RETENTION-AND-TRAINING.md) still apply. No exported guide, simulated episode or review judgment enters a training cohort here.

## Local video and candidate workflow

For video alone, select **Add local reference**, an authorized local video and its original deadline. Confirm current review permission. Set Event at to the clip-relative time in seconds of the impact or reversal. The comparison uses one manual time anchor and the original video aspect ratio. Alignment is approximate. Null or out-of-range video time hides the image.

For the timestamp-linked comparison, use an existing complete [video job](../refinement-video/README.md). Keep input media, job folders, associated rights records and packets outside Git in private storage. Use the same Python environment and packages as that job. Never transmit the files to a service. Run the inventory before choosing a clip.

```sh
python -B tools/dockyard/packet.py /private/job --inventory
python -B tools/dockyard/packet.py /private/job --clip CLIP_ID --event slam \
  --anchor CANDIDATE_FRAME --seat 0 --actors ACTOR_FOR_CHAD ACTOR_FOR_DALE \
  --rights-ref OPAQUE_PERMISSION_ID --out /private/new-packet.json
```

Substitute verified values. Choose the event and a source-linked, zero-based frame of the candidate manually. A temporal anchor is a comparison choice and does not establish move equivalence. Use `--event reversal` and/or `--seat 1` for the other fixtures. Never reuse a comparison across different roles. The packet and original video can be attached together. The selected video must match the original SHA-256. The input budgets are 512 MiB for video and 32 MiB for JSON. Attach only trusted packets from the verified job. The local file digest checks identity, not consent.

Unknown near/far anatomy defaults to visualization only. For a reviewed side view, explicitly specify e.g. `--near left right` in Chad/Dale order only when both identities and that anatomical mapping have been verified. This enables a limited wrist experiment during free ready movement. It maps wrist position relative to projected head and pelvis, retains fitted depth, rejects gross discrepancies over 35 cm, limits requests to 35 mm, and preserves joint lengths and hand orientation. It never replaces an authoritative grip, throw or impact. Unsupported points and other phases use the procedural motion.

Use `--hold 12 13 14` to exclude ambiguous original source frames, including uncertain crossings, rapid changes or unverified contacts. Use a smaller `--max-gap` in seconds where appropriate. Default 50 ms permits adjacent 24/30 Hz intervals and excludes longer elapsed gaps. No extrapolation or interpolation across absent endpoints, changed clip IDs, cut guards, timestamp gaps or held samples. Unknown source motion stays unknown. Correct manual anchors in a new authorized reference version with the original deadline and regenerated checksums, then rerun the job. Existing interpolations never become manual observations.

The converter checks job inventory, expiry, source and roster identity, joint order, rigid lengths, swing normalization, sample clock, actor continuity and fill masks. It samples decoded PTS for fractional source indices and subtracts the initial PTS for browser time. Generated entry and reset samples have no source image. Imported proxies retain upstream assumptions, including any prior filtering. The guard policy limits new alignment and guidance, and cannot undo defects in upstream fitting. Coverage counts source frames once per named track. Duration stops at the last decoded PTS. Treat unavailable camera export on VFR separately from measured timestamps. Review the original video for non-square pixels, edit lists and rotation. Browser decoding and seeking are approximate.

Remove the reference on withdrawal. The viewer clears it at the evidence deadline when running and checks on visibility return. A browser cannot delete outside files or independently verify rights. Delete private inputs, copies and derived outputs by their applicable original deadline. Do not renew expiry, use this path for player replays or feed this data to training.

## Export and validation

```sh
node tools/dockyard/dataset.mjs test-results/new-dockyard-run
node tools/dockyard/variety.mjs
node --test tests/dockyard/episode.test.mjs
python -B -m unittest discover -s tests/dockyard -v
PYTHON=python FRWF_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/dockyard/browser.mjs
```

The last two commands require FFmpeg with libx264, FFprobe and the pinned video dependencies. Browser tests generate a temporary synthetic two-person guide over a test pattern, exercise actual Chrome decoding, and leave local screenshots under `test-results/dockyard-browser`. The test compares rewind pixels with tolerance for GPU rounding and checks exact fitted landmarks separately.

For the optional five-stage regression, set `FRWF2_NATIVE_SOURCE_MANIFEST` to an independently verified [runtime source manifest](../refinement-video/README.md) matching this checkout when running the browser test. It uses the E01 slot for a labeled synthetic fixture, checks the comparison input digest and non-equivalence flag, then checks embedded source seeking and playback in the upstream viewer. No private take is required.

The dataset command writes four exclusive JSON files. Each `frwf2.dockyard.episode.v1` binds revision, card, seats, seed, legal commands, incremental events and receipts, complete state digests, fitted world joints and rotations, derivatives, correction offsets, gaps and diagnostics. Only scripted engine episodes are accepted. The validator reconstructs the same card and rejects duplicate episodes, split leakage, malformed derivatives and altered evidence. Digests cover JSON before adding the digest field. Derivatives use backward differences at 60 Hz and null history. Simulation quantities do not measure performer forces.

### Pilot observations on the 511ada0 game sources

| Walk-in | Event tick | Both ready | Peak support proxy before / after |
| --- | ---: | ---: | ---: |
| Slam, seat 0 | 95 | 262 | 13.319 / 0.367 mm |
| Slam, seat 1 | 95 | 263 | 13.319 / 0.367 mm |
| Reversal, seat 0 | 34 | 119 | 4.740 / <0.001 mm |
| Reversal, seat 1 | 34 | 119 | 4.464 / <0.001 mm |

The pilot retains suspected early foot slide at tick 2, a fast handoff at tick 25 and additional handoff warnings at reversal recovery tick 119. Check those transitions before any runtime proposal. The throw event has no separate stamped contact. The face view still shows stylized hair, skin and facial detail. Native gameplay, performance, human realism, competitor comparisons and release qualification remain separate.

Fight Lab compares classic and the existing variety strategy on five reciprocal pairs plus 24 evaluation pairs with different seeds across five venues and three difficulty levels. The baseline had nine unique openings in ten bouts. The evaluation had 47 unique openings in 48 bouts under either strategy. Mean control changes increased from 16.19 to 16.96, while mean move families fell from 8.42 to 8.29. This does not justify a policy change. Seed separation here is an experiment, not admission to a participant-disjoint training cohort.

Rollback consists of stopping the viewer and reverting the isolated tooling commit. No game, archive, dependency lock or provider configuration change is required.

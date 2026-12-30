# R07 and R08 · Training and evaluating a challenger

**Implemented for local study. Qualification and promotion are pending.** The incumbent stays `brain-v1` with rules 39 and the existing difficulty table. No game option, network packet, saved opening, browser cache, deployment or remote training service selects these weights.

The learner uses the [same 60 Hz simulator](../../src/simulation.js) as the game. [Sparring](../../tools/refinement-sparring.mjs) creates a fresh CPU singles card for every bout, advances it to a real result and collects incremental [match telemetry](../../src/match-telemetry.js). No generated text, player profile, command tape or remote model supplies actions. This extends the [refinement framework](../AI-REFINEMENT-AND-SCHEDULING.md) with a separate local study. The signed producer, scheduler, proxy plan and larger qualification matrix retain their own gates.

## Run one study

Use Node 22.19 or newer with locked project dependencies and an exact clean checkout at a recorded full commit. Keep one durable local registry outside all source and deployment directories. Use an existing directory with mode 0700 and restrict files to 0600. The checkout lock serializes this command with other native studies. The CLI checks Git state, revision and tracked executable bytes before and after work.

Choose an unused six-hour UTC slot and a profile in advance. The following commands illustrate the sequence. Replace the slot if previously used. Keep the pin independently before opening holdout results.

```sh
umask 077
REG="$HOME/.frwf2-learning"
mkdir -p "$REG"
node tools/refinement-learning.mjs --action train --registry "$REG" \
  --slot 2026-12-30T18:00:00Z --profile pilot
```

Set `PIN` to the returned 64-character `pin` value. Run evaluation once, with the same Node version and revision. Save the resulting `reportSha256` as `REPORT`. A completed evaluation can still have failing checks. Add `--gate` to that evaluation to make a failed study exit nonzero. A pilot always falls below the sample-size gate.

```sh
node tools/refinement-learning.mjs --action evaluate --registry "$REG" --pin "$PIN"
node tools/refinement-learning.mjs --action replay --registry "$REG" --pin "$PIN" --report "$REPORT"
node tools/refinement-inference.mjs --registry "$REG" --pin "$PIN" --contention
```

The two final commands accept synthetic models only. The browser study requires Playwright Chromium. The optional `FRWF_CHROMIUM` variable selects a locally installed executable. Omit `--contention` for the isolated browser timing study.

| Profile | Teacher bouts | Self-play bouts | Development round robin | Paired holdout fixtures | Holdout bouts |
| --- | ---: | ---: | ---: | ---: | ---: |
| `pilot` | 12 | 36 | 36 | 15 | 60 |
| `study` | 60 | 270 | 180 | 90 | 360 |

Evaluation repeats all development work to reproduce the precommitted pin before claiming a holdout. Counts above exclude this second run and diagnostic replays. They describe scheduled workloads. Executed counts and outcomes belong in the receipt for the exact revision.

### Optional local training queue

For multiple synthetic plans, the [study queue](../../tools/refinement-study-queue.mjs) can perform the training step. Keep the same private registry and its `study-queue.sqlite` across restarts. Enqueue a fresh slot, run one step and retain the reported ID and pin.

```sh
node tools/refinement-study-queue.mjs --registry "$REG" --action enqueue --slot 2026-12-30T12:00:00Z --profile pilot
node tools/refinement-study-queue.mjs --registry "$REG" --action step
node tools/refinement-study-queue.mjs --registry "$REG" --action status --id "$ID"
```

Each step selects at most one due plan for the exact checkout. It runs a CPU Worker with a 25-minute timeout, at most 510 development bouts per attempt and no external charges. The SQLite transaction enforces one active local lease and up to 16 outstanding jobs. Duplicate registration preserves the original history. The [existing scheduler budget](../../tools/refinement-schedule.mjs) supplies a 30-minute lease and three attempts. Failure and expiry impose exponential backoff with a stable per-job offset. The third failure goes to `dead-letter`. Operators advance the queue explicitly. No trigger, provider dispatch, holdout or review runs in the background.

The existing baseline scheduler has a fixed job graph. The signed provider budget validates a different proxy workload. The study queue never submits either kind of job or consumes the private player evidence store. Motion calibration stays in the direct CLI under the source deadline.

## Connect one authorized Dockyard take

Use a new, reviewed development take compiled by [Dockyard](../../tools/dockyard/take.js) on this revision. A separate trusted operator supplies a private JSON permit after checking the underlying grant and any withdrawals. Its fields are `sha256`, `sourceGroup`, `split` equal to `development`, `expiresAt`, `trainingApproved` equal to true, `reviewed` equal to true and the opaque `rightsRef`. The SHA-256 binds the complete binary. The group binds the primary source. The rights reference and original expiry must match. The local permit records the operator's decision. A digest alone cannot establish rights or authenticate that decision.

Pass both `--motion "$TAKE"` and `--permit "$PERMIT"` to **train and evaluate** on the same grant. Use a different unused slot for this study. The [admission check](../../tools/dockyard/learning.mjs) repeats reconstruction, review and playback checks. It enforces the compiler's time window, which is at most 12 hours. Review-only material, holdouts, raw media, old research episodes and unapproved player data cannot be supplied as training examples.

[Motion calibration](../../tools/refinement-motion.mjs) measures source presentation timestamps at tie-up, lift, impact and both fighters ready. It searches ten legal Slam press ages in fresh, ordinary exchanges with Chad and Dale, then Chelsea and Wrecking Ball, in both roles. A rehearsal must produce the expected grip, lift, Dockyard Powerslam hit and full recovery. The fit minimizes total absolute error across the three phase durations. It never shortens a move or changes an animation, collision, timing window or result.

Four examples of entering the grip share one source and contribute at most 5% of the synthetic teacher mass. Low confidence, residual hand separation, sole penetration and phase mismatch reduce their influence. The pin records the phase errors, effective mass and how many quantized clone coefficients changed relative to fitting the synthetic teachers alone. Report zero changes honestly. A changed coefficient or lower phase residual alone does not establish better gameplay or physical contact.

Even a synthetic calibration take uses the restricted path. A motion-derived model stays in the native process. The private registry receives a commitment and diagnostic measurements, never its weight file or replay signals. Evaluation reconstructs the model from the original permit and bytes. Expiry, a regressing clock or changed evidence blocks further use. No admission path renews a deadline. The operator must manage the external take, permit, private evidence and backups under the source agreement and remove them on expiry or withdrawal. The CLI does not operate a background erasure service. Keep the independent seed reservation so a viewed holdout cannot be reused.

## What changes during training

1. **Demonstrations.** The unmodified CPU plays both seats. Labels are accepted punch, kick and grip starts. Features summarize committed spacing, speed, own stamina, recent outcomes, persona parameters and the existing [Bayesian intent estimates](../../src/intent-model.js). The observation clock samples every four ticks, then delays each record by the tier delay plus five ticks. The minimum lags are 19, 15 and 12 ticks on Rookie, Normal and Hard. No pending input, opponent button, future event, RNG state, fighter ID or seat number enters the model.
2. **Imitation.** The [trainer](../../tools/refinement-training.mjs) fits a three-class linear softmax with 48 full-batch gradient steps, learning rate 0.65 and L2 coefficient 0.01. Sixteen inputs and 48 coefficients use signed integers from −127 to 127 after quantization. The report includes negative log likelihood, a class-frequency reference and top-class agreement. Sequential deployment can change the states a cloned policy visits, which motivates running the resulting policy through the simulator. [Ross, Gordon and Bagnell, 2011](https://proceedings.mlr.press/v15/ross11a.html)
3. **Population search.** Each generation compares the incumbent with opposite seeded perturbations of 14 quantized units, clipped to the coefficient range. They face the same rivals on matched reciprocal fixtures. The pool includes the current selection, the initial clone, the ordinary CPU and previous generations. Equal scores retain the incumbent. The next generation rehearses the weakest selected development fixture on a fresh seed. This bounded search borrows the idea of paired perturbations from [Salimans et al., 2017](https://arxiv.org/abs/1703.03864).
4. **Independent development audit.** A round robin pairs the CPU, clone and selection. Each policy controls each wrestler in each seat. The audit reports intervention diversity, duplicate selections, win-minus-loss margins and observed cycles. These outcomes do not select the model. Small samples and identical policies can make apparent advantages uninformative.
5. **Holdout.** Fifteen roster IDs are eligible for development. Eight different IDs are reserved for the held-out cards. All three tiers and all five venues occur in the holdout. Both policies play the same seeds, seat orders, fighters and settings. The challenger controls one seat and the unchanged incumbent controls its opponent. The report preserves the baseline for each card, per-tier and per-venue breakdowns, new failures, timing, first changed trajectory, event hashes and final-state hashes.

The [tactical study](../../src/tactical-probe.js) lives in a match-local weak map. Each signal lasts one tick. It can tilt only the existing strike choice by at most 32/256 and the grip choice by at most 24/256. The normal sampler can ignore it. It cannot queue commands, displace an active commitment, spend resources, change damage, move the fighters directly, determine contact or write a result. Read counts, accepted starts and changed event trajectories are separate measurements.

## Interpret the report

Development utility weights move novelty and repertoire at 25% each, rhythm and exchange balance at 20% each and contact at 10%. It deducts 0.10 per flagged lull, slow opening, one-sided bout, narrow repertoire or repetition issue. Competitive wins and source motion residuals are separate diagnostics. A composite score can conceal defects. Inspect individual cards and new failures, including the earliest regression.

The paired statistic averages the two seat orders for each seed and resamples whole fixtures 1,000 times. The reported 95% percentile interval is descriptive. Fighters recur, and no player population is represented. The checks require at least 60 pairs, a positive lower bound on utility change, changed trajectories, active decisions, no new flags, no higher repeat rate, no worse longest lull and the existing [seat fairness checks](../../tools/fight-lab-cadence.mjs). A passing study cannot approve a deployment.

The existing refinement ledger reserves 20,000 seeds per UTC slot. This study uses offsets 12,000, 13,000, 13,800 and 14,000 for teachers, self-play, development audit and holdout respectively. The private registry reserves the block exclusively **before** the first holdout simulation, even across revisions and profiles. Leave interrupted reservations consumed. A copied or reset registry cannot enforce independence. Keep an independently timestamped commitment and audit reservations across operators. Never tune on viewed holdouts or reuse them to claim generalization.

## Model integrity, browser timing and rollback

The [registry](../../tools/refinement-registry.mjs) stores immutable, content-addressed pins, model files and reports with the exact revision, framework version, policy version, dataset commitment, training configuration, seed plan, observation and action schemas, budget, limitations, license scope and rollback reference. Keep `pin-<digest>.json`, `model-<digest>.json` when eligible, `evaluation-<digest>.json`, `inference-<digest>.json` and the seed reservation together. Conflicting bytes fail closed. The synthetic replay action reconstructs selected baseline and challenger bouts from their opening and applied signals without evaluating a model. These diagnostic traces never enter standard game archives.

The [local browser benchmark](../../tools/refinement-inference.mjs) intercepts all requests inside Playwright. It loads only the pinned synthetic model in a module Worker and validates a separate digest, canonical schema, version, 4 KiB bound and revision. The [integer kernel](../../tools/refinement-policy.js) warms up with 32 requests. The host allows one outstanding request, 1 ms of kernel time and 8 ms for delivery. Missing capability, malformed data, busy or late replies, a clock fault and shutdown all yield a neutral result. A stalled Worker is retired. No simulation or render step waits for inference.

At least 2,048 timed requests use observations actually consumed during a development bout. The browser decisions must reproduce that entire native trajectory in a fresh match. The optional [contention run](../../tools/refinement-contention.js) uses the original Render Lab ring, both skinned actors and the game simulation at 640 × 360. It runs baseline, shadow, shadow and baseline with 12 warm-up and 60 sampled frames per run. Each frame advances one fixed step. The Worker receives recorded development inputs without controlling the scene. Inspect submission counts, state equality, deadlines, frame intervals and simulation, pose and render CPU times separately. No isolated run can establish live frame rate, room timing, full-scene performance or device parity.

Rollback means closing the study and retaining the existing CPU. A future promotion needs matched independent qualification, recorded deterministic authority, player-visible motion and responsiveness evidence, multiplayer and replay checks, approved rights and retention, an owner decision and a separately reversible release. This tooling has no promote command. No user acceptance, release approval or production performance result follows from a training run.

## Optional ONNX Runtime Web comparison

The [isolated comparison](../../tools/renaissance/onnx/measure.mjs) accepts the same pinned synthetic model. Install its [locked package](../../tools/renaissance/onnx/package-lock.json) separately. The game and ordinary tests have no ONNX dependency.

```sh
npm ci --prefix tools/renaissance/onnx --ignore-scripts --no-audit --no-fund
node tools/renaissance/onnx/measure.mjs --registry "$REG" --pin "$PIN"
```

The CLI verifies the model and package assets, then encodes one in-memory ONNX MatMul graph. It transposes the 48 signed coefficients into a 16 × 3 matrix. The graph represents those integers as float32. The adapter retains the original JavaScript rounding and bias limits. No external model file or graph input is accepted. The private report contains digests, package provenance, timings and aggregate counts. Neither the graph nor the per-decision data is exported.

Each path runs inside a fresh Chromium module Worker on the same consumed observations from a development bout. The comparison cycles through up to 512 observations for 32 warm-up and 512 timed requests per path. Timing includes tensor preparation, execution, readback and bias conversion where applicable. It excludes host delivery and live rendering. Very small calls may fall below the browser clock resolution. Inspect total batch time alongside individual percentiles.

The WebAssembly run requires the dedicated single-threaded WASM bundle, its exact module and binary, and CPU results. The WebGPU run uses the pinned runtime's JavaScript WebGPU provider, requests an adapter, disables CPU fallback and requests GPU-resident outputs. It collects MatMul profiling events during eight warm-up requests, then disables profiling for timed calls. Output tensors are read back and disposed on every run. [Runtime profiling](https://onnxruntime.ai/docs/tutorials/web/performance-diagnosis.html) [WebGPU tensor lifecycle](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html) [Adapter selection](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html)

No adapter yields `unavailable`. Missing dispatch evidence yields `unconfirmed`, even if valid numbers came back. Neither status establishes parity. The report distinguishes adapter metadata from verified physical hardware. A late, mismatched or unconfirmed result counts as a neutral fallback to `brain-v1`. Use `--gate` for a nonzero exit unless all three paths have confirmed execution, exact outputs and no missed 1 ms deadline. This is a controlled diagnostic. It never selects a live provider.

[MuJoCo MJX](https://mujoco.readthedocs.io/en/stable/mjx.html) and [Isaac Lab](https://developer.nvidia.com/isaac/lab) remain candidates for separate parallel physical experiments. The current native training loop runs locally and incurs no provider charges.

For an independent, synthetic-only follow-up, [the development profile](DEVELOPMENT-LEARNING.md) uses encounter-level cross-fitting, compares different matchups before selection and reserves a separate holdout. A diagnostic probe can remain rejected after evaluation. Neither profile can authorize promotion.

## Retiring a dedicated synthetic study

For a completed local engine-simulation calibration, use an owner-only directory containing `permit.json` and a separate `registry` with one restricted pin, its one evaluation and its holdout reservation. The command accepts the optional matching `train.json` and `evaluation.json` summaries. Use `umask 077` when redirecting study output. Keep shared registries separate.

```sh
node tools/renaissance/retire-training.mjs --job "$STUDY"
node tools/renaissance/retire-training.mjs --job "$STUDY" --confirm "$REVIEWED_INVENTORY_SEAL"
```

The first command only inspects. Review its exact files, expiry and retained reservation. The second command removes just those records and permanently keeps the seed reservation binding the pin to the plan. It accepts early withdrawal or elapsed expiry without reactivating the permit. A changed file, alias, public permission, unrelated evidence, mixed registry or non-synthetic source is refused. Run while the directory is idle. If cleanup is interrupted, inspect what remains privately before continuing. The tool cannot operate on source video, other directories or backups. Handle camera derivatives separately with `tools/dockyard/retention.mjs` and their own reviewed seals.

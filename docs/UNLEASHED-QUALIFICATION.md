# Unleashed phases 0–10: acceptance and unfinished work

## Current qualification boundary

Full-scope development is authorized as of December 26; earlier frozen development checkpoints are historical. The new [refinement scheduler](AI-REFINEMENT-AND-SCHEDULING.md) records baseline evaluations and external candidate/holdout receipts but does not authorize promotion. Preserve the original release, browser/device, all-move, physical, performance and user gates. The [current state](CURRENT-STATE.md) records unresolved PWA and runner evidence.

**Current runbook:** [Testing / Playwright](TESTING.md) · [gameplay coverage](GAMEPLAY-COVERAGE.md) · [release gaps](CURRENT-STATE.md). At the December 24 audit baseline `b1f125d7`, the automated checker preserves the original 38 groups for phases 0–10 and supports the opt-in [62-group program](UNLEASHED-PROGRAM-GATES.md) through `--scope program`. The local qualification wrapper forwards a pinned detached receipt. The separate [stabilization checker](TESTING.md#engineering-acceptance-before-user-testing) accounts for F00–F10, all 539 existing IDs and sixteen stages before the full user pass. These implemented tools do not supply the missing exact-candidate acceptance evidence. Physical hardware, human/creative review and authenticated production receipts remain mandatory at their respective gates.

## Historical phase audit

This audit uses the [adopted charter](ringfall-unleashed-plan.md), not the number of PRs merged. The baseline is `a128f868b8dc56726550822f6845de2b971804cc` (#29 merged). It includes [Impact](UNLEASHED-IMPLEMENTATION.md) and the [6–10 increment](UNLEASHED-PHASES-6-10.md). Existing evidence is useful but does not automatically pass a broader requirement or certify a newer candidate.

| Phase | Existing implementation / evidence | Main remaining acceptance work |
| --- | --- | --- |
| 0 · Baseline | Archive hashes, branch comparison, selected render tests, Worker/asset verifier. | Exact complete checkout test, defect and screenshot reconciliation, all-roster visual baseline, hardware budgets and production receipt. |
| 1 · Controls | Action receipts, grounded tutorial, direct commands, mobile release and quick flick candidates. | Real five-press coverage through UI and authority for all relevant devices; full context/order matrix and distinct move inventory. |
| 2 · Animation | Procedural pose pipeline with paired and contact corrections, preserved replay timings. | Full authored motion catalog, locomotion and recovery families, retargeted production clips and review of the actual paired frames. |
| 3 · Physics | Kinematic authority, hit/contact probes, breaks and replay-stable debris. | Hybrid proof for body/grip/secondaries, hair and garment contact, ropes and mat reaction, plus real device and replay qualification. |
| 4 · Graphics | Existing Three.js renderer, quality tiers and depth-aware cinema lens. | Real GPU WebGL/WebGPU comparisons, approved hero assets with complete LOD/material passes, visual and performance qualification. |
| 5 · Broadcast | Observed-event highlights, bounded timeline, shot framing and manual/reduced-motion precedence. | Shot obstruction across arenas, share/export and reel qualification, replay controls and accessibility from the actual UI. |
| 6 · Intelligence | Opt-in local Fight Lab and immutable [Cadence result](evidence/phase6-cadence.md). | Cadence failed the reversed-seat repetition gate. Prove new offline designs on unseen fixtures and humans; no production policy promotion based on the two passing splits. |
| 7 · Consequences | Reserve and observed injury readouts; tick-indexed, planted recovery breath. | Authoritative per-region and composure consequences, pin/escape and recovery balance without breaking old rules. |
| 8 · Objects | Existing physical prop interactions plus deterministic render debris. | Full shared object lifecycle, additional locomotion/fixture interactions, AI object choices and room/replay agreement. |
| 9 · Venues and audio | Five acoustics profiles; native browser hit/miss/mute verification. | Charter venue roster, crowd variety, layers and positional acoustics, plus physical-phone listening and controller feedback. |
| 10 · World | Existing playable Showground and route following to real matches. | Walkable district with connected spaces, persistence, booking schedules and relationships; keep expansion gated on core playability. |

The [machine-readable matrix](evidence/unleashed-gates.json) defines required evidence for each group of acceptance criteria. Automated checks cannot stand in for a device, real playtest, editorial review or production receipt.

## Re-run the evidence gate

```sh
node tools/check-unleashed-gates.mjs --revision "$CANDIDATE_SHA" --receipt "$RECEIPT" --json
```

A receipt is a detached JSON file, not embedded in the commit it certifies. Set `schema` to 1, `revision` to the full SHA and `evidence` to an array. Each record names `gate`, required `kind`, `outcome` (pass/fail), `observedAt` (UTC ISO timestamp), `reference` (HTTPS link or repository-relative report), and a nonempty `summary`. Do not submit synthetic test fixtures as receipts. No receipt produces an honest inventory of missing evidence. Exit 1 means hold, exit 2 means invalid invocation/receipt, and exit 0 means all required kinds are *recorded* as passing. The runner does not verify the truth of every attestation, replace reviewer signoff, or deploy the Worker.

## Historical scoped candidate notes

The following observations retain their original scope. They do not qualify the current main revision; use the current-state ledger and each named receipt for source identity and later results.

- **Counter clinic:** Practice two real guard-to-counter exchanges. The first confirmed reply must be Punch and the second Kick; blocks, misses and expired openings do not advance it. It is local training, not a new combat mechanic or ranked reward.
- **Input trace:** Frame Stats names the last five taps and retains the authoritative start or stop decision after the fighter's bounded receipt buffer rolls over. A move starting is not counted as a hit.
- **Renderer lab:** Run `/render-lab.html` on the candidate in both backend orders. An isolated Chromium software smoke rendered the real arena canvas modules at 960 × 540 (18 draw calls, 7,536 triangles). Its WebGL p95 frame interval was 133.4 ms, **not** a native GPU target. The capability check rejected Three's WebGL fallback as native WebGPU. Game renderers are unchanged.
- **Exhibition share:** Copy a picked clip after scrubbing to the moment. A fresh tab reconstructs only the seeded public bout and the bounded recorded clip, not input or camera state supplied by the URL. The new browser round-trip fixture still needs the complete asset checkout.
- **Fight Lab:** [Reciprocal retest](evidence/phase6-reciprocal-followup.md) reproduces the first no-go and finds a fresh seat-order regression in the narrower variant. Both stay offline.
- **Booking desk:** Walk up to the Showground desk for House Spot, gym and Cup progress. Action points to an existing eligible gate instead of starting a match or adding a save requirement. This is not the proposed district expansion.

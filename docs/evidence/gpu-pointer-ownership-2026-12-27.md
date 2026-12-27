# GPU arena pointer ownership — 2026-12-27

## Scope and reconciliation

Workstream: `workstream/gameplay-qualification`. Reconciled against main `832b8dd701705e757c1f7105bbd1779479b7044b` with previous gameplay parent `f1b1a38d693177a63ed73f27a882e23154d88b5e`; integrated stabilization inspected at `0ec67793f443e4b953468d2f91e23fe50605bd1d`. Both main advancements were Cloudflare audit-only paths; no overlap with the five gameplay paths. Integrated stabilization has distinct replay/admission changes; no replacement of that branch. Previous keyboard receipt retained without modifying its observations.

## Reproduction and correction

A secondary/middle mouse or pen button can incorrectly start combat. An already-consumed pointerdown can also start a second action. When pointer capture is unavailable, release or cancellation outside the controls leaves movement held. Reject consumed and non-primary-button pointerdown (not non-primary touch contacts); listen for release/cancel at the window capture boundary as well as existing root events. Preserve independent touch contacts and keyboard/gamepad/fixed-clock behavior.

## Executed evidence

Exact source and test blobs were reconstructed from the authorized GitHub connector and checked with git hash-object. Local Node v24.11.1, real node:test runner, synthetic EventTarget component fixtures, isolated ES module package.

- Pointer regression suite against previous gameplay source: **1 pass / 3 fail**.
- Candidate pointer regression suite plus existing control, clock, keyboard ownership suites: **24 pass / 0 fail**, repeated **24 pass / 0 fail**.
- Commands: `node --test --test-concurrency=1 tests/gpu-arena-pointer-ownership.test.js` before; `node --test --test-concurrency=1 tests/*.test.js` after (isolated directory contains only these four suites).
- Source before: `d0c206351612a6bfb59b20279d51d46df8924890`.
- Candidate control source: `bc498eb1be36d8f85e15d356945d14d7c713ac0d`.
- Pointer test: `dfbaa9610b5cb864f53a505f4cb78b72ece3faed`.
- Clock source: `b81dc24870831184b93a60ee32d054aa6bd3a4bb`.
- Control, clock, keyboard tests: `0ff4a0aaf839c3286f0cf572fec811304bf1989f`, `ca8bee34252b1ca1198670f5a9a0c0dfe55c49c7`, `c1d7c28b0e55c768e3f65b1a8a4abded2170b863`.
- SHA-256 of local output: before `85c1840e4e4884ab1d82fa817e8d2f2b27061cd5ece6d3fb962bfb691e03f060`; after `fc33ff3270ada1cf6bf8fba07a3f1d1af2b069f67f2b10aee17a98923294adc0`; repeat `3ec121851c2c7c8e2ebd553ec9858073723fb816a79ee66d954cb0560c1ec0e2`.

## Qualification boundary

Actual complete checkout still unavailable: authorized git ls-remote failed DNS resolution. No current full-source capsule in returned Actions artifacts. Latest recorded main acceptance and live workflow runs failed; job log requests returned BlobNotFound, so no failure cause inferred. No full build, actual native browser/physical device, multiplayer freeze reproduction, full soak, F00–F10 or 539-ID acceptance. These are component tests, not evidence of whole-game behavior. No force update, archive/rules alteration, provider changes, or runtime production deploy. Keep runtime integration gated on full qualification.

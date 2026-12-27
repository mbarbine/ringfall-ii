# GPU arena keyboard ownership — 2026-12-27

Tested base main `8e759ac87c1032f65bad0032a3c610e466e18bc8`; integrated `c8a497bbd33e7acb0d4691cd9352abcd0d8099b5`; prior workstream `3efe86fc212f089e87d0aa98ef92f52e2cf8d2c9`. Concurrent main advancement to `dc37a5841fe3c9cf55953d5aaed4a281a2770d76` contains eight AI scheduling/tooling paths, not these GPU source/test blobs; all four original blob identities reverified, and workstream is its ancestor. Integrated branch comparison contained no changes to these GPU modules.

Reproduction: browser/OS shortcuts, IME composition and contenteditable events, native widget descendants and previously canceled keydown events can enter the GPU arena queue or be prevented by the old window handler. Protect these events before consuming them, leave Shift run and ordinary release semantics intact. The synthetic EventTarget tests reproduce this component defect; not the reported multiplayer freeze or host attack failure. No archived rules, deterministic simulation, touch/gamepad admission, mappings or deployment settings changed.

Exact local Git blob IDs (verified with git hash-object):
- Base src/gpu-arena-controls.js: 2a22b3972e70fedbb44d15336e6e404fdc19e518
- Candidate src/gpu-arena-controls.js: d0c206351612a6bfb59b20279d51d46df8924890
- src/gpu-arena-clock.js: b81dc24870831184b93a60ee32d054aa6bd3a4bb
- tests/gpu-arena-controls.test.js: 0ff4a0aaf839c3286f0cf572fec811304bf1989f
- tests/gpu-arena-clock.test.js: ca8bee34252b1ca1198670f5a9a0c0dfe55c49c7
- tests/gpu-arena-keyboard-ownership.test.js: c1d7c28b0e55c768e3f65b1a8a4abded2170b863

Node v22.16.0, isolated ES module package, real Node test runner, synthetic EventTarget fixtures. New suite on base: 1 pass / 4 fail. New suite on candidate: 5 pass / 0 fail. All three suites serial: 20 pass / 0 fail; repeat: 20 pass / 0 fail. Commands: `node --test tests/gpu-arena-keyboard-ownership.test.js` and `node --test --test-concurrency=1 tests/*.test.js` (isolated directory contains only these three suites). Repository engine requires >=22.19.0, so these are component results only. No supported-runtime receipt, full checkout, native/browser, physical device, soak, F00–F10 or 539-ID acceptance. Authorized git checkout failed DNS resolution; available artifact listing contains historical ringfall-production receipts, not a current source capsule. No access restrictions bypassed. Merge coordination and production release remain separate.

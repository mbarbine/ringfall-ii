# Experimental GPU arena input admission — 2026-12-26 ET

Integrated parent ae5f4d40a7d025c2fc95059e0430ab5f5bc4f918 (includes merged GPU clock PR #150 and edge PR #149). Source baseline src/gpu-arena-controls.js 15bed8b2203983129d5e147327692d0209a2842f; patched 2a22b3972e70fedbb44d15336e6e404fdc19e518. New tests/gpu-arena-controls.test.js 0ff4a0aaf839c3286f0cf572fec811304bf1989f. Unchanged dependency src/gpu-arena-clock.js b81dc24870831184b93a60ee32d054aa6bd3a4bb; existing tests/gpu-arena-clock.test.js ca8bee34252b1ca1198670f5a9a0c0dfe55c49c7. Verified exact local Git blobs against GitHub before execution and checked again at integration parent.

Reproduced: closed input gate still emitted gamepad actions and movement, retained queued keyboard/touch commands, accepted gamepad movement while hidden/unfocused, duplicated pointer presses and emitted held actions on same-slot replacement/reconnect. Disposal did not stop polling; a Gamepad SecurityError escaped the poll. These are controlled Node EventTarget, navigator and pointer fixtures using the actual module and clock, not physical device or native browser proof. The fix gates both event admission and sampling, clears stale state, tracks one press per pointer, re-baselines replacement/reconnected gamepads, and treats a denied Gamepad API as unavailable while leaving keyboard/touch intact. Active analog direction and guard/run may resume from current pad state, but a held action must be released before its next edge. No new authority commands, move mechanics, visual reductions, or changes to archived rules.

Node v22.16.0 (below project >=22.19.0), no installed project dependencies or full checkout. Baseline new tests: 1/9 pass, 8 fail, exit 1. Candidate: all 9 control and 6 original clock tests passed, 15/15; zero failures, skipped or canceled, exit 0.

Commands:
- node --test --test-concurrency=1 tests/gpu-arena-controls.test.js
- node --test --test-concurrency=1 tests/gpu-arena-controls.test.js tests/gpu-arena-clock.test.js

Raw log SHA-256 baseline d0625193e6c377d846bf0e1e01140496abf0b8e131c3dda42429a222727e8d41; candidate 30dd99a4e3694078a3723bf751618d18574d4390f805fb3c7c54c76ded2ea0dd. Logs and exact source retained separately. No native GPU, physical input, full production freeze or room, build, F00–F10, 539-ID or hosted acceptance claimed. Rollback: revert this isolated change. Follow with supported-Node full tests, real browser blur/focus, lock, touch and gamepad reconnect, and actual native gameplay on a complete authorized checkout. No deploy or promotion requested.

# GPU qualification clock: monotonic admission

Candidate base: 4d81c2fa2e9a519123f41ed3d33e53da230e85be. Main inspected: dbd5d8e5c9260a411cd49962a06e7de3cfa2247f. Both contain the exact original source and tests (Git blobs d59fc49565f47ae2c53bf1563c97b8d33f32ebfe and 645d5ae1c40572ddc8732bf016739cd7d1c54ce3).

Reproduction: a stale timestamp previously reset the clock's accepted timestamp, so later callbacks spent elapsed time twice. A five-step catch-up after a long stall could also be repeated and inflate dropped-time accounting. Reject non-advancing callbacks; only explicit reset opens a fresh clock epoch. This affects the experimental GPU arena clock, not the production combat loop or archived simulation rules.

Executed on Node v22.16.0 using exact Git-blob-verified original files and three new regression tests. Command: `node --test tests/gpu-arena-clock.test.js`. Original source: 4/6 pass, 2 fail. Candidate: 6/6 pass. Candidate blobs: b81dc24870831184b93a60ee32d054aa6bd3a4bb and ca8bee34252b1ca1198670f5a9a0c0dfe55c49c7. Logs retained privately; SHA-256 baseline 4d6bcbcde8f7c80efa547a61538798cdd78eae049a5dd2794c2afb5f70e163c8; candidate 946c2a264527aa1d8cbedc4db39d9d8cc6e4a2ad585b7497da9e5804caf4fc23.

Scope: standalone executable component tests, not a native GPU, physical-device, browser, all-venue, 539-ID, F00–F10, production deployment or original five-second-freeze acceptance. Git HTTPS checkout is blocked by DNS in the local runner. No current candidate push workflow runs were visible on the inspected base SHAs; listed artifacts are older production builds, not complete authorized source capsules. Keep the full qualification gate in place.

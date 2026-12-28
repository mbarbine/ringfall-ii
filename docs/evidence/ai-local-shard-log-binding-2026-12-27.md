# A01/R03–R04 — local shard receipt evidence binding, December 27, 2026

Exact base 75bc13473092ebaed8b94c19011e784a5a689e3f, tree a63b9f650d76ce4cdaa0c95ff82d14016ba96647. Intelligence branch bc20085270720141dce1fb068d3beff16ee2f92b is ancestor-only, 75 behind, zero unique commits. PR #154 merged; old recovery branch e9026977f06943f228480c83b68b5797aaef08b4 unchanged. D01 active. Main Workers Builds check 161304685010 completed success; candidate not built and serving not verified. Prior detached Git environment parity candidate c43d17fc94390a6892504fd8371ff9a7779c8140 remains separate; no overlapping paths.

Controlled real subprocess fixtures showed the local dispatcher settled both successful and failed attempts without binding raw runner.log bytes to the persisted receipt digest. Add SHA256 and byte count from the original private descriptor after child exit with bounded memory, and SHA256 of the validated shard on successful attempts. Unverifiable log inspection fails closed. The existing ledger still independently validates and hashes the artifact at settlement; this is not a same-user filesystem race isolation guarantee, external signing or native execution attestation.

Node 24.11.1 installed Playwright driver, SQLite 3.50.4, Git 2.47.3, Linux x64, umask 077. All fifteen source/test blob pins from private prior fixture capsule verified against the complete nontruncated base tree. Minimal ESM fixture manifest only; full locked checkout unavailable. Matched command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Expanded baseline 96/98, two failures (runnerLog absent for both outcomes); candidate 98/98 twice, zero skips/cancellations/TODOs. Durations 4580.092606, 4587.131492, 4287.713332 ms. Raw TAP SHA256:
- baseline b11689e0c5b5bf6bd82bbe021758f497748f13d2f9a622ad3db043db066714a5
- candidate 4a4c1b4a1ee1917da49de0a4974df21893b1f0b939efbc49c7af9ffd8b0ace89
- repeat c91799e25a6295d76e8f14aa6a3ec0e77576caece42b23b3df5cdf2910f2acef

Changed exact Git blobs:
- tools/refinement-proxy-dispatch.mjs 6ba9ea95dba75559ab2a322f0848edacbe1a9eb8 -> 28f3bac729080ce867b9d3d56dceb9eb6c458a1c
- tests/refinement-proxy-dispatch.test.js cdcca009353ea0948a77d299a6134f97878d9c9b -> 6c1f2a97a8ca28b6a1a156980ba248d1e07ff939

Trusted policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. Package ac117fb72594e323c1e29337191ca2848ed9accb and lock 52d1157dfcc367b62a9bea0b719d01c87103e583 unchanged; no production runtime or provider config changed. Genuine 173 shards/2760 native bouts, independent holdout, consent, physical expiry and full release acceptance open. No player data or paid resources. Coordinator to reconcile and rerun affected tests before serialized main integration. Rollback isolated revert. No remote refs moved.

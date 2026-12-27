# D01/R01-R02 — Final transport polish and pinned baselines

Trusted main `b70a2a3de0ba240e342905ad52074d086be2ff4c`, tree `e3d085e1692e2a679460a6fa68c0e2503955e45e`. Presentation baseline `abc19619706ca612499c732c7ba055df99f1647c`, tree `dda01f5e549560de94efc6012651d49c1daa3890`. Coordinator's consolidated proposal `462f4d8b0c7515529a22315114b5e618a7310fe8` is preserved, not independently advanced. Baseline ownership policy `ecc69367ef31207291a6d058d0ba96bc7d1d3485`.

Consolidate credential validation, fixed provider endpoint allowlisting, account scope, bounded GET transport and response envelope validation in `tools/capture-cloudflare-transport.mjs`. Existing metadata, logs and namespace collectors retain their own typed domain checks, limits and safe receipt shapes. Capacity now rejects success envelopes with missing/nonempty errors arrays before accepting any page, including a later page. This prevents a contradictory provider response from becoming positive admission evidence. No weakened freshness, count, allocation, log completeness, environment, version or serving checks. No mutation, retries or new dependencies.

Node 24.11.1 Linux isolated ESM fixture. Original candidate suite 67/67; same baseline source with expanded capacity regressions 67/70, three reproduced failures; refactor and correction 70/70 twice, zero skips/cancellations. Also 70/70 through the exact coordinator timeout observer blob `69843ac1e5661fd6f603d3be6806954237a6119b` (30-second budget, 393 ms elapsed, exit 0). This is component execution, not full repository or native/provider qualification. Existing capacity fixtures now explicitly supply the provider errors array; unchanged coverage remains intact.

Exact changed source/test blobs:
- transport `9f600a6ba3a8219abcc9e42c2ccf1b885908e9df`
- capacity `9a62d0db40184ebf6663221c6258ab37339b75cc`
- build metadata `f51af4e96289f851e4d58fc904bb357e3fc4ec44`
- build logs `8dd81c2dbb2591cac1fdcc91dec97a453e79946e`
- expanded capacity test `e787139f522de771832c137fecca1f6c2e038945`

Raw SHA-256: original `24dc8d36c68df053548319e8c8ea680377f74ac76c4da64d96a501468df361d4`; expanded baseline `e987eeabd7f5e8d6c84cff15d4109771c5d5680217440f4a3ea1327370e0b91c`; candidate `f9aee0a7cf385fe4a1194edc94a4685f900c494c074584c102e42d810fa2499d`; repeat `4233a4b6330a64183b2418ed8a74e508d5e56332fdc088789b9cf2103bf3f378`; observer `183b8cd975e3420a20342b10aa726c941d0a0f032923f8a91bac0922170336d4`; observer receipt `48647bc11317e77c9abe238f70268589d7ab3031099826e6b15e7345d6136b51`.

Rollback: restore the prior five source/test paths (remove the new transport and revert the three collectors and expanded capacity test), retain earlier evidence and concurrent history. Coordinator must reconcile latest main and its consolidated proposal before integration; no remote ref update, provider settings changes, deletion or competing build. Authenticated provider logs, effective capacity, full checkout/build and served-version/native qualification remain open. Do not treat a passing fixture or prior hosted build as incident closure.

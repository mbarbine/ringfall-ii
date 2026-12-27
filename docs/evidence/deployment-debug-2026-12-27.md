# D01/R01 — Credential-safe hosted deployment debug mode

Trusted main `2330240de378df3fb636b395a4ed9650dd781626`; concurrent integration parent `d9f52dea5beb66e2356134f2764b331878edb176`, tree `04422930e8301793e6eb8e6b5f512690daa10307`. Previous main failure check 161015537373, build ef3e7617-6776-4c7f-a447-c1a825d98344; parent failure check 161019534614. Last known green main fe6b0137 check 161013443351, Worker version 5ec6c532-0fc6-42f5-8eb3-04ae700b3d33. Provider raw failure cause remains unknown.

`./cloudflare-deploy.sh --fast --debug` emits allowlisted Git revision, Bash/Node/npm/Vite/Wrangler versions, named stage elapsed seconds, exit status and final result. Existing --fast defaults to debug; --no-debug or FRWF_DEPLOY_DEBUG=0 disables extra diagnostics; --debug or FRWF_DEPLOY_DEBUG=1 alone retains full acceptance. Probe output is format checked; existing Cloudflare credentials are withheld from probes. No xtrace or environment dump. Existing normal subprocess logs remain visible and are not universally redacted. Preserve all normal stages, upload/tee exit attribution, assets, confirmation and credential isolation; cleanup cannot overwrite a prior failure code. The concurrent CI observer remains a separate tool, and disabled workflows stay disabled.

Actual isolated Node 24.11.1/Bash tests, all install/build/deploy/confirmation boundaries stubbed. Original two suites 43/43. Expanded matched baseline 45/63, candidate 63/63 twice. Combined exact concurrent build-observe suite 73/73, zero failures/skips/cancellations/TODOs. Bash syntax checks pass. This is not a complete application build, native qualification or hosted deployment. Legacy fixture change recognizes only the additional metadata commands, without removing existing phase assertions.

Exact tested Git blobs:
- cloudflare-deploy.sh: `86714f8aee36391d87f447b54ffe6b0a258fae85`
- tests/deployment-stage.test.js: `1f91d786fd097e64130d5018796684aad969dcc0`
- tests/cloudflare-deploy.test.js: `7890c82d9dbe033f62e81c1ef682f0374795419e`
- scripts/build-observe.mjs: `2b3bb4a121ae0fb2b539db7a7ffab7b0a3e6c4a1`
- tests/build-observe.test.mjs: `1fa1f4f091f86df382c47e6a5586c866b5e6608d`

Raw log SHA256:
- Original `97c0783da2780b0698c980d1a4fa0dbfe68de501893e5218d0cd15b66c3c9a2c`
- Baseline `f22bdc7f5fb3a08d11ee21da5773652831570e2b9f5a181e4ab6187cc9a5d2e0`
- Candidate `d022d9907f623ca6856cb1d8970b976e9555eaef934447895ae517849e60d84e`
- Repeat `b231bb45f023d368c87fcaa589fdfe59f82bba60c8fc5fb879e0108cd59a800f`
- Combined `e6701e422feea36cace1ed5ba8c3493879339f4485d21c9762763b5f3940a5ef`

Rollback: revert this isolated debug commit without discarding concurrent history. R01–R06 remain open; no provider settings, resources, billing, quality or acceptance gate changes.

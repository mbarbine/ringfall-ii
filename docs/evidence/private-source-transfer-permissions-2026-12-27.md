# Private source transfer file permissions — 2026-12-27

Base main: `20c4476d3cdc1434dda21d4c6e33a0c2f4981c32`. The four baseline Git blob hashes also match the edge workstream at `b74cb31812e54849e250bd89043e1a3708570c22`. No game, authority, archived rules, provider configuration or workflow changes.

## Reproduction and correction

Both source snapshot and Git checkout capsule tools reserve their output files using default mode 0666, filtered by the caller's umask. In real local Git fixtures under umask 000, each new regression failed: archive mode 0666, required 0600 (decimal 438 vs 384). Explicitly reserve archive and receipt with mode 0600 from creation, retaining exclusive creation and existing cleanup behavior. The revised test checks both outputs. This is owner-only POSIX file permission hardening, not encryption or a guarantee against directory owners, privileged access, ACLs or unsafe transfer/extraction. Use a trusted private output directory and authorized transfer; existing archives are unchanged.

## Executed tests

Node v24.11.1 (locally installed Playwright driver Node), Git 2.47.3, Linux, real node:test runner, real temporary Git repositories and binary data. Exact fetched baseline files independently matched with git hash-object.

Command: `node --test --test-concurrency=1 tools/tests/repo-snapshot.test.mjs tools/tests/repo-capsule.test.mjs` (isolated source directory).

- Expanded baseline: 7 pass, 2 fail, exit 1.
- Corrected: 9 pass, 0 fail, 0 skips/cancellations, exit 0.
- Independent repeat: 9 pass, 0 fail, 0 skips/cancellations, exit 0.
- Existing archive integrity, historical revision restore, shallow repack, no-overwrite, submodule accounting and binary-byte checks retained.

| Path | Baseline blob | Tested candidate blob |
| --- | --- | --- |
| `tools/repo-snapshot.mjs` | `5c74ba3f2a35c1e635d8afe9544e1c51c5080446` | `cac5ea16cfd28b21c5159fdaf82edef22095d410` |
| `tools/repo-capsule.mjs` | `98d3b760880f493a54df2433c0dc9277b60e1f51` | `f1a20c642e178c0ae28731c552acd5f33aaaef66` |
| `tools/tests/repo-snapshot.test.mjs` | `25729a07be20f26275c1bd4d5e17f070269ad2b9` | `0f232413790714638e105e7a25bcea2c19503d9e` |
| `tools/tests/repo-capsule.test.mjs` | `ddf9accbaea25e5d31cf9787ec4e7f660cbd36b2` | `33e9725ee56f10d0257828ce5d7d58c183b510b1` |

Raw log SHA-256:
- before: `30358494f99728f141821aa04e3d389886301443e8b5aab12b86037d7f4e9e11`
- after: `7e762faac0fd6f5221cda78b86e58e591e200842ae6f2aebaad08f5e4adce5af`
- repeat: `dcd4bb47df57e89cc9bd0a83995c053061130c9e195ce6fe5370577a0fbd8cb3`

## Qualification boundary

This is independently qualified offline tooling, not a complete checkout, actual source capsule for FRWF2 or release evidence. The authorized local git ls-remote still failed DNS; no bypass. Full runtime build, native/browser/device/soak and F00–F10 acceptance remain separate. No actual private repository bytes exported by the fixture tests. No provider deployment initiated by this tool.

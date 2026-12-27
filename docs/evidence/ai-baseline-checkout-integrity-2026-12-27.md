# A01/R03–R04 — baseline checkout integrity (2026-12-27)

Base 92305cad0d1b4054238f9f1b4ef418ac2b69346e, tree eff1bfeaf7313c44ebf93dada93b06e4f78d165f. 15/15 original source/test/dependency pins matched current main. Legacy native baseline runner relied on plain Git status; controlled real-Git/SQLite fixtures reproduced hidden tracked edits under assume-unchanged and skip-worktree before claim, and a false successful receipt when a child introduced a hidden tracked edit after claim. Reuse existing exact synthetic checkout guard at both boundaries, retain exporter API and avoid cyclic imports. No game/runtime, policy, package, lockfile or provider changes.

Matched isolated corpus, identical expanded tests: Node 24.11.1, SQLite 3.50.4, Git 2.47.3, Linux x64, umask 077. Command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Baseline 67/70 (three expected failures); candidate 70/70 twice, no skips/cancellations/TODOs. Test children controlled fixtures, not native gameplay. No full locked checkout, original assets, live serving, actual player data or provider build of this candidate. Guard is not concurrent same-user mutation or ignored-dependency isolation.

Tested candidate blobs:
- tools/refinement-runner.mjs: 664aa417b51ff112ac7feb8d4fdf2593090e309f
- tools/refinement-proxy-export.mjs: f31765cdbc1d81aff2cc211594463299acdf9beb
- tests/refinement-runner-isolation.test.js: 9b60e3908597226d9f4c7f00caee97f43fa73bec

Raw logs SHA256: baseline 848f54d40258ae2e9e89398c73f6dc4cebbb47fd5ee743540370e7d235d225f1; candidate 04194e5f0b9a76d6e141f7a9b0744b41ab75dbb472299b37b9aa5de3359475b1; repeat a1dbacbbacc4af501738af5adcba6049e20bfa845b378e13d8875bef48b760e8. Private fixture-only capsule FRWF2-A01-Baseline-Checkout-Integrity.zip SHA256 22380e4747c1442a7c7c7a9c89a6e4ac6311aa7d1f229e1f4d847cbab29ca199. Prior main provider check 161054184767 successful; no candidate build initiated. D01 active, coordinator owns integration. Rollback isolated revert of batch after integration. Native 173 shards/2760 bouts, exact full runner, production serving, consent/expiry/holdout and release acceptance remain open.

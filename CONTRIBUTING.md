# Contributing to Ringfall II

## Current contribution contract

Full-scope implementation is authorized, not automatic release acceptance. Review [AI refinement](docs/AI-REFINEMENT-AND-SCHEDULING.md), [Cloudflare headroom](docs/CLOUDFLARE-HEADROOM.md), and [testing](docs/TESTING.md). Use exact-revision checkouts, private evidence and qualified fast-forward merges; retain concurrent work. Run the applicable scoped tests and complete runtime qualification before promotion. Never include player data or provider credentials in Git.

Read [AGENTS](AGENTS.md), [docs hub](docs/README.md), [current gaps](docs/CURRENT-STATE.md) and [freeze roadmap](docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md). Existing gameplay only during freeze. Fix reproducible defects, do not introduce new features.

Full authenticated checkout, original assets and npm lockfile; Node ≥22.19, Node 26 for CI parity. npm ci; npm run dev for client; npm run dev:edge for room/API. See [testing](docs/TESTING.md). No secrets or archive edits; no force push. Separate worktrees or file ownership; reconcile current main. Runtime must pass applicable integrated gates before merge/deploy. Docs-only updates can land separately; automatic builds may still trigger.

Production deployment is the owner's own route: Michael deploys FRWF2 himself, and a merge to main is not a production deploy. FRWF2 sits outside the estate sequencing gate's deploy mechanics. State production-versus-main correspondence exactly (verified, or inferred from timing) in release notes and root docs.

PR checklist: exact base/head, reproduction, narrow scope, changed files, actual before/after logs, pass/fail/not-run full and targeted results, deterministic replay/asset effects, actual gameplay and visual evidence, physical-device gaps, reviewer and remaining risks. No fabricated runs or serving claims. Original performer data follows [capture production](docs/FRWF-CAPTURE-PRODUCTION.md); [agentic delivery](docs/AGENTIC-DEVELOPMENT.md) governs human and automated contributors.

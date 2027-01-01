# Contributing to Ringfall II

## External contributors — start here

Ringfall II is developed in the open, and contributions are welcome.

1. Fork the repository and clone your fork.
2. Install dependencies with `npm ci` (Node >= 22.19; Node 26 matches CI — see `.nvmrc`).
3. Run the game locally with `npm run dev` (client) or `npm run dev:edge` (Worker, rooms and API).
4. Make your change on a branch. During the current feature freeze, contributions are limited to fixes for reproducible defects — no new features.
5. Run the tests that cover your change (see [testing](docs/TESTING.md)); the full suite is `npm test`.
6. Open a pull request and complete the PR template in full: exact base/head, reproduction, before/after logs, and pass/fail/not-run results. No fabricated runs or serving claims.

Two ground rules: never commit player data or provider credentials, and never force-push. Production deployment is the owner's own route — a merged PR is not a production deploy.

The contract below governs the project's own delivery workflow; it applies to maintainers and regular contributors.

## Current contribution contract

Full-scope implementation is authorized, not automatic release acceptance. Review [AI refinement](docs/AI-REFINEMENT-AND-SCHEDULING.md), [Cloudflare headroom](docs/CLOUDFLARE-HEADROOM.md), and [testing](docs/TESTING.md). Use exact-revision checkouts, private evidence and qualified fast-forward merges; retain concurrent work. Run the applicable scoped tests and complete runtime qualification before promotion. Never include player data or provider credentials in Git.

Read [AGENTS](AGENTS.md), [docs hub](docs/README.md), [current gaps](docs/CURRENT-STATE.md) and [freeze roadmap](docs/UNLEASHED-1.0-EXECUTION-ROADMAP.md). Existing gameplay only during freeze. Fix reproducible defects, do not introduce new features.

Full authenticated checkout, original assets and npm lockfile; Node ≥22.19, Node 26 for CI parity. npm ci; npm run dev for client; npm run dev:edge for room/API. See [testing](docs/TESTING.md). No secrets or archive edits; no force push. Separate worktrees or file ownership; reconcile current main. Runtime must pass applicable integrated gates before merge/deploy. Docs-only updates can land separately; automatic builds may still trigger.

Production deployment is the owner's own route: Michael deploys FRWF2 himself, and a merge to main is not a production deploy. FRWF2 sits outside the estate sequencing gate's deploy mechanics. State production-versus-main correspondence exactly (verified, or inferred from timing) in release notes and root docs.

PR checklist: exact base/head, reproduction, narrow scope, changed files, actual before/after logs, pass/fail/not-run full and targeted results, deterministic replay/asset effects, actual gameplay and visual evidence, physical-device gaps, reviewer and remaining risks. No fabricated runs or serving claims. Original performer data follows [capture production](docs/FRWF-CAPTURE-PRODUCTION.md); [agentic delivery](docs/AGENTIC-DEVELOPMENT.md) governs human and automated contributors.

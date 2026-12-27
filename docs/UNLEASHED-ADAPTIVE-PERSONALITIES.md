# Unleashed — adaptive wrestler personalities

## Player-informed refinement continuation

Full-scope experimental development is authorized. The [offline refinement toolkit](AI-REFINEMENT-AND-SCHEDULING.md) consumes bounded consent-attested player observations and independently scheduled proxies, separates development/holdout, and schedules evidence-pinned native evaluations. Actual player collection, candidate trials and promotion are still separate gates. Preserve the shipped deterministic policy, table versions and replay semantics until a qualified replacement is approved.

**Historical scope boundary:** offline evaluation only; experimental policy promotion was not authorized during the earlier freeze. [Agentic development](AGENTIC-DEVELOPMENT.md) · [gameplay coverage](GAMEPLAY-COVERAGE.md) · [1.0 milestone sequencing](UNLEASHED-1.0-EXECUTION-ROADMAP.md). Existing CPU quality remains in scope; preserve deterministic authority and visible-state legality.

Base: `fa1908f541fb4e4c49c4bd4d78fda6f566f05a41`. This increment adds an offline personality candidate to the existing match-local Cadence probe. It does not add a public match option, replay field, ranked policy, Worker promotion or new rules epoch.

Eight styles (pressure, technician, counter, aerial, powerhouse, trickster, opportunist, balanced) are assigned to the original roster, with age variants retaining identity. They bias punch/kick, acquisition, target zone and move novelty rather than modifying damage or physics. A bounded 12-outcome memory discounts recent successful actions; visible Bayesian guard, rush and retreat evidence is used only when fresh and observed repeatedly. Stamina limits additional preferences. The candidate reuses legal strike and throw selectors; it never changes human input. For this experimental path, the generic blend shortcut is bypassed so the scored strike selector actually participates. No claim of eight independently qualified playing styles.

Qualification uses the existing quality and mirrored fairness gates on development and fresh-seed fixtures:

```sh
node --test tests/adaptive-personality.test.js tests/fight-lab-cadence.test.js
node tools/fight-lab-cadence.mjs --policy personality --gate --verify-determinism
npm run test:legacy
npm run build
```

Pure bounded utility checks and sample assertions passed while authoring. Full Node integration, actual bout cohorts, fairness, browser playability and deployment have not been run here. No policy can publish through this qualifier, even if it passes. The old cadence option remains the default.

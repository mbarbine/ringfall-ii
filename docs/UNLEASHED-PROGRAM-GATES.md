# Expanded program evidence accounting

## Full-scope development authorization

The December 26 owner directive allows development of the full program now. The original 38/62-group contracts and independent F00–F10, user, physical, production and policy-promotion requirements remain intact; no component receipt is substituted for the actual required evidence. See [AI refinement and schedule engineering](AI-REFINEMENT-AND-SCHEDULING.md).

Base 6f526d8fb00c66788e1320a41f8b9b1708d21149. Original 38 charter groups unchanged. [Supplemental matrix](evidence/unleashed-program-gates.json) adds 24 groups for 11–20, 62 combined. Explicit program scope is not a 0.5.1 freeze exit requirement or release authorization.

The December 24 source audit at `b1f125d7` confirms that program scope and detached receipt forwarding are implemented in the checker and local wrapper. The base above identifies the original implementation record. Current-source execution and acceptance require their own receipt.

```sh
node tools/check-unleashed-gates.mjs --scope program --revision "$(git rev-parse HEAD)" --json
npm run qualify -- --scope program --revision "$(git rev-parse HEAD)" --receipt /path/to/actual-receipt.json
```

No receipt returns HOLD (exit 1); malformed scope, stale revision, duplicate evidence, omitted phase or invalid evidence returns error (exit 2). The default charter API and original matrix stay intact. Separate [freeze accounting](TESTING.md#engineering-acceptance-before-user-testing) is implemented through `npm run check:stabilization`: eleven batches, 36 batch checks, sixteen stages and 539 move IDs. Its engineering receipt, later physical/human acceptance and release approval remain separate obligations. Production evidence is post-deployment; do not fabricate it or treat accounting as deployment authorization.

Historical implementation verification: 18/18 isolated test bodies passed in V8 against actual evaluator and plan source and JSON, with assertion adapter. CLI subprocess, wrapper integration, supported-Node and game tests were not run in that recorded pass. This historical result is not transferred to the current candidate.

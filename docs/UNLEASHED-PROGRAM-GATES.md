# Expanded program evidence accounting (candidate)

Base 6f526d8fb00c66788e1320a41f8b9b1708d21149. Original 38 charter groups unchanged. [Supplemental matrix](evidence/unleashed-program-gates.json) adds 24 groups for 11–20, 62 combined. Explicit program scope is not a 0.5.1 freeze exit requirement or release authorization.

```sh
node tools/check-unleashed-gates.mjs --scope program --revision "$(git rev-parse HEAD)" --json
npm run qualify -- --scope program --revision "$(git rev-parse HEAD)" --receipt /path/to/actual-receipt.json
```

No receipt returns HOLD (exit 1); malformed scope, stale revision, duplicate evidence, omitted phase or invalid evidence returns error (exit 2). The default charter API and original matrix stay intact. Separate freeze-only accounting and owner acceptance remain open. Production evidence is post-deployment; do not fabricate it or treat accounting as deployment authorization.

Verification: 18/18 isolated test bodies passed in V8 against actual evaluator and plan source and JSON, with assertion adapter. CLI subprocess, wrapper integration, supported-Node and game tests not run.

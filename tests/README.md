# Test suites

[Testing and Playwright](../docs/TESTING.md) · [coverage](../docs/GAMEPLAY-COVERAGE.md) · [qualification](../docs/UNLEASHED-QUALIFICATION.md).

Root Node tests cover simulation, historical snapshots, replay, inputs, components, rigs and edge boundaries. npm test includes the card; npm run test:controls is focused, not a substitute. Room integration uses npm run test:rooms. [Browser specs](browser/) and [config](../playwright.config.js) default to built client and local Wrangler, static preview only for render-specific cases. Verify original assets and SHA. Assert actual normal input, fresh action instance and relative limb motion plus outcome/recovery. No selector/proxy inflation.

Discover actual inventory with npx playwright test --list. Local JSON, failure screenshots/traces under test-results; CI text-only artifacts. Native GPU, physical devices and human review separate. Never re-pin historical failures without diagnosed state-field diff and owner approval.

# A01/R03–R04 — retain failed native postflight receipts

Exact tested main d28dd91f54bf8f97e6b33e9718ac30a6faca58c4, tree 8569a919668e7d44ff0beafd6361d360b08422b5. Intelligence branch bc20085270720141dce1fb068d3beff16ee2f92b is ancestor-only, 65 behind; unchanged under D01. Recovery branch e9026977f06943f228480c83b68b5797aaef08b4; PR #154 closed/merged. Active D01 remains.

A controlled pinned baseline child changes its own temporary Git checkout's core.bare setting and exits zero. Git postflight rev-parse --show-toplevel throws "fatal: this operation must be run in a work tree". Previously the exception escaped before writing a receipt or settling the claim. The corrected runner records identityPreserved=false and identityInspectionFailed=true, preserves actual child exit/log digests, settles a failed attempt with its receipt digest, clears the token and retains retry policy. Preflight behavior is unchanged; no authority or promotion granted. Only a boolean inspection failure is persisted, not raw Git error/environment data. This is a controlled regression, not a native match or production incident reproduction.

Node 24.11.1 Linux x64, SQLite 3.50.4, Git 2.47.3, umask 077; isolated minimal ESM exact-source corpus recovered from prior private capsule. All 15 original source/test Git blob pins checked against exact main. Matched command: node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js. Expanded baseline 95/96, candidate 96/96 twice, zero skips/cancellations/TODOs. SHA256 raw logs:
- baseline 87f943fd4ab382ec4d2a76e8f14172af5f8bc0faf8584aa1095eba76d23e8caf
- candidate 6cd134ad22d7e7370d0d10647b30d81607a4401506ede902c2346cdb7c898944
- repeat fac2819b0bc35c988cc37a2394b8ffac87013474074db941fd40cbebff302e77

Exact changed source/test pins:
- tools/refinement-runner.mjs d2876599a5b69552b3abffdbbd0b9adbd6772a36 -> d8f9354a58750be1974cf5d705d9fec67419be01
- tests/refinement-runner-isolation.test.js 041b02f26efe616bf6e92f731d5c967f6c34683a -> 51131a1b376dcd99e448e0fb555f0eaee0b23509

Trusted policy ecc69367ef31207291a6d058d0ba96bc7d1d3485. Package and lock unchanged: ac117fb72594e323c1e29337191ca2848ed9accb / 52d1157dfcc367b62a9bea0b719d01c87103e583. Exact main Workers Builds check 161258264177 completed success 18:08:57 UTC; candidate not built, public serving unverified. Full locked checkout and genuine 173 shards/2760 native bouts not available; independent holdout, consent, production serving and release gates remain open. Coordinator to reconcile latest main, rerun affected tests and serialize integration; no remote ref moves or extra builds. Rollback isolated revert.

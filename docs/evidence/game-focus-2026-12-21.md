# Covered navigation during a match

December 21, 2026 · 0.5.1 stabilization · F02 input and F09 integration.

## Reproduced defect and correction

On main `a13cefe6af26798f60f443dce63e935cdba2734a`, the fixed game surface covered the match-desk header without removing that header from keyboard navigation. From the visible Match sound button, three ordinary Shift+Tab presses focused the covered Sound, Theme and Controls buttons. Native Space then opened Controls while local combat continued: the observer advanced from tick 251 to 266 with the dialog open. The baseline regression failed on actual covered-header focus, with no page, asset-load or runtime fault recorded.

`switchPage()` now makes `.mast` inert while the game page is displayed and restores it on the desk and archive. Dialogs and visible in-game controls are outside that subtree. Native Space/Enter activation, normal browser-boundary tab navigation, pause behavior and room timing retain their existing behavior. The patch adds no focus trap, combat input filter or authority change.

The baseline `src/main.js` blob is `02ea710fb4c49f3d17272b9af0368fbece182682`; the qualified replacement is `4792ed7e70482f4820d4629c692d9c6bced09789`. The only runtime difference is the inert assignment and its purpose comment. Current and archived authority, input serialization, recordings and assets are unchanged. PR #105's separate rules-39 FIFO proposal remains held pending its compatibility boundary and required evidence.

## Actual browser acceptance

The committed [game-focus spec](../../tests/browser/game-focus.spec.js) enters Quick Match through the application, disables entrances and selects the performance preset through Controls, then starts combat with an ordinary J press. It uses native keyboard events and ordinary clicks, with read-only observers; it does not inject match state, force clicks or set focus programmatically.

| Journey | Observed result |
|---|---|
| Covered-header regression on unchanged main | **Failed as expected.** Focus reached `audio`, `theme`, then `controls`; Space opened Help while ticks advanced. |
| Reverse Tab after the fix | **Passed.** Focus crossed the browser/body boundary, then reached visible `more-moves` and `hardline` controls. No covered header focus or Help activation. |
| Visible Match sound with Space and Enter | **Passed.** Sound toggled true → false → true, focus remained on the visible button, and no new player Jump receipt appeared after authority progress. |
| Pause, Controls, Back and Escape | **Passed.** Tick 106 and inactive liveness persisted through both close paths; Escape restored focus to the paused Controls button. Resume advanced to tick 114. |
| Return to desk and archive | **Passed.** Mast Controls regained keyboard access on both pages, opened through Enter/Space, and restored focus after Escape. |

The three candidate tests passed in a 158.495-second process run, including the production build and preview startup. All three recorded zero page errors, watched model/wasm asset failures and gameplay runtime faults. Screenshots and full observer/focus records were retained for the failed baseline and each passing journey. The resume assertion establishes renewed clock progress; it does not separately qualify the subsequent Kick's contact or motion.

```sh
# tests/browser/game-focus.spec.js — run from the repository root
FRWF_STATIC_PREVIEW=1 FRWF_CHROMIUM=/tmp/chromium \
FRWF_SOFTWARE_COMPOSITOR=1 \
npm run test:browser -- tests/browser/game-focus.spec.js --trace=off
```

Use an installed browser's actual executable path. `FRWF_EVIDENCE_REVISION` and `FRWF_EVIDENCE_SOURCE_MANIFEST` identify a materialized candidate when it has no project Git metadata; an ancestor checkout's HEAD is recorded separately and is never used as its source identity.

## Native and preservation checks

| Executed candidate command | Result |
|---|---|
| `npm run test:controls` | 409 passed; zero failed, skipped or cancelled |
| `node --test tests/context-call-input.test.js tests/pointer-input.test.js tests/input-capture-receipts.test.js tests/keyboard-movement-tap.test.js` | 17 passed; zero failed, skipped or cancelled |
| `npm run check:modern` | Passed; nine runtime entrypoints |
| `npm run verify:art` | Passed; 136 runtime files, 24 selected venue assets, 15 responsive images |
| `npm run verify:archive` | Passed; 6,936 inventory entries checked against the original tree |
| `npm run test:legacy` | Passed; both sample paths for rules 1–37 and ten historical scenarios agree with the public rules-38 archive |

The controls, modern boundary, art, archive and legacy checks also passed before the patch. The archive command checks the preserved inventory; it is not new verification of all private historical bytes.

## Provenance and limits

Source base: `a13cefe6af26798f60f443dce63e935cdba2734a`, tree `5226453ef7507fe27d98d0be9140b64528257f2b`. Authenticated GitHub retrieval and exact Git-blob verification restored 2,445 tracked files, including all runtime source, tests, configuration and public assets. The 907 omitted files are documentation and review media. This was a verified materialization, not a complete Git clone. A candidate audit found 2,444 unchanged tracked files and only the stated `src/main.js` runtime change before adding the new spec and documentation.

The locked dependency installation succeeded with Node 24.24.0 / npm 11.21.3, Three 0.188.0, Playwright 1.66.1 and Vite 8.4.5. Browser execution used Chromium 158.0.8127.0, SwiftShader/software compositing, 960 × 540, one worker and static preview of the actual production build. No substitute geometry or dependency stubs were used. Explicit evidence attachments and failure screenshots were retained with tracing disabled.

These results qualify this host navigation repair. They do not establish physical keyboard/touch/controller acceptance, native GPU performance, live-room behavior, full release qualification or the served production revision. The full native suite and extended freeze/rematch/hosted-exhibition soaks were not run in this pass. The original reported approximately five-second freeze remains unresolved; this is a separately reproduced input-access defect.

At the source preflight, main acceptance run [50956973637](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50956973637) and Live federation run [50956973634](https://github.com/mbarbine/plathorm-FRWF-2/actions/runs/50956973634) had failed jobs with no assigned runner and no recorded steps. Their underlying cause was not established. Local execution does not turn those hosted results into passing CI.

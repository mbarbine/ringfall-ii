# Fast entry, supplied royal portraits and adrenaline — December 24, 2026

## Scope and base

This is the owner-authorized next stabilization/polish batch after merged [PR #129](https://github.com/mbarbine/plathorm-FRWF-2/pull/129). Development started on `7ffd66a57f611f2672d0518d8b0d628f3eb22de8`, tree `044da1a8bd4a686e1c9ef333fa07d5525f0b18bc`. Before pinning, the pass incorporated documentation-only main `4df7944264f2bfa69a2ef195faeac8c615461409`, tree `c4bc58f53c76ded63d2857fc3e87e8709ace2d37`, preserving its deployment and preview-capacity findings. The [implementation guide](../FAST-PLAY-AND-ADRENALINE.md) and U19/U20 in the [user test specification](../USER-TESTING-EXPECTATIONS.md) define the exact feature and compatibility contract.

The source simplifies entry around Play now and Play with friends, retains all existing modes/options/practice routes, uses the two supplied image files without changing their bytes, and implements a recorded version-one adrenaline policy. Defaults are one activation across the match, recipient health ≤25%, fatigue ≥75%, opposing health ≥50%, a seeded 0–2-second eligible wait and 10 seconds/600 ticks of fatigue immunity. Opponent fatigue does not affect eligibility.

## Integration defects corrected during the pass

- Shared matchup hashes now open their enclosing setup section, including cold entry and subsequent hash navigation.
- New tuning survives Quick play and saved matchup links. Unknown policy versions are refused by the saved-booking reader.
- Scripted practice does not inherit the new ordinary-match preference.
- Rematch and Timeline → Same seed preserve the booked policy, including an older card's absence of the policy.
- Highlight snapshots retain activation phase; sparse ring-boundary interpolation keeps the effective stamina and countdown consistent.
- Private host tuning survives authoritative booking, reconnect and rematch. New ranked bookings receive server-owned defaults; pending draws and preserved reserve are omitted from public snapshots.

## Development evidence before source pinning

The landing runs were executed in the isolated development checkout, with the above base and uncommitted candidate changes. They do not claim a clean pinned revision. Raw reports and screenshots are retained under `evidence/landing/` in the handoff bundle.

| Executed run | Actual result | Scope |
|---|---|---|
| Initial landing browser pass | 5 passed, 0 failed | Desktop/mobile layout, original options and host/join controller paths |
| Expanded browser pass | 10 passed, 0 failed | Landing, saved-card links, original royal/Online Tag prefetch, desktop/phone PWA controls |
| Final focused landing pass | 2 passed, 0 failed | 44px phone links and existing stalled-registration recovery |
| Landing component set | 28 passed, 0 failed | Navigation, invitation parsing, duplicate submit/admission, Quick options, PWA secondary ownership |
| Result/practice integration regressions | 2 passed, 0 failed | Actual menu builders/callbacks preserve old bookings and practice |

These sets overlap. Their counts are not additive unique coverage. The browser host/join tests use a mocked transport and are separate from the actual Worker integration below. The existing recovery case resumed its retained Quick route at cinema, 1600×1000 drawing buffer, shadows enabled and normal motion, with advancing frames and no page errors; it does not qualify sustained gameplay.

The deterministic ordinary-input recording starts without health/reserve edits, earns the boost at tick 2270 and expires at tick 2870. Authority regressions cover thresholds, costs, both slots, four-player eligibility, saved reserve, checkpoints, damage, ending and once-per-match behavior.

The adrenaline browser attempts are retained separately. The first failed before execution because the direct runner did not provide Vite on the server PATH. The second completed one settings pass and one replay harness failure: saved replays deliberately do not populate the live-input evidence collector. The corrected third run completed **one pass, one failure and zero skips** in 142,487 ms. Settings persistence, disable and reset passed with a reviewed screenshot. Natural playback reached tick 460, short of activation at 2270, within the unchanged 90-second deadline. Cinema, 1600×1000 drawing buffer, normal motion, 1× playback and shadows remained enabled; no page errors or graphics loss were recorded. The activation/countdown/expiry visual stage was not reached. Software-rendering progress does not establish native-device performance or a successful full-playback result.

## Pinned qualification and delivery

Pending source pinning and the clean full-suite, production-build and actual local Worker runs. The final receipt will identify their exact candidate, commands, counts, logs and status. Browser failures and unavailable stages remain failures/not run; development results are not relabeled as clean candidate results.

## Remaining gates

The connected Mac Browser tool returned that the originating browser context was unavailable. The cached local browser is Chromium 158 with SwiftShader software graphics. No native-GPU, physical-touch/controller, WAN, full endurance, production serving or owner acceptance result is established by this record. The existing F00–F10 engineering handoff remains open. Source implementation and scoped tests do not declare a qualified release or invite the full user pass.

The isolated checkout preserves the complete recorded tree and all current source/runtime assets; it inherits sparse omissions of historical documentation and the heritage submodule. Original-art and archive-manifest checks describe their own retained-file scope, not absent heritage bytes.

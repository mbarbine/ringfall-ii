# Progressive web app: installation, offline play and safe updates

**Reviewed December 23, 2026.** Michael explicitly requested this platform capability in addition to the ongoing stabilization pass. It belongs to F09 integration and F10 delivery. It does not close the remaining F00–F10 gates, authorize unrelated feature expansion, or invite the full user test.

FRWF2 now has a versioned installation/offline path and optional browser integrations. Browser support is detected at runtime. A manifest member or exposed preview API does not prove that every browser, operating system or installed window implements it correctly; the physical-device matrix below remains a separate acceptance obligation.

## Player experience and scope

The Match desk contains **Install & play offline**. Installation adds an app entry where the browser supports it. **Download offline game** separately prepares the original game files on this device. Installing the icon alone is not evidence that the complete offline game is ready.

| Available after the complete download | Needs a connection |
|---|---|
| Bundled local matches, practice, built-in roster, venues and local game modes | Private rooms, Online Tag and ranked matchmaking |
| Existing device-local progression/settings and locally saved replays supported by bundled rules | Rankings, remote results and other server-backed services |
| Bundled original models, textures, audio, archived assets and lazy code chunks | Fetching or publishing shared wrestlers and other content not already available locally |
| Local film/practice content included in the build | The continuously hosted show and fresh featured server content |

This boundary follows the existing [game controller](../src/main.js), [room client](../src/rooms.js), [creator](../src/creator-ui.js) and [worker](../src/pwa-worker.js). The PWA adds no cross-device save synchronization and no offline multiplayer authority. API calls, WebSockets and mutation requests stay network-only; combat inputs are never queued for later delivery.

The pinned `b8573322` package is approximately **123.6 MiB**, including a **5.2 MiB** mandatory shell: 243 files / 129,618,707 decoded bytes, with 21 shell files / 5,453,468 bytes. These are decoded file sizes, not promises about compressed transfer size or disk overhead. Each candidate's generated `dist/pwa-assets.json` and UI counters are authoritative; code and screenshot changes can change the totals. The shell is the desk, its static dependencies, manifest, icons and offline fallback. Full readiness additionally requires every asset in the generated inventory. No original artwork, geometry, resolution, effects, motion or audio is reduced to make the download smaller. See [build inventory generation](../tools/pwa-build.mjs) and [the exact qualification receipt](evidence/pwa-2026-12-23.md).

## Current and emerging capability matrix

The status labels below describe the platform/API, not FRWF2 release approval. **Established** means a mature broadly available mechanism; **limited** means browser/OS coverage differs; **emerging** means the surface remains volatile or experimental. The December 2026 manifest and Service Worker specification snapshots are still drafts and can contain unimplemented provisions. Sources were reviewed on December 23, 2026.

| Capability | Status and FRWF2 behavior | Primary specification or vendor documentation |
|---|---|---|
| Manifest identity, scope, name, colors, icons and standalone launch | Established core; stable `id: "/"`, root scope, explicit start URL, PNG icons and a separate maskable icon. `orientation: "any"` preserves portrait/landscape choice. | [W3C Manifest, December 4, 2026 draft](https://www.w3.org/TR/2026/WD-appmanifest-20261204/) |
| Screenshots and launch shortcuts | Limited presentation across browsers; actual desk captures, Quick match and Training camp routes. Unsupported metadata leaves normal navigation available. | [Manifest specification](https://www.w3.org/TR/appmanifest/) |
| Service worker, Cache Storage and fetch handling | Established core on secure origins; complete-build identity, required-shell installation, optional full download and coherent cached navigation. Development serving does not register the production worker. | [Service Workers, December 11, 2026 candidate draft](https://www.w3.org/TR/2026/CRD-service-workers-20261211/) |
| `navigator.install()` | Emerging/limited. Invoked without arguments directly from the install click when exposed. Empty success is treated as a completed request, not proof of a newly installed app; cancellation does not trigger another prompt. | [Chrome installation guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/pwa/install-web-app), [MDN API reference](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/install) |
| `beforeinstallprompt` and browser install menus | Limited. Retained browser prompt is single-use; otherwise the UI explains the relevant browser/Home Screen/Dock flow. No automatic install or permission prompt. Firefox Windows has its own web-app UI; absence of the Chromium event does not imply that installation is impossible. | [Install prompt event](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event), [Mozilla Windows web apps](https://support.mozilla.org/en-US/kb/web-apps-firefox-windows), [WebKit Safari 26](https://webkit.org/blog/17333/) |
| `launch_handler` / `launchQueue` | Limited. `focus-existing` avoids automatically replacing an existing session where supported. The consumer validates same-origin root routes and defers a received link during play; normal browser navigation remains the fallback. | [Chrome navigation management](https://developer.chrome.com/docs/capabilities/pwa-navigation-management) |
| Window Controls Overlay | Limited/experimental desktop integration. `display_override` prefers WCO then standalone; titlebar CSS uses the browser's available rectangle and geometry changes trigger resize. Normal standalone layout remains available. | [WICG specification](https://wicg.github.io/window-controls-overlay/), [API availability](https://developer.mozilla.org/en-US/docs/Web/API/WindowControlsOverlay) |
| Storage estimate and persistence | Established APIs with browser-controlled grants and quota. Explicit buttons show the estimate and request persistence; refusal is a normal result. A user can still remove site data. | [Storage standard](https://storage.spec.whatwg.org/), [Persistence API](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist), [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) |
| Screen Wake Lock | Broad modern support, still feature-detected. A per-page opt-in keeps the display awake during visible play when allowed; pause, hiding and departure release it. Late grants are released if their session has ended. | [Screen Wake Lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) |
| Web Share | Browser/OS-dependent. Share the game URL through the native sheet when available, otherwise copy it or show a manual link. Cancellation has no gameplay effect. | [Web Share specification](https://www.w3.org/TR/web-share/) |
| Static service-worker routing, `InstallEvent.addRoutes()` | Limited/newer integration. When both APIs exist, `/api` and `/api/*` use direct network routes; the ordinary fetch bypass remains equivalent when registration is unavailable or rejected. Chromium and newer Safari documentation describe support, but FRWF2 does not infer per-device qualification from that. | [Current method definition](https://www.w3.org/TR/2026/CRD-service-workers-20261211/#register-router-method), [Chrome static routing](https://developer.chrome.com/blog/service-worker-static-routing), [Safari 27.0 features](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/) |

The new HTML `<install>` element is an alternative interface to the emerging install API; this implementation uses the feature-detected JavaScript path rather than claiming both controls are present. The manifest does not advertise unsupported file handlers, a share target, protocol handlers, cross-origin scope extensions, tabbed display or badge semantics. Push/notifications have no product event/subscription backend in this pass and no permission request is made. Background/periodic sync is not used for game authority. Those capabilities require an actual product workflow, receiving handler, consent model and separate acceptance evidence before being declared.

## Download and storage lifecycle

1. At an idle, visible desk, register the build's worker with `updateViaCache: "none"`. Installation must finish the mandatory shell; an incomplete first install exposes **Retry offline setup** instead of claiming readiness.
2. **Download offline game** requests the full inventory. Downloads validate expected length and SHA-256 integrity before cache commit, retain successful files for resume, and report actual byte/file progress. This is ordinary asset-integrity validation, independent of game simulation.
3. The optional job performs bounded work and checks other app windows. Starting a session, explicit **Pause download**, loss of availability or a quota failure leaves an incomplete state. A background job must not silently reduce render quality or continue fetching the full package through gameplay.
4. **Resume offline download** requests only missing valid entries. A browser restart or cache eviction triggers real inventory checks; a previous completion message is insufficient. Version mismatch produces an actionable update error instead of mixing public files from different builds.
5. **Check device storage** reports the browser's estimate. **Keep downloads on this device** requests persistence explicitly. A denied grant does not block normal play; it means the browser may reclaim storage under pressure.
6. **Remove offline download** requires safe idle app windows and removes FRWF2 optional asset caches, including retained generations. It preserves the shell, device-local saves/settings and unrelated origin caches. Re-download before relying on complete offline play again.

Service-worker lifetime is controlled by the browser. Keep the page open while downloading; a closed/killed worker is not a promise of an unattended background transfer. The client handles an unresponsive job as incomplete and allows a later retry. Browser data deletion and uninstall behavior must be tested on each target OS; neither installation nor a persistence grant is a backup of local saves.

## Updates preserve a session's build

The build creates a deterministic inventory and identity from delivered files and worker source. Cached HTML, scripts and public assets belong to that identity. Known app routes use their coherent cached documents; a missing script receives an asset failure rather than HTML. Cached media supports valid single byte ranges. Unknown navigations may use the offline fallback when the network fails. [Worker implementation](../src/pwa-worker.js) and [build plugin](../tools/pwa-build.mjs).

A new worker installs as a candidate. It does not unconditionally call `skipWaiting()` or `clients.claim()`. **Update FRWF2** requests a short all-window transaction: each in-scope window must answer that it is idle, and the set of windows must still match. Gameplay, replay/film, a pending launch, conflicting storage work, an unanswered client or a newly opened window prevents the update. A paused match is still a game session, not an idle desk.

Consenting pages briefly block new starts while the transaction completes. Failure releases the temporary lease. A successful activation leaves old documents blocked from starting fresh work until the user chooses **Reload to finish update**. `controllerchange` never reloads a match automatically. A window on Archive can return to Match desk to reach the reload control. Other windows require their own explicit reload; they are not silently navigated.

Previous build caches are retained while older windows could still exist. **Remove offline download** removes optional asset generations but deliberately preserves every shell generation, saves/settings and unrelated caches. The origin storage estimate includes those retained shells; current pack progress counts only the current build. Removal stops scheduling further deletions within its lease budget; one browser deletion already pending cannot be canceled. A timed-out caller retains its operation barrier until the owning worker confirms completion. The next build's complete offline pack must be downloaded and checked again. Do not assume that the old pack makes the new version fully offline-ready. Root scope and stable manifest identity are deployment contracts; changing either requires migration testing.

## Integration and observability

[Client/controller](../src/pwa.js) and [styles](../src/pwa.css) stay outside the authority/render loop. `attachPwa()` receives idle/playing state and a validated launch callback. `refresh()` runs on lifecycle transitions, not every frame. `canNavigate()` prevents a new view from starting during an update transaction. The existing match pause, input ownership, room reconnect and saved replay rules remain authoritative.

The loopback-only gameplay-evidence mode exposes a detached `window.frwfPwaEvidence()` snapshot: detected capabilities, registration/update state, build identity, full/shell readiness, counts, errors, storage and wake state. This observer cannot alter match state and is not a production telemetry upload. Join it to the exact build inventory, browser/OS, graphics evidence and test result. [Testing runbook](TESTING.md#progressive-web-app-qualification).

### Secondary windows participate in update safety

The **Renderer comparison lab** and **GPU Arena** expose the same install/offline panel as the Match desk. The renderer lab remains busy for the entire benchmark, including asynchronous loading, cancellation, renderer cleanup and diagnostic export. Canceling the benchmark does not make the page idle until cleanup has finished.

GPU Arena is idle before a bout starts and after **End bout** disposes its renderer. A paused bout remains busy because the arena still owns rendering work. **End bout** retains the diagnostic report and stays available as a safe exit if an unexpected controller change locks the page; starting, resuming and exporting remain blocked until the update has been reloaded. Both pages guard actual launch/export handlers as well as their visible controls.

**Ringside / Exhibition** remains busy while its window is open, including paused playback, continuous-show scheduling, video export and Tabletop AR. It explicitly denies idle requests instead of leaving other windows to time out. Its visible **Return to the Match desk** link is the path to install/download/update controls; returning there or closing the Exhibition window removes that blocker. A paused show is never presented as an idle app window.

The entrypoint lifecycle checks in [pwa-secondary.test.js](../tests/pwa-secondary.test.js) use DOM and renderer doubles and establish ownership/guard behavior, not rendering quality. [pwa-secondary.spec.js](../tests/browser/pwa-secondary.spec.js) exercises the production-built idle lab pages and a real service-worker maintenance transaction without starting a renderer; its executed result belongs in the candidate evidence receipt.

## Qualification and remaining device gates

A scoped Chromium/SwiftShader journey has exercised a complete offline download, offline reload and local High detail (`cinema`) play with normal motion, shadows, a 1600×1000 drawing buffer and a real Kick input. That observation covers its particular route; the final evidence receipt must bind it to the exact candidate and captured files. Multiwindow rollout, cache failure and layout cases require their own recorded results. Do not convert a passing offline start into an FPS, sustained-combat, physical-installation or whole-game acceptance claim.

| Target | Required evidence still separate from software Chromium |
|---|---|
| iPhone/iPad Safari/Home Screen | Actual installation, icon/splash/launch, portrait/landscape safe areas, touch, background/return, offline relaunch, storage policy and wake-lock behavior |
| Android Chromium | Real install flow and app shortcut, maskable icon, offline relaunch, touch/system navigation, power-saving behavior and storage pressure |
| Windows Chromium/Edge | Installed-window identity, update across windows, native share, launch handling and WCO drag/resize/minimize/maximize/close geometry |
| Firefox, including Windows web apps | Browser-specific install path or normal-tab fallback, offline fetch behavior and absence of optional APIs without broken controls |
| macOS Safari and Chromium | Add to Dock/browser install, display-mode fallback, native GPU parity, permissions/storage and window lifecycle |
| Preview browser channels | Record exact version/channel/flags; exercise `navigator.install()` and static-routing availability/rejection without promoting a preview result to stable-channel coverage |

The previous original-quality recovery/render-attribution failures, sustained-play gates and physical/human/production requirements remain in [CURRENT-STATE](CURRENT-STATE.md). No F00–F10 batch is marked accepted by this document. [U18](USER-TESTING-EXPECTATIONS.md#u18--installation-offline-play-and-updates-f09-f10) defines the later user-facing expectations; engineering must supply its fixtures and evidence before the global invitation.

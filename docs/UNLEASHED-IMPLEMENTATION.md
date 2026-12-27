# Ringfall: Unleashed implementation

## December 26 integrated modernization

Full-scope development is authorized. The [headroom batch](CLOUDFLARE-HEADROOM.md) preserves cache, SQLite, R2 and build candidates and their scoped evidence. [AI refinement and scheduling](AI-REFINEMENT-AND-SCHEDULING.md) adds offline cohort analysis, resumable transactional jobs and a native runner. These are not new live game features or accepted F00–F10 batches. Use the current-state ledger for exact blockers and continue the approved roadmap without unqualified promotion.

See the adopted [program charter](ringfall-unleashed-plan.md) for the full scope.

This is the first combat-first candidate for the **Impact** milestone, not a 1.0 release. Keep the existing rule-39 match authority, old authorities, recorder and deployed Worker intact. Validate a complete Chad/Dale card in the Dome before increasing the number of fighters and venues being changed at once.

## In this candidate

- **Local latency baseline:** Frame stats expose the latest capture-to-first-pose time and a rolling p95 once at least five local strikes were measured. The sample stops at render submission, not the physical screen.
- **Floor-safe physical response:** A falling wrist driven inward now slides outside the torso capsule along the support plane. A centered forearm chooses its own side rather than cutting through the body. Only the rules-39 presentation solver changes.
- **Cleaner cinema depth:** Blur samples reject nearer rails and wrestler silhouettes from farther audience planes. Small blur uses four taps, medium blur eight, and larger blur twelve. Grading alone keeps normal depth testing but does not allocate sampled depth. Performance mode still bypasses the cinema pass.

- **First exchange:** The match desk starts a private Chad–Dale lesson in the Dome. Move, land a real strike, guard a partner reply, then make a real tie-up. The sequence advances only on movement or resolved match events, never on button taps alone. It can be reset and cannot affect records or online play.
- **Steering:** A released keyboard direction can be consumed for one tick if it falls between samples. Live steering, Guard and explicit attacks win; pressing opposing controls, losing focus or exceeding the short tap window cannot produce a stuck run.
- **Landing mechanics:** The rules-39 Diving Forearm blends its takeoff and touchdown and brings the head back over the pelvis after contact. The actual guide test uses the shipped Chad and Dale rigs, checks the contact tick, and verifies that both feet plant. Other moves and older rules keep their previous poses.

- **Input, not inference:** Every action admitted by the browser capture path has a bounded local receipt. With frame statistics enabled, the match HUD distinguishes waiting, sent-but-unconfirmed, started, and stopped inputs. Unknown or stale rejections do not become unrelated HUD messages. No additional input is sent to the Worker; the diagnostic does not manufacture a strike.
- **Readable impact:** Strong, confirmed contact feeds a short localized light cue rather than changing the whole exposure. Performance and reduced-motion paths suppress it. A missed aerial gets a smaller solo landing cue without the crowd reaction of a completed move. Camera and match clocks do not slow on behalf of these cues.
- **Spectator replay:** The selection is a ranked, bounded rundown of events observed in the current bout. Selecting one rewinds into a bounded, already-recorded clip, frames the contact, and pauses at the exit. Manual camera and reduced-motion preferences take priority. The usual timeline can take control at any time; no replay file or authority changes.
- **Fight Lab:** Run `npm run test:fight-lab` for matched-seed comparisons against classic CPU behavior. Use e.g. `npm run test:fight-lab -- --policy variety --gate` to evaluate a candidate; a passing guardrail does not imply a policy should ship. No runtime policy is promoted by this tool. A separate experimental policy trial is deferred until Phase 6.
- **Release receipts:** Confirm Worker and rules identity, then verify the SHA-256 of the actual built and served entry assets for play and exhibition. A matching URL, 200 response, or version label alone is insufficient.
- **Repository consolidation:** The Phase 0 branch comparison found no unique commits in the 27 pre-existing non-main branch tips; none were blindly merged or closed. The concurrent main update was only macOS metadata. Remove that metadata and ignore future copies without rewriting history.

## Program gates

| Plan scope | Candidate or next concrete gate |
| --- | --- |
| 0. Baseline | Branch ancestry checked. Cloudflare serving Worker 28bbac06 (100%, main 4921f43 on Dec. 18); the public release JSON was not reachable from the verification browser. Record exact desktop, touch and controller baselines before release. |
| 1. Responsiveness | Receipts, quick steering and a guided first exchange. Next compare fixed-seed five-tap, running, aerial and ground inputs at normal speed. Count each outcome, not just queued commands. |
| 2–3. Animation and physics | Diving Forearm recentering is measured with actual rigs; keep existing authority. Author and qualify one paired lift/fall and one grounded recovery from approach through release, including fit, clipping and both viewpoints, before generalizing. |
| 4. Graphics | Local lighting improvement only. Qualify two original/cleared hero assets and one arena, with a physical GPU baseline. Compare WebGL quality tiers against a separate WebGPU prototype before switching renderers. |
| 5. Broadcast | Observed highlights are playable now in the candidate. Check intrusive cuts, obstruction and replay approach/contact/recovery in exhibition; preserve player control during live matches. |
| 6. Intelligence | Offline paired Fight Lab; experimental policy development is deferred until Phase 6. Improve a live policy only when diversity is measurably better with no inactivity or one-sided losses, and preserve old seed playback. Explicit commands keep priority. |
| 7–8. Fatigue, objects and environment | Keep current match state and object authority. Qualify end-to-end recovery and one persistent breakable interaction with two fighters before expanding the object catalog. |
| 9. Arena and sound | Differentiate clean contact from a solo miss and respect mute, motion, and performance settings. Normal-speed listening and visual checks still required. |
| 10–11. World, modes and progression | After core combat qualifies, prototype one playable district and then grow the match formats. Persist only versioned state, keep old saves readable. |
| 12. Continuous exhibition | Event rundown is integrated. Qualify rolling bookings, reconnect continuity and repeat-pair suppression with a hosted 24-hour soak before operational signoff. |
| 13. Cloudflare | Read-only release verifier only. Preserve the Worker, Durable Objects and caching configuration; compare budgets and rollback first before provisioning additional services. |
| 14. Fight Lab | Deterministic guardrail tooling; preregister larger runs, retain failing seeds, and require independent normal-speed play before adopting tuning. |

## Run and qualify

1. `npm ci`, `npm test`, `npm run build`, then `npm run test:legacy` and `npm run test:rooms` on the complete checkout. Do not use a source-only build as evidence of asset integrity.
2. Run normal-speed keyboard and touch Kick through the entrance, then test a distinct rapid punch sequence. Verify that “sent, unconfirmed” never gets counted as a landed move. Record capture-to-pose separately from physical input-to-display latency.
3. Repeat on a physical iPhone Safari and a gamepad, including pointer release outside the stick, browser blur, portrait/landscape, reduced motion and performance settings. Confirm that a missed dive sounds distinct, muting stays effective, and the crowd/referee never hide the recovery.
4. In exhibition, follow an observed throw, then select its highlight and inspect approach, impact and recovery. Cold-seek from the same seed and rule version and verify a matching result. Be sure the timeline still works after switching modes.
5. Capture release SHA, Worker version, entry-asset digests, replay cases and performance evidence before promoting; if anything regresses, return to the known-good Worker version rather than hot-editing assets or authority.

The proposed 660 moves, 1,000 authored clips, physical performance targets, photorealistic roster, 100,000-bout qualification, 24-hour hosted soak and open-world district are **not** delivered by this candidate.

## Kinetic and Impact follow-up

The [mounted combat report](evidence/kinetic-mount.md) covers the rule-39 local combination, release, guard and CPU responses. It also records the status of the historical Linux checks after main added platform-specific expectations. The earlier snapshot failures below describe the old baseline.

## Impact input follow-up on 9220a43

The local frame readout keeps the move attached to each start and explains stopped inputs. Buffered strike timing follows the original press through recovery, including practice on the second side. Timing ends at render submission. Neither a start nor a timing sample proves damage.

- The five-press test runs Punch and Kick separately with keyboard events, pointer events and polled gamepad buttons in both seats. It checks five distinct press IDs, move variation, five blocks, original timestamps, retained move labels and exact simulation replay. The device interfaces are simulated.
- The Chromium first-exchange test enables frame statistics and requires a measured strike during the playable lesson. It uses the built client and software graphics. Physical device latency and online qualification remain open.
- The unchanged baseline reproduces the snapshot failures in intent26, second-wind and pursuit. Checking every rules24-authority-baseline fixture independently exposes seed 17 mismatches for rules 15 through 20. The first failing assertion previously hid the remainder.
- Run `npm run test:legacy` to compare against the checked-in rules 38 implementation. In addition to both existing sample paths, it now compares the six seed 17 cases, both rules 25 tapes and both rules 28 finishes on every tick and in the final serialized state. These comparisons passed locally. The older pinned assertions still fail and remain a release blocker. No pin, frozen implementation, simulation rule or replay format changed.

See [responsive controls evidence](evidence/responsive-controls.md) for the follow-up on main through #46, including a direct comparison with the December 13 Crossfire release.

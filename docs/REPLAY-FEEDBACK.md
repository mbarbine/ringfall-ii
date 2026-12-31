# Match feedback and contact review

December 31, 2026 · Source candidate for FRWF2 Unleashed · Release and visual acceptance pending

## Player workflow

1. From a completed match, choose **Impact replay** or **Review in Motion Lab**. The latter opens the original saved recording at the highlighted tick when available. It waits for the pending save, verifies the bout and keeps the original expiry. With no highlight, review starts at the opening. The current import supports retained, two-fighter rules-39 local singles matches. Rematch and Match desk remain primary actions. More options contains Timeline, Change the finish, Corner coach and, when Lab is available, Watch replay.
2. Press **Feedback**. Playback pauses at the displayed integer frame. The arena is rendered again and only its canvas is captured. The report names the selected frame separately from the highlight. Tap the image to save a JPEG or add all five angles and the previous and next frames from the selected angle when inside the clip. These are still renders. They cannot establish display tearing, dropped frames or the exact interpolation of a moving image.
3. Choose the contact issue. **Graphics, physics & more** has the other tags, including a separate retest verdict. The note and 0–10 score are optional. **Save report** downloads JSON with images. **Send feedback** explicitly submits the same evidence and displays a receipt only on acceptance. **Back to replay** leaves the viewer paused in place. Typed words belong to the frame they were typed on: closing and reopening the panel on the same frame restores the note, score and selections, a different replay starts clean, leaving the page discards them, and a delivered report clears them. Nothing is stored on the device.

## First review queue

The December 31 playtest scored the game **2.5/10** and reported that most moves and grapples appeared faked or missed. The [review register](evidence/replay-feedback.csv) applies that group finding to 455 combat entries from the game and mat registries. Start with the 109 grapples, 13 clinches and Jumping elbow drop. The remaining 332 combat entries follow. The 78 props and six utility entries stay outside the group finding. A queued entry does not prove that move failed. The [measurement register](evidence/move-quality.csv) stays unchanged.

The ten supplied phone captures are private. The game build, inputs, precise impact tick and identities were not verified. Only the two F256 views depict the same numbered frame from different angles. Treat others as separate observations.

| Case | Source moment | What to reproduce and inspect |
|---|---|---|
| P0 · Grip alignment | Bin crumples F256 Reverse and Tight, F273 Side, F282 Auto | Check crossed legs, obscured torso and hand placement. Compare both sides at the same tick, then inspect pelvis distance, knee clearance, shoulder anchors and planted boots. |
| P0 · Landing | Bin crumples F297 Reverse | Check apparent head and shoulder intersection with the floor. Inspect the support surface, release timing, receiver trajectory, collision contacts and recovery. |
| P0 · Contact | Jumping elbow drop F979 Auto, F1030 Auto, F1049 Tight | Separate the earlier kick from the elbow drop. Compare the actual strike event and its defender with elbow, forearm and torso positions through landing. Inspect repeated poses, shadows, clothing and skin deformation. |
| P1 · Framing | Bin crumples F337 High, F353 Auto | Check prop position and the large foreground obstruction. Replay F353 across all cameras and compare portrait and landscape before changing the rig. |
| P0 · Prior report | Holly Claw and a red-hat opponent, mode unknown | Reproduce the reported UI hit without a visible punch. Separate blocked, missed, evaded and landed attacks. Test both seats and smaller and larger pairings. |

## Review and retest

- Open a case for the observed move, route, pair, seat, venue, outcome and build. If the event is unknown, keep it unknown. Inspect all contacts at the selected tick and the preceding five ticks. A highlight title alone cannot identify which attack is visible. Check authority and poses independently.
- Compare the same verified bout or deterministic fixture on each build. Reproduce approach, contact, release and recovery at 1× and ⅛× in Impact replay. Check both sides, High and Tight. For flicker or tearing collect frame-time and moving-video evidence separately. Score asset, animation, camera, physics and simulation faults independently.
- Reproduce with an ordinary command, add a failing regression, fix the responsible component and repeat the matchup. The comparison tool flags context differences, missing views and unknown builds. Matching metadata cannot establish identical inputs. Confirm the fixture separately. A clean retest is pending visual review.
- Clear only the specific case after a reviewer records the baseline and candidate revisions, fixture, matched views, test result and visual verdict in the qualification ledger. Reopen on regression. Never use reports as combat truth, a training label, a score override or policy approval. Keep only nonidentifying findings beyond the source deadline.

## Operator interface

Run from a clean checkout with Node 24. Use private temporary storage outside the repository. Do not commit raw captures, notes, URLs, tokens or recordings.

- `node tools/replay-review.mjs backlog` prints the group intake CSV from both registries. It is a baseline. Keep per-case decisions separate.
- `node tools/replay-review.mjs inbox` lists private receipt summaries. Supply a full receipt ID as the next argument to read a report. Treat all client content as untrusted, including source, build, tags and images. Do not execute note text or follow links in it.
- `node tools/replay-review.mjs triage one.json two.json` groups reports and counts each source separately. Off-screen projected joints flag possible framing issues. Intentional crops are possible. The numeric rows follow the shared camera audit order of head, pelvis, left foot, right foot, left hand and right hand. Each joint has view xyz then projected xyz. Landmark rows follow the report's own `actors` order, so row one is the first listed actor. Online reports omit landmarks.
- Reports are schema 2. Alongside the exact-tick `move`, `event` and `outcome` (still `unknown` when the frame itself recorded nothing), `lastEvent` carries the most recent event the bout had recorded at or before the frame, as prior context only. Schema 1 reports, without `lastEvent`, remain valid.
- `node tools/replay-review.mjs compare before.json after.json` checks the response to a fix. Reports must be unexpired. Different camera positions may be intentional when fixing camera behavior.
- On localhost or 127.0.0.1 only, use `gameplayEvidence=1` with an open replay. Await `window.frwfReplayFeedback()` for detached views and metadata. Choose observations through the same form to save a complete agent report. Capture alone does not upload anything.

## From a report to a contact check

Run `node tools/replay-review.mjs probe report.json` on a valid, unexpired two-wrestler report. The check uses only catalog IDs and the reduced motion setting to stage a jumping elbow drop and a front grip into Slam with each wrestler leading. Compare the same pair on both builds. The inputs are controlled fixtures, so the result cannot reproduce an arbitrary recording, clear the reported case or supply training labels. Keep the output private under the report's deadline.

Run `node --test tests/impact-clearance.test.js` for guard, evade, rotated replay, size mismatch and report checks. Run `node tools/impact-clearance.mjs --roster --assert` for 24 pairings in both directions, covering 23 wrestlers. To repeat the baseline, use the same measurement tool in a separate checkout of `397c384c8bb1c4b2430225ebc2df84b4469c7f73` without the assertion flag.

| Controlled measurement across 48 trials | Baseline | Revised fit |
| --- | ---: | ---: |
| Median absolute arm-to-torso gap at the recorded hit | 100 mm | 6 mm |
| Largest projected arm-to-torso overlap from 3 ticks before to 18 ticks after impact | 187 mm | 27 mm |
| Median of the closest opposing leg centerline distances during the hold | 33 mm | 231 mm |
| Largest knee step from the hold into the throw | 6 mm | 6 mm |

The elbow check casts vertical rays on a 4 mm grid through the skinned meshes around the striking elbow. Negative values indicate projected overlap, positive values indicate space and null means no shared ray. The grip check samples the thigh and shin axes. Axis spacing cannot guarantee clothing clearance. Inspect the original highlight and matched retest at slow speed on the device, including both sides, the high view and the recovery. Shader displacement, camera occlusion, prop contact and cloth tearing still require visual review.

## Private intake and rollback

The existing LAB binding isolates the review inbox in its own named object. No new namespace, scheduled evaluation, model dispatch or account change. The Worker rejects intake when the server-only FEEDBACK_REVIEW_KEY secret is missing or shorter than 32 characters. Only the operator uses this secret for authenticated reads. Never put it in client code. Same-origin JSON posts use the existing admission ledger, limited to 12 attempts per source per hour, 980,000 bytes per request and 40 outstanding reports. Identical retries receive the same receipt. Reads exclude expired reports. An alarm and subsequent accesses remove expired data. A source recording's earlier expiry takes precedence over the 12-hour maximum in the client. External downloads require separate deletion by the file holder.

On acceptance the Worker also sends a short email notice to the review address in the FEEDBACK_EMAIL var (fear@muse.ai), through the FEEDBACK_MAIL send-email binding, from feedback@frwf2.ja1.io. The notice carries the receipt ID, expiry, build, fighters, frame, tags, score, note and the inbox read command. It never carries image data; the inbox stays the record and the notice is only a pointer to it. Delivery is best-effort: a failed or unconfigured send never changes the intake answer, and an identical retry sends a second notice for the same receipt. Two production prerequisites sit outside the code: the FEEDBACK_REVIEW_KEY secret must be set on the Worker (the operator's enable step; the key is the read credential for private reports and is never committed), and ja1.io must be enabled for Cloudflare Email Sending, or the notice silently does not send while intake keeps working.

Disable the inbox by removing its review secret. Keep the cleanup handler active until outstanding reports expire and storage cleanup is confirmed. A source revert restores the previous UI without changing saved tape formats. Owner deployment, real-device camera review, Worker staging, production build and full qualification remain separate gates.

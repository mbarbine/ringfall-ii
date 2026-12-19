# Playtest correction — Slam, stuck pairs and visual detail

Base 5856ae5344461cffed5f9758121863d0da65bdd2. Direct main integration requested. Standing Slam reserves a payable release before spending the tie acquisition fee, preserves the Slam command when queued for settled hands, and retains the original selection. Slam during a shoulder carry now requests an existing powerbomb release. Superseded commits receive a cancellation receipt. Invalid reciprocal grip/throw/carry ownership is repaired on the current authority clock; valid pairs, including rope spills, are not interrupted. This can change current-rules replays that encounter a previously orphaned pair. Archived rules 30–38 are not modified. Current-rules replay and ranked regression qualification is required.

Desktop Cinema shadows use 2048 square maps rather than 1024; body texture anisotropy increases to 8; the current skin shader adds filtered complexion variation and relief. No new authored mesh or photographic asset is claimed.

Run npm run test:controls, npm test, npm run test:legacy, npm run build and npm run test:browser. New tests assert resolved hit events and HP change, not merely an animation or queued receipt, for direct standing, tie, carried and downed-opponent slams on both seats; also punches, kicks, corner climbing, and orphan recovery. 

## Executed authority checks

Revision: `48eb890da7346ba171ffeeb28abed236404496cf`. The 72 current-rules source modules were retrieved in batches, loaded with a circular-import-aware JavaScript harness, and exercised against the real simulation stepper and local input adapter. Archived rules were not loaded. **32/32 scenarios passed**:

| Scenario | Passed |
|---|---:|
| Standing, established grip, shoulder carry and downed-opponent Slam in both seats | 8/8 |
| Punch and Kick confirmed hit plus input receipt in both seats | 4/4 |
| Orphaned held, thrown, grip, throw, carrier and carried state in both seats | 12/12 |
| All four turnbuckle climb and dismount paths in both seats | 8/8 |

The Slam checks required a started receipt, a resolved throw hit event, reduced opponent HP and exit from the paired action. The grip acquisition and release path returned Freight Elevator and Falls Cutter; shoulder-carry and grounded entries returned Gorilla Press Slam and Dome Powerbomb. These are controlled match-engine scenarios, not live hardware input tests. The normal Node test command, archived replays, full production build, shader compilation, browser/controller playtest, and deployed revision remain unverified. No claim of production qualification is made.

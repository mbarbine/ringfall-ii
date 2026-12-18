# Unleashed — responsive local Open Rules mounts

Base `a281706b1eff209d927fb58e24a08f6e0f6d1f8b`, following merged #49. Only the opt-in local Open Rules match runner calls this expanded CPU policy; ordinary rules39, saved replays and ranked rooms continue to use the existing bot.

- CPU attack alternates against a defended opponent, but confirmed hits allow smacks and technique-dependent holds; bounded three-strike budget, stamina checks and dismount behavior remain.
- CPU defense observes already committed wind-up and recorded blocked contacts. It has a reaction delay and deterministic per-contact decision sample, uses existing guard, bridge, escape and hold-release routes, and never reads the current player's inputs.
- Both roles suspend decisions during a bridge reversal.
- Scale #49's modern crowd cues with individual energy and crowd dial; cap local Reel JSON exports to the public replay-link limit and mark any truncation.

Isolated pure mount and defense checks passed. Added tests; full match integration, actual playability, browser checks and deployment not run in this session. Run `node --test tests/open-rules-adaptive-mount.test.js tests/open-rules-exhibition.test.js tests/free-mount.test.js tests/open-mat-reversal.test.js tests/unleashed-streaming-film.test.js` and standard repository gates. No new authority or save-format changes outside the explicitly opted-in local mode.

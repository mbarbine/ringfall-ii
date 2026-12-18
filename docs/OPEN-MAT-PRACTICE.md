# Open Mat Practice candidate

Base: `e72b29c351df97423b98c23050e8e65b4364ccea`. Local opt-in only, via `/?gym=free-mount` or the Gym selector. Jump / Pin while beside a downed partner, then Punch or Smack, Grab to apply/release the stylized hold, and Dodge to dismount. The ordinary training drill and Quick Match continue to use the existing engine. This opt-in route does not write a tape.

Verification: `node --test tests/free-mount.test.js`. Three fixture tests passed against the pinned current-rules engine with DOM-emulated keyboard. Both seats accepted nine timed punches, Smack, hold pressure/release, and dismount. Waiting past the old time limit generated no attacks; guard and defender escape worked. Additional pre/post twin-engine test required exact ordinary rules-39 JSON for 220 ticks. Main and pose syntax parsed; no browser, physical controller, actual roster rig or production test.

The optional Playwright spec covers the real browser entry and is pending a complete asset run. The opt-in practice is not in Quick Match or rooms. The Linux replay spot-check ran the three original named regression tests unchanged. A separately reported Mac checkout/runtime mismatch remains open and is not cleared by these results.

Roster reachability probe: \x60node tools/ground-roster-probe.mjs\x60 verified all 5,060 combinations from 23 selectable wrestlers, testing every ordered pair of distinct wrestlers, both seats, and five existing isolated ground entries, with real simulation events. This is not proof of every move, matchup geometry, defensive context or physical rig.\n
# Unleashed — phase maturity: persistent bent pose and responsive combat

Base `410229c1559ef9d5bd9697a3155fdce8566bad3a`. Owner requested direct main, fewer tests and full-scope implementation. The latest screenshot reports a wrestler locked in a folded posture for an entire match.

Root-cause candidate confirmed in source: pelvis and abdomen are rotated by articulated landing recoil but were not reset in the next pose sample (only chest, head, hand and boot rotations plus authored limb aim were refreshed). Current rules now restore all bind rotations and positions after capturing the previous solved pose for transition blending, before any new authored poses/IK. New action instances and seek discontinuities reset stale foot/contact history. This preserves the current action's legitimate bending but prevents cumulative spine deformation. Actual rendered screenshot verification remains required.

Combat: Corner toggles off a perched wrestler; releasing Run during the existing coast/rebound window retains eligible forward rush attacks. Same 72-module current-authority harness used on the exact control changes before commit: 22/22 cases passed, including 8 sprint/coast hits (Stampede and Ridge Runner), 4 ring crossing round trips, 2 corner toggles, 2 missile kicks, 2 pin entries, and 4 repeated seeded CPU bouts (12,866 simulated ticks per cohort, zero persistent orphan pairs; two bouts reached the 3,600-tick cap). This is not a full browser or historical replay test.

Presentation: desktop Cinema tightens the quantized combat shadow volume, uses consistent quality allocation, and avoids reporting administrative pair recovery as an impact. World routing samples diagonal obstacle clearance and condition readout exposes observed regional wear. No new authored hero mesh, active-ragdoll system or motion-capture catalog is claimed. No acceptance gate is marked complete based on source alone.

The 0–10 maturity ledger and all 38 acceptance groups remain open until their exact-revision evidence is available. The complete charter is not finished; remote R2 provisioning and native GPU/browser qualification remain blocked in this session.

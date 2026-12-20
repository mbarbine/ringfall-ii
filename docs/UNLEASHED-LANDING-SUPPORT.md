# Landing and running-strike support continuity

Rules 39, opt-in kinetic v2 landings now retain the actual remaining horizontal velocity in the existing landing record. Both feet suppress ordinary gait lift on touchdown, widen their support and absorb the travel direction using bounded offsets; lead and trail resume gait at distinct phases over twelve ticks. The recorded support direction does not change when the stick reverses. The existing lower-body IK and impact compression remain authoritative for presentation; the solver does not change commands, match positions or hit windows. Missing velocity in older records falls back to a stationary support envelope.

Standing strikes can now seed their support from the immediately preceding solved running boot sample, on the same surface with fresh ownership and a 0.70 m distance guard. The new carry excludes paired, airborne, guard, skid and landing states, and special authored attacks still retain their existing solver. No new combat lockout is introduced.

The local gameplay observer counts applied landing and running support and records the immediate post-IK landing target residual per boot. It is not proof of final mesh clearance. The browser movement journey now requires actual two-boot landing solver coverage and adds a screenshot checkpoint.

Executed in Node 22.16.0: 3/3 new component tests, 2,160 landing configurations at 120 samples each and support ownership boundary cases. Full authenticated checkout retry failed GitHub DNS; real Three.js, match-step and Playwright tests have not been executed here. No live deployment verification is claimed.

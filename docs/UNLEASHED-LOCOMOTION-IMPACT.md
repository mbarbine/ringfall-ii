# Unleashed — grounded movement and sustained injury feedback

Base `8d03bcf5aa9a02e77558bcfb5c557f4421678da7`. Follow-up to owner-reported twitchiness. Current renderer only; authority, damage, inputs, replay format and archived source remain unchanged.

- Complete transition cache with spine, hands and feet; neutral gait facing uses bounded shortest-arc turns on consecutive samples, exact heading on seek. Reduce competing idle sway. Near zero velocity, the directional step target collapses before reversal; planted phase and normal-speed stride equation are retained.
- Persistent observed side-specific leg damage now informs foot lift and recovery stance after transient leg-hit decay. No gameplay penalty is introduced. Facial effort uses stable clock phase, and head contusions are derived from observed damage rather than bleeding. Blood toggle still suppresses blood; non-blood bruising remains visible.
- Regional contact recoil emphasizes first yield and damps the reverse lobe. No new or exaggerated hit events, no forced camera motion, no extra particle or mesh allocation.

Qualification: added low-speed reversal, turn-wrap/seek and regional-injury tests to the existing athletic motion suite. Exact-revision full repository and browser runs, paired rig contact/floor clearance, GPU shader compilation, device review and deployment receipt still required. This increment does not establish that all twitchiness or slipping is fixed. Do not mark charter acceptance complete.

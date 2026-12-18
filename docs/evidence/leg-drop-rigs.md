# Leg Drop: real-rig contact check

Run `node tools/leg-drop-fit.mjs --assert` in a complete checkout. The probe loads the shipped Chad and Dale GLBs, stages an explicit Kick against a downed opponent in rules 39, and runs the real pose graph after the authoritative hit. It measures a point in the central 56% of the striking lower leg against a torso landmark, not whole-mesh collision. It also verifies that rendering does not mutate match state.

| Actual fixture | Calf gap one tick after impact, before → after | Median post-contact gap, before → after |
| --- | ---: | ---: |
| Chad dropping onto Dale | 229 → 197 mm | 184 → 159 mm |
| Dale dropping onto Chad | 214 → 183 mm | 169 → 144 mm |

Each ordering ran at three world headings. All 90 matched follow-through frames got closer; the new fit also starts on the impact tick itself (185 and 170 mm respectively); minimum floor-relative boot height stayed 20 mm. The initial measurements at the middle of the thigh overstated the separation because the pose lands with the lower leg. The earlier and revised fitted paths above are matched fixtures, not a comparison to reduced motion. The probe reports reduced motion separately.

The fit starts sooner on an already confirmed clean hit and adjusts only the striking boot's horizontal target, by at most 9 cm, while respecting the previous 18.5 cm pelvis bound. Guard, evade, reduced motion, the support boot target, authority, and replay data are unchanged. The tested model files were matched to the existing repository blobs. This is numerical rig evidence for two wrestlers, not native-GPU footage, a full character-mesh penetration guarantee, or complete roster qualification.

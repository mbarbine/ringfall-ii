# Defensive backstep support

Ordinary 17-tick rules-39 dodge previously moved the root backwards without entering the boot ground solver. The new seekable phase envelope steps the trailing boot back first, then the lead boot, with no overlapping swing and bounded horizontal offsets of 0.34 m and swing lift of 0.075 m. It compensates for the existing nominal 2.4 m/s backstep translation on unobstructed ground. Actual obstacle, rope and body clearance can shorten that translation; this is not a collision guarantee. Existing limb IK and pelvis reach limits still apply, and the lateral weave remains unchanged. Authority, costs, input selection and action timing are untouched.

The opt-in gameplay evidence collector records applied two-foot defensive support and immediate post-IK residuals. The keyboard browser journey starts a sprint, executes the ordinary dodge, resumes movement and exercises explicit punch and kick inputs. Checkpoints attach PNG and correlated JSON, not guaranteed exact contact frames. Full running combination coverage and defensive weave articulation remain open.

Executed Node 22.16.0: 3/3 pure component tests, including 123,120 mirrored/rotated stationary-support samples. Tested blobs verified. Full checkout retry failed GitHub DNS; Three.js and Playwright are not executed here. No production verification.

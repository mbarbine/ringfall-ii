# Inverted lift · private motion regression fixture

The owner approved retaining derived motion in the private repository. Keep
this fixture outside the public bundle. It contains no source media, identity
model, raw captures, or permission for training or gameplay promotion.

## Coordinate and time conventions

`inverted-lift.asc` contains sparse point annotations. The first token
`DERIVED` replaces the source digest and cannot authorize a source attachment.
The remaining header fields are the window label, first excluded frame (50),
grid pixels per metre (101), horizontal origin (150), floor y (320), crop
offset (200, 40) and image-to-grid scale (0.55). Coordinates start at the
top left. For a point `x,y,z`, the weak-perspective goal in metres is
`((x - 150) / 101, (320 - y) / 101, z / 100)`. To express a screen proxy
in original display pixels use `((x + 200) / 0.55, (y + 40) / 0.55)`.

Both files use zero-based relative frame indices. Subtract 21,134 from the
original frame number. The original manual timing cue maps to 54 (±4 frames).
The nominal 30 Hz interval from frame 0 through 62 includes 125 samples at
60 Hz when both endpoints are retained. This fixture has no original PTS
ledger. Preserve the decoded clock for independent source jobs.

## Evidence and validation

Each row names a role and a channel, followed by `frame,basis,x,y,z` tuples.
A supports B. Each role has eight channels. The shin target indicates knee
bend. Across 17 distinct frames, 176 tuples include 111 O (manual visible
image proxies), 37 I (uncertain or occluded estimates) and 28 A (authored
continuation). All z coordinates are authored centimetres. The cut at frame
50 changes camera. Later positions remain in the preceding coordinate system
as authored goals. No sample establishes measured 3D motion or contact.

`holdout.json` contains 15 separately marked screen proxies for B at frames
12, 20, 32 and 44. None of those frames occur in either role's anchor set.
Compare predicted goal projections with these points in common units, report
each frame independently, then average the four per-frame errors. These are
within-shot checks with manual uncertainty and no independent clip validation.

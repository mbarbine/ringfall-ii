# FRWF2 video-to-motion pipeline

This optional offline tool turns supplied reference material into traceable review artifacts. It does not change the game bundle, its 60 Hz authority, live animations, action registry, or training policy.

## Video intake

```bash
# Repository root; use private paths outside the Git checkout for all media and outputs.
python tools/refinement-video/video.py /private/source.mp4 /private/reference-bundle /private/new-video-review
```

The reference bundle must use `frwf2.motion-reference.bundle.v1`, identify the exact source SHA-256, contain source frame ranges and 2D guide coordinates, and carry the original nonrenewing evidence expiry. Expired evidence, a source mismatch, unsafe clip paths and conflicting output directories are rejected. Existing source bytes are never overwritten.

Install the optional Python dependencies from this directory's `requirements.txt`. FFmpeg and FFprobe with H.264 encoding are also required. The game itself does not acquire a Python runtime dependency.

The intake records every decoded presentation timestamp and frame's image metrics, candidate cuts, duplicate/downsample candidates and timestamp gaps. It emits source coverage and unannotated intervals explicitly. It makes exact-frame wide, annotation-following full-body, detail, and cut-bounded context clips. Detail framing intentionally crops some anatomy; cropping and output scaling do not recover new captured detail. All review media is silent; audio presence and stream metadata remain in the report.

Sharpness, exposure and changes are image proxies. Candidate cut boundaries are not verified semantic edits. Source pose guides remain manual or interpolated; there is no automatic pose model, calibrated 3D, contact inference or training admission in video intake. Variable frame rates remain measurable, but camera export is held until an explicit resampling policy is supplied. Re-encoding a source as CFR does not establish that its original capture had no missing movement.

## Local verification

```bash
# Real FFmpeg fixtures test decoded timing, exact clips, crops and negative input paths.
python -m unittest discover -s tests/refinement-video-pipeline -p 'test_*.py' -v
```

No raw performer video, reference coordinates or source-derived outputs belong in Git. Keep private artifacts at their inherited expiry. Export checks do not physically delete copied downloads.

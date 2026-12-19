# Unleashed — production polish: soundtrack and media integrity

- Selected exhibition clips can include synthesized game impact, crowd cue and match-end audio through a dedicated Web Audio destination. No microphone, music capture, speaker duplication, or upload. Audio opt-out preserves silent export. Audio is captured at the actual playback rate; the standalone HTML crowd loop and DOM overlays are not captured.
- A result before the clip boundary now finishes recording rather than waiting for timeout. Cancellation during encoder finalization discards the output. Audio tracks are cloned for the recorder and the dedicated graph is closed on completion or cancellation.
- R2 runtime rejects a mismatched SHA-256 checksum when R2 supplies one and validates cache response length and ETag. Absent object checksum metadata still relies on deployment-time full byte verification. Failed remote prepare invalidates an older generated overlay before verifying bytes.

Run `node --test tests/clip-video.test.js tests/media-delivery.test.js tests/sound.test.js`, then full repository and browser checks, and verify actual exported audio/video playback, tab hiding, cancellation and silent mode. Verify the authenticated remote bucket separately. No live deployment, hardware verification or native WebGPU claim.

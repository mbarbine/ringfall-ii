# Ringfall impact polish

This candidate changes presentation, not rules or replay data. It does not slow competitive play or force a camera cut on a player.

- **Powerbomb:** the last part of the carrier's authored throw drives down into the existing foot-plant solve. The confirmed landing carries a short compression, rebound, and small asymmetric settling of the receiver's legs through the existing constrained limbs. The accent ends after 19 ticks. Escaped throws get no landing accent; reduced motion bypasses the new recoil.
- **Contact spray:** a few existing non-mist droplets briefly read larger and brighter. The maximum particle count is unchanged. Low graphics uses a stable subset on larger bursts. Misses do not get a marked spray; blood-off, zero intensity and reduced motion stay respected. Rewind restores the same contact origin and positions.
- **Sound:** a drive, an aerial and a signature now have different accents, and blocked hits use the softer guard mix. When multiple event ticks arrive in one render batch, the audio can spread them by at most 34 ms. This keeps a fracture and its landing distinct without adding simulation or input latency. Mute disconnects and cancels queued audio.
- **Highlight editing:** in Exhibition select an observed moment and use Auto at 1×. A heavy throw or aerial slows into contact and comes out through the release; a counter gets a shorter, side-on beat. Pin counts leave room for the referee. Each recorded tick accounts for its own playback time, so the clip stops at the same recorded endpoint even if browser paints occur at different rates. Manual camera and reduced motion take priority; shared clip bounds remain exact.

## Evidence and limits

- The staged Powerbomb hit was sampled from a real rules-39 bout fixture at contact, five ticks later, rebound, and settled. This verifies cue timing and unchanged state, not collision quality on every GLB rig.
- An isolated 960 × 540 Chromium software-WebGL fixture counted 116 qualifying red contrast pixels versus 64 before, 0 with blood off, and 0 with reduced FX. The particle count stayed fixed; this is not proof of every arena/camera or native GPU performance.
- Native OfflineAudioContext tests distinguished clean, blocked, missed and muted cues. The real Exhibition draw routine was separately exercised in a headless logic harness across an exact endpoint, auto/manual and reduced-motion conditions, and the unchanged live tick rate.
- Still required before claiming visual signoff: a rendered, normal-speed Powerbomb clip with actual Chad and Dale, checked from both sides and at ringside; in-game slow playback through the same contact; iPhone and controller tests; the full historical and room suites. No full-catalog or photorealism claim.

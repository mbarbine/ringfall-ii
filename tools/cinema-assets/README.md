# Cinema asset pipeline (Ringfall 0.8)

For original FRWF performers, motion capture, photography, real audio and interactive animation integration see [capture production](../../docs/FRWF-CAPTURE-PRODUCTION.md). This existing deterministic generator remains procedural; it does not ingest mocap or produce photoreal hero rigs. Runtime expansion is gated until freeze exit.

`generate.py` is a pure-stdlib, fully deterministic procedural generator
(seeded LCG — same recipe, same bytes) for the repeatable asset classes
the cinema layer needs:

- **Venue lighting plates** (`plates/`) — per-venue mood/grade references:
  yard dusk, underground sodium, dome neutral, plus an RGBA portrait
  vignette plate for close-up framing and highlight cards.
- **Atmosphere sprites** (`sprites/`) — a 4x4 soft-particle sheet for
  dust motes and crowd air.
- **Grunge texture** (`textures/`) — tiling value-noise mat grime/scuff
  (greyscale; use as roughness/overlay for sweat-darkened backyard canvas).
- **Audio stingers** (`audio/`) — WAV masters: impact thump, impact slap,
  crowd swell, rope twang. Layer under the existing impact/crowd audio.

## Usage

```sh
python3 tools/cinema-assets/generate.py /path/to/staging
```

Writes the assets plus `ASSET-MANIFEST.json` (name, purpose, target path
under `public/cinema/`, byte size, size budget, sha256).

## Rules

- Generated binaries are **staged, never pushed through the API** (the
  1 MB Contents ceiling). Copy them into their `public/cinema/...`
  targets in a full checkout and commit with git.
- Every asset carries a size budget in the manifest; the generator
  reports OVER if one is exceeded.
- Rigged `.glb` characters/venues are **not** generatable here — they
  remain authored work (Blender/mocap pipeline, charter Phase 2). This
  pipeline covers plates, sprites, textures and audio stingers only.

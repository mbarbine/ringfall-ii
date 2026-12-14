# Published rules 30 source archive

This directory preserves the source deployed from PR #15 without editing its runtime
bytes. New behavior and dispatch wrappers belong outside this archive.

## Provenance

- Repository: `mbarbine/plathorm-FRWF-2`
- Exact source head: `708faa43598663504997f7cabac2ebeb015d0a2c`
- Published merge: `d1a428f7b584645a2741faa5253c44ddc3086dda`
- Both commits have tree `594e3064bc28317ca138810d93814b9903957996`.
- The 119 copied files total 999,484 bytes. Every file's Git blob SHA was verified
  against that remote tree; `manifest.json` also records its SHA-256.

## Entry points and layout

The original repository-relative structure is preserved beneath this directory:

- `src/simulation.js`: authoritative rules and input grammar.
- `src/broadcast.js`: packet fields, decoding and frame sampling.
- `src/arena.js`: full arena and presentation lifecycle.
- `src/controls.js`: original HUD guidance and control advice.
- `src/ensemble.js`, `src/actors.js`, `src/impact.js`: additional immutable entry points
  already contained in the same dependency closure.

All local imports remain inside the archived `src/` directory. The closure includes
`src/data/catalog.json`, `src/data/visuals.json`, `src/data/crowd-anchors.json` and all
nine required heritage modules. No computed module imports, escaping relative imports,
or source imports of the project package file were found.

## Shared runtime and assets

Bare imports use the owning project's pinned `three` version 0.187.0 and its GLTF,
BufferGeometry and SkeletonUtils helpers. Node/Vite module semantics come from the
owning project's ESM package. Future dependency changes require legacy compatibility
checks; this source archive does not vendor Three.js.

Public models, textures, audio and other binaries are not duplicated. Original absolute
asset URLs and content-hashed references are unchanged. Keep the referenced public
assets available while rules 30 replays and rooms are supported.

## Integrity and migration

Do not patch these copied source files to implement rules 31 or later. Select this
archive through external dispatch and lifecycle adapters. Source copying is not itself
proof that those adapters preserve authority, packets or rendering: verify the actual
dispatched rules 30 path against this baseline. `manifest.json` distinguishes the copied
source bytes from the generated provenance metadata in this directory.

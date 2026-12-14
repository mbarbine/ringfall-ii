# Published rules 32 source archive

This directory preserves the public 0.33.0 source after PR #20 without editing its runtime
bytes. New behavior and dispatch wrappers belong outside this archive.

## Provenance

- Repository: `mbarbine/plathorm-FRWF-2`
- Exact source head: `fd0824015e693bcae0966f6e1945de3baa1d7d63`
- Published merge: `fd0824015e693bcae0966f6e1945de3baa1d7d63`
- The published source has tree `325ce96744dbd7cbf849e87fa7abfba50ae6872c`.
- The 124 copied files total 1,061,958 bytes. Every file's Git blob SHA was verified
  against that remote tree; `manifest.json` also records its SHA-256.

## Entry points and layout

The original repository-relative structure is preserved beneath this directory:

- `src/simulation.js`: authoritative rules and input grammar.
- `src/broadcast.js`: packet fields, decoding and frame sampling.
- `src/arena.js`: full arena and presentation lifecycle.
- `src/controls.js`: original HUD guidance and control advice.
- `src/call-pad.js`: original contextual command labels and selection.
- `src/ensemble.js`, `src/actors.js`, `src/impact.js`: additional immutable entry points
  already contained in the same dependency closure.

All local imports remain inside the archived `src/` directory. The closure includes
`src/data/catalog.json`, `src/data/visuals.json`, `src/data/crowd-anchors.json` and all
nine required heritage modules. No computed module imports, escaping relative imports,
or source imports of the project package file were found.

## Shared runtime and assets

Bare imports use the owning project's pinned `three` version 0.187.0 and its GLTF,
BufferGeometry, SkeletonUtils and RoundedBoxGeometry helpers. Node/Vite module semantics come from the
owning project's ESM package. Future dependency changes require legacy compatibility
checks; this source archive does not vendor Three.js.

Public models, textures, audio and other binaries are not duplicated. Original absolute
asset URLs and content-hashed references are unchanged. Keep the referenced public
assets available while rules 32 replays and rooms are supported.

## Integrity and migration

Do not patch these copied source files to implement rules 33 or later. Select this
archive through external dispatch and lifecycle adapters. Source copying is not itself
proof that those adapters preserve authority, packets or rendering: verify the actual
dispatched rules 32 path against this baseline. `manifest.json` distinguishes the copied
source bytes from the generated provenance metadata in this directory.

# Published rules 31 source archive

This directory preserves the public 0.32.1 source after PRs #16, #17 and #18 without editing its runtime
bytes. New behavior and dispatch wrappers belong outside this archive.

## Provenance

- Repository: `mbarbine/plathorm-FRWF-2`
- Exact source head: `42152da6f77de0442554c8d50f4efe0c04cd6eb9`
- Published merge: `42152da6f77de0442554c8d50f4efe0c04cd6eb9`
- The published source has tree `56896815c7e5f0f8ef80370560677b67c6f4fc35`.
- The 121 copied files total 1,037,861 bytes. Every file's Git blob SHA was verified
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
assets available while rules 31 replays and rooms are supported.

## Integrity and migration

Do not patch these copied source files to implement rules 32 or later. Select this
archive through external dispatch and lifecycle adapters. Source copying is not itself
proof that those adapters preserve authority, packets or rendering: verify the actual
dispatched rules 31 path against this baseline. `manifest.json` distinguishes the copied
source bytes from the generated provenance metadata in this directory.

## Call-pad closure extension

The exact published `src/call-pad.js` is now included so historical named choices can use their own rules 31 implementation. Its dependencies were already present. All 121 earlier source files remain byte-identical; the closure now contains 122 files and 1,043,723 source bytes. The manifest retains the previous fingerprint as a dated extension record. No published source bytes were rewritten.

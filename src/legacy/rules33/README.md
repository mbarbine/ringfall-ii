# Published rules 33 source

This directory preserves the exact source dependency closure of published rules 33, commit [`dd75b102da3af3d0192dc8b602d21278e403bb44`](https://github.com/mbarbine/plathorm-FRWF-2/commit/dd75b102da3af3d0192dc8b602d21278e403bb44) and tree `ca1ab1d1507f6d73bfa854f30784ab34aa5a6aad`. It contains 125 files (1,072,461 source bytes).

The authority, packet codec, full Arena, control guidance and call-pad entry points retain their original relative imports and bytes. Each file's Git blob and SHA-256 appear in [manifest.json](manifest.json). Local dependency traversal used the JavaScript AST; it found no unresolved module imports or dependencies outside the copied source layout.

New behavior and dispatch wrappers belong outside this directory. Do not repair, renumber or reformat these copied source files. Rendering loads this graph only for its published rules version. The authority registry imports only the simulation graph, which has no external package imports.

Public binaries are shared through their original URLs and are not duplicated here. Rendering uses the existing pinned Three.js 0.187.0 dependency and its listed addons. The manifest and this README are provenance records rather than copied upstream files.

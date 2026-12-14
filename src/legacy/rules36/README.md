# Published rules 36 source

This directory preserves the exact source dependency closure of published rules 36, commit [`afa4475d1bd1975658c9d9572d0f1549da8a3303`](https://github.com/mbarbine/plathorm-FRWF-2/commit/afa4475d1bd1975658c9d9572d0f1549da8a3303) and tree `9974ce754532f3228e87ce097b3216050933e1a8`. It contains 131 files (1,124,298 source bytes).

The authority, packet codec, full Arena, control guidance and call-pad entry points retain their original relative imports and bytes. Each file's Git blob and SHA-256 appear in [manifest.json](manifest.json). Local dependency traversal used the JavaScript AST; it found no unresolved module imports or dependencies outside the copied source layout.

New behavior and dispatch wrappers belong outside this directory. Do not repair, renumber or reformat these copied source files. Rendering loads this graph only for its published rules version. The authority registry imports only the simulation graph, which has no external package imports.

Public binaries are shared through their original URLs and are not duplicated here. Rendering uses the existing pinned Three.js 0.187.0 dependency and its listed addons. The manifest and this README are provenance records rather than copied upstream files.

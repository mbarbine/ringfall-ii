# Published rules 35 source

This directory preserves the exact source dependency closure of published rules 35, commit [`e50a50da5794329fc90e3b276ebba3e42a4c5c77`](https://github.com/mbarbine/plathorm-FRWF-2/commit/e50a50da5794329fc90e3b276ebba3e42a4c5c77) and tree `bd9ec304eeb9eb85dcc58eab8aadf9df1a096dc7`. It contains 130 files (1,115,034 source bytes).

The authority, packet codec, full Arena, control guidance and call-pad entry points retain their original relative imports and bytes. Each file's Git blob and SHA-256 appear in [manifest.json](manifest.json). Local dependency traversal used the JavaScript AST; it found no unresolved module imports or dependencies outside the copied source layout.

New behavior and dispatch wrappers belong outside this directory. Do not repair, renumber or reformat these copied source files. Rendering loads this graph only for its published rules version. The authority registry imports only the simulation graph, which has no external package imports.

Public binaries are shared through their original URLs and are not duplicated here. Rendering uses the existing pinned Three.js 0.187.0 dependency and its listed addons. The manifest and this README are provenance records rather than copied upstream files.

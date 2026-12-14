# Published rules 37 source

This directory preserves the exact source dependency closure of published rules 37, commit [`8c8a608d0cba067fedf053777ce4ca9648055940`](https://github.com/mbarbine/plathorm-FRWF-2/commit/8c8a608d0cba067fedf053777ce4ca9648055940) and tree `695d4e3963e39019262a9a5c9ddf1b831ab61f68`. It contains 133 files (1,133,618 source bytes).

The authority, packet codec, full Arena, control guidance and call-pad entry points retain their original relative imports and bytes. Each file's Git blob and SHA-256 appear in [manifest.json](manifest.json). Local dependency traversal used the JavaScript AST; it found no unresolved module imports or dependencies outside the copied source layout.

New behavior and dispatch wrappers belong outside this directory. Do not repair, renumber or reformat these copied source files. Rendering loads this graph only for its published rules version. The authority registry imports only the simulation graph, which has no external package imports.

Public binaries are shared through their original URLs and are not duplicated here. Rendering uses the existing pinned Three.js 0.187.0 dependency and its listed addons. The manifest and this README are provenance records rather than copied upstream files.

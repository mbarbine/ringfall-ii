# Published rules 34 source

This directory preserves the exact source dependency closure of published rules 34, commit [`4dce20915d6f5ad2410786993395d210ab49c34d`](https://github.com/mbarbine/plathorm-FRWF-2/commit/4dce20915d6f5ad2410786993395d210ab49c34d) and tree `129ecfed6a99e43cb0949d0779ea50deb82cb6b3`. It contains 127 files (1,092,612 source bytes).

The authority, packet codec, full Arena, control guidance and call-pad entry points retain their original relative imports and bytes. Each file's Git blob and SHA-256 appear in [manifest.json](manifest.json). Local dependency traversal used the JavaScript AST; it found no unresolved module imports or dependencies outside the copied source layout.

New behavior and dispatch wrappers belong outside this directory. Do not repair, renumber or reformat these copied source files. Rendering loads this graph only for its published rules version. The authority registry imports only the simulation graph, which has no external package imports.

Public binaries are shared through their original URLs and are not duplicated here. Rendering uses the existing pinned Three.js 0.187.0 dependency and its listed addons. The manifest and this README are provenance records rather than copied upstream files.

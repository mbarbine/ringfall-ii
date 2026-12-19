// src/archive/renderers.js
// Keep historical graphics out of the current renderer's source and load
// an explicit frozen arena only when a historical snapshot is requested.
import {snapshotRevision} from "./revisions.js";
const loaders=new Map([
  [30,()=>import("../legacy/rules30/src/arena.js")],
  [31,()=>import("../legacy/rules31/src/arena.js")],
  [32,()=>import("../legacy/rules32/src/arena.js")],
  [33,()=>import("../legacy/rules33/src/arena.js")],
  [34,()=>import("../legacy/rules34/src/arena.js")],
  [35,()=>import("../legacy/rules35/src/arena.js")],
  [36,()=>import("../legacy/rules36/src/arena.js")],
  [37,()=>import("../legacy/rules37/src/arena.js")],
  [38,()=>import("../legacy/rules38/src/arena.js")],
]);
export const archiveRendererRevision=rules=>snapshotRevision(rules);
export const archivedArenaLoader=rules=>loaders.get(snapshotRevision(rules))??null;

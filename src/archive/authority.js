// src/archive/authority.js
// Frozen authorities are isolated from feature development in src/simulation.js.
import {snapshotRules,snapshotRevision,historicalAuthorityRevision} from "./revisions.js";
import * as r30 from "../legacy/rules30/src/simulation.js";
import * as r31 from "../legacy/rules31/src/simulation.js";
import * as r32 from "../legacy/rules32/src/simulation.js";
import * as r33 from "../legacy/rules33/src/simulation.js";
import * as r34 from "../legacy/rules34/src/simulation.js";
import * as r35 from "../legacy/rules35/src/simulation.js";
import * as r36 from "../legacy/rules36/src/simulation.js";
import * as r37 from "../legacy/rules37/src/simulation.js";
import * as r38 from "../legacy/rules38/src/simulation.js";
const modules=new Map([[30,r30],[31,r31],[32,r32],[33,r33],[34,r34],[35,r35],[36,r36],[37,r37],[38,r38]]);
export const preservedRules=snapshotRules;
// Retain the established snapshot-only adapter for old public input cleaning.
export const preservedAuthority=rules=>modules.get(snapshotRevision(rules))??null;
// Rules 1–29 execute on their archived shared-band source, not live code.
export const historicalMatchAuthority=rules=>modules.get(historicalAuthorityRevision(rules))??null;

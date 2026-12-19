// src/archive/guidance.js
// Historical UI/command dispatch only. Modern callers use their own implementation.
import {historicalGuidanceRevision} from "./revisions.js";
import * as r30 from "../legacy/rules30/src/controls.js";
import * as r31 from "../legacy/rules31/src/controls.js";
import * as r32 from "../legacy/rules32/src/controls.js";
import * as r33 from "../legacy/rules33/src/controls.js";
import * as r34 from "../legacy/rules34/src/controls.js";
import * as r35 from "../legacy/rules35/src/controls.js";
import * as r36 from "../legacy/rules36/src/controls.js";
import * as r37 from "../legacy/rules37/src/controls.js";
import * as r38 from "../legacy/rules38/src/controls.js";
const modules=new Map([[30,r30],[31,r31],[32,r32],[33,r33],[34,r34],[35,r35],[36,r36],[37,r37],[38,r38]]);
export const archivedGuidance=rules=>modules.get(historicalGuidanceRevision(rules))??null;

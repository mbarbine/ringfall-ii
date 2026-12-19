// src/archive/commands.js
// Historical UI/command dispatch only. Modern callers use their own implementation.
import {historicalGuidanceRevision} from "./revisions.js";
import * as r30 from "../legacy/rules30/src/context-command.js";
import * as r31 from "../legacy/rules31/src/context-command.js";
import * as r32 from "../legacy/rules32/src/context-command.js";
import * as r33 from "../legacy/rules33/src/context-command.js";
import * as r34 from "../legacy/rules34/src/context-command.js";
import * as r35 from "../legacy/rules35/src/context-command.js";
import * as r36 from "../legacy/rules36/src/context-command.js";
import * as r37 from "../legacy/rules37/src/context-command.js";
import * as r38 from "../legacy/rules38/src/context-command.js";
const modules=new Map([[30,r30],[31,r31],[32,r32],[33,r33],[34,r34],[35,r35],[36,r36],[37,r37],[38,r38]]);
export const archivedCommands=rules=>modules.get(historicalGuidanceRevision(rules))??null;

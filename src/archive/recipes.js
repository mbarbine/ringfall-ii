// src/archive/recipes.js
import {snapshotRevision} from "./revisions.js";
import {recipesFor as r30} from "../legacy/rules30/src/impact.js";
import {recipesFor as r31} from "../legacy/rules31/src/impact.js";
import {recipesFor as r32} from "../legacy/rules32/src/impact.js";
import {recipesFor as r33} from "../legacy/rules33/src/impact.js";
import {recipesFor as r34} from "../legacy/rules34/src/impact.js";
import {recipesFor as r35} from "../legacy/rules35/src/impact.js";
import {recipesFor as r36} from "../legacy/rules36/src/impact.js";
import {recipesFor as r37} from "../legacy/rules37/src/impact.js";
import {recipesFor as r38} from "../legacy/rules38/src/impact.js";
const archive=new Map([[30,r30],[31,r31],[32,r32],[33,r33],[34,r34],[35,r35],[36,r36],[37,r37],[38,r38]]);
export const archivedRecipes=rules=>archive.get(snapshotRevision(rules))?.(rules)??null;

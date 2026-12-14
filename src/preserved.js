// src/preserved.js
// Published authorities keep their own module graph; Workers never import renderers here.
import * as rules30 from "./legacy/rules30/src/simulation.js";
import * as rules31 from "./legacy/rules31/src/simulation.js";
import * as rules32 from "./legacy/rules32/src/simulation.js";
import * as rules33 from "./legacy/rules33/src/simulation.js";
import * as rules34 from "./legacy/rules34/src/simulation.js";
import * as rules35 from "./legacy/rules35/src/simulation.js";
import * as rules36 from "./legacy/rules36/src/simulation.js";
import * as rules37 from "./legacy/rules37/src/simulation.js";
import * as rules38 from "./legacy/rules38/src/simulation.js";

export const preservedRules = Object.freeze([30, 31, 32, 33, 34, 35, 36, 37, 38]);
const authorities = new Map([
  [30, rules30], [31, rules31], [32, rules32], [33, rules33],
  [34, rules34], [35, rules35], [36, rules36], [37, rules37], [38, rules38],
]);
export const preservedAuthority = rules => authorities.get(rules) ?? null;

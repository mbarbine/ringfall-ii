// src/archive/room-input.js
// Older room input grammars are not part of the modern command queue.
import {directActions as r32} from "../legacy/rules32/src/roughhouse.js";
import {directActions as r34} from "../legacy/rules34/src/roughhouse.js";
export function historicalDirectActions(version){
 return version>=34&&version<=38?r34:version>=32&&version<=33?r32:[];
}

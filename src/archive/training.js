// src/archive/training.js
// Frozen training labels and hold coaching are presentation data.
import {historicalTrainingRevision} from "./revisions.js";
import {drills as d30} from "../legacy/rules30/src/league.js";
import {holdAdvice as h30} from "../legacy/rules30/src/chain.js";
import {drills as d31} from "../legacy/rules31/src/league.js";
import {holdAdvice as h31} from "../legacy/rules31/src/chain.js";
import {drills as d32} from "../legacy/rules32/src/league.js";
import {holdAdvice as h32} from "../legacy/rules32/src/chain.js";
const archive=new Map([[30,{drills:d30,holdAdvice:h30}],[31,{drills:d31,holdAdvice:h31}],[32,{drills:d32,holdAdvice:h32}]]);
export const archivedTraining=rules=>archive.get(historicalTrainingRevision(rules))??null;

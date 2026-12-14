// src/demonstration.js
// Teach the current controls with ordinary inputs on the selected rigs.
import {currentRules} from "./league.js";
export function switchTape(options){
  return {v:currentRules,demo:true,options:{...options,mode:"training",drill:"switch",venue:"dome",rules:currentRules},
    changes:[[0,{act:"grapple"}],[1,{}],[8,{act:"dodge"}],[9,{}],[31,{act:currentRules>=31?"action":"punch"}],[32,{}]]};
}

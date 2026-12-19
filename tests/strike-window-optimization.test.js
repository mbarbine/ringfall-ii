// tests/strike-window-optimization.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {contactEnd,strikeWindow} from "../src/exchange.js";
import {moves} from "../src/league.js";
test("pre-contact pruning preserves every eligible contact and one miss boundary",()=>{
 for(const move of Object.values(moves)){
  if(!Number.isFinite(move.anticipationDuration)||!Number.isFinite(move.activeDuration))continue;
  const last=Math.floor(contactEnd(move)*60);
  for(let age=0;age<=last+4;age++){
   const prior=age<=last&&age*(1/60)>=move.anticipationDuration;
   assert.equal(strikeWindow(move,age)==="active",prior,move.id+" tick "+age);
   assert.equal(strikeWindow(move,age)==="expire",age===last+1,move.id+" expire "+age);
  }
 }
});

// tests/strike-receipt-timing.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {StrikeTiming} from "../src/strike-timing.js";
function fixture(){
 const watch=new StrikeTiming();
 const f={mode:"attack",action:"jab",age:0,target:1,strikeKey:"P",actionInstance:4,
  inputReceipts:[{status:"started",pressedAt:10,tick:30,move:"jab",actionInstance:4}]};
 const match={version:39,tick:30,options:{drill:"timing"},players:[f,{}],events:[]};
 watch.observe(match,{});
 return {watch,f,match};
}
test("queued hit timing includes recovery and excludes the other seat's event",()=>{
 const {watch,f,match}=fixture();
 match.tick=38;f.age=8;
 match.events=[{t:38,type:"punch",outcome:"hit",attacker:1,defender:0,move:"jab"}];
 watch.observe(match,{});assert.equal(watch.landed.length,0);
 match.events.push({t:38,type:"punch",outcome:"hit",attacker:0,defender:1,move:"jab"});
 watch.observe(match,{});assert.equal(watch.landed[0],29);
 assert.equal(watch.active,null);
});
test("a parry or evasion cannot be counted as a landed hit",()=>{
 for(const [type,outcome] of [["parry","block"],["miss","evade"]]){
  const {watch,f,match}=fixture();match.tick=38;f.age=8;
  match.events=[{t:38,type,outcome,attacker:0,defender:1,move:"jab"}];
  watch.observe(match,{});assert.equal(watch.landed.length,0);
  assert.equal(watch.misses,outcome==="evade"?1:0);
  assert.equal(watch.active,null);
 }
});

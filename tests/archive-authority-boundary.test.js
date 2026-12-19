// tests/archive-authority-boundary.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {historicalMatchAuthority} from "../src/archive/authority.js";
test("shared-band matches execute directly on the frozen authority",()=>{
 for(const rules of [1,7,15,20,25,28,29,30,38]){
  const options={rules,seed:17,ids:["chad","dale"],venue:"dome"};
  const archived=historicalMatchAuthority(rules);
  const live=createMatch(options),reference=archived.createMatch(options);
  assert.deepEqual(live,reference);
  for(let i=0;i<120;i++){
   const cmd={0:{x:i<30?1:0,act:i%20===0?"punch":null}};
   step(live,cmd);archived.step(reference,cmd);
   assert.deepEqual(live,reference);
  }
 }
 assert.equal(historicalMatchAuthority(currentRules),null);
 assert.equal(createMatch().version,currentRules);
});

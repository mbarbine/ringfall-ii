// tests/neutral-selection.test.js
// Neutral intent changes contextual scores without replacing the seeded choice mechanism.
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {observeDecisions} from "../src/exchange-read.js";
import {moveAt} from "../src/league.js";

test("real neutral Punch presses retain weighted legal choices and avoid an immediate eligible repeat",()=>{
  let m=createMatch({rules:39,closeStart:true,seed:17,ids:["chad","dale"]});
  let presses=0,compared=0,alternatives=0;
  for(let tick=0;tick<600 && presses<8;tick++) {
    step(m,[{},{guard:true}]);
    const [f,p]=m.players;
    if(f.mode!=="ready" || !["ready","stun","taunt"].includes(p.mode))continue;
    // Refresh the observed rival naturally before comparing identical
    // eligible states on a tick with no new four-tick observation.
    step(m,[{},{guard:true}]);
    if((m.tick+1)%4===0)step(m,[{},{guard:true}]);
    const reference=structuredClone(m),trace=observeDecisions(m),other=observeDecisions(reference);
    reference.options.intentPolicy="classic";
    const previous=f.recentStrikes?.at(-1),input={act:"punch",pressId:++presses};
    step(m,[input,{guard:true}]);step(reference,[input,{guard:true}]);
    const actual=trace.find(r=>r.seat===0),expected=other.find(r=>r.seat===0);
    assert.equal(f.action,reference.players[0].action);
    assert.equal(f.strikeKey,"P");assert.notEqual(moveAt(f.action,39).animationKey,"kick");
    if(!actual.options.length)continue;
    assert.deepEqual(actual.options,expected.options,"the same contextual scores must use the existing seeded race");
    assert.ok(actual.options.every(option=>option.bid>=0));
    compared++;
    if(previous && actual.options.some(option=>option.id!==previous)) {
      assert.notEqual(f.action,previous);alternatives++;
    }
  }
  assert.ok(compared>0,"no real neutral input reached the contextual candidate menu");
  assert.ok(alternatives>0,"no repeated press had an eligible alternative");
});

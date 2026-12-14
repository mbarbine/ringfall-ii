// tests/strike-feedback.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,cleanInput} from "../src/simulation.js";
import {interruptedStrike} from "../src/input-feedback.js";

test("a first Kick can score or lose the wind-up without losing the input",()=>{
  for(let seed=1;seed<=128;seed++) {
    const m=createMatch({ids:["chad","dale"],venue:"dome",opening:"rail",closeStart:true,seed,difficulty:"normal"});
    const [f,rival]=m.players;
    let cue="";
    for(let t=0;t<24;t++) {
      step(m,{0:cleanInput(t?{}:{act:"kick",pressId:1},m.version)});
      cue ||= interruptedStrike(m,f);
    }
    const presses=f.inputReceipts.filter(r=>r.act==="kick" && r.status==="started");
    assert.equal(presses.length,1,"seed "+seed);
    if(rival.hp===100)assert.match(cue,/Kick interrupted/,"seed "+seed);
    else assert.equal(cue,"","seed "+seed);
    assert.equal(interruptedStrike({...m,version:38},f),"");
    assert.equal(interruptedStrike({...m,tick:64},f),"");
  }
});

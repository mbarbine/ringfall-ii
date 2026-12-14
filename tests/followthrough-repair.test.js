// tests/followthrough-repair.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMatch,step} from "../src/simulation.js";
import {moves} from "../src/league.js";
import {chaseCost} from "../src/pursuit.js";
import {observeDecisions} from "../src/exchange-read.js";

const terminal=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));
function setup(slot=0) {
  const m=createMatch({rules:39,seed:4004,venue:"yard",ids:["chad","chad"]});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(f,{x:-.54,z:0,angle:Math.PI/2,hype:100});
  Object.assign(p,{x:.54,z:0,angle:-Math.PI/2});
  const play=(command={},reply={})=>step(m,slot?[reply,command]:[command,reply]);
  return {m,f,p,play};
}

test("a pursuit press owns one paid amendment while the original signature keeps its identity and result",()=>{
  const wind=Math.round(moves.signature_chad.anticipationDuration*60);
  for(const slot of [0,1])for(const follow of [1,8,wind-11]) {
    const {m,f,p,play}=setup(slot),trace=observeDecisions(m);
    play({act:"action",pressId:1});
    const first={instance:f.actionInstance,startedAt:f.actionStartedAt,pressId:f.actionPressId};
    assert.equal(f.action,"signature_chad");
    for(let n=1;n<follow;n++)play();
    const stamina=f.stamina;
    play({act:"action",pressId:2});
    const drive=structuredClone(f.stepIn.drive);
    assert.equal(drive.t,m.tick);assert.equal(drive.pressId,2);
    assert.equal(drive.stamina,stamina-chaseCost);assert.equal(f.stamina,drive.stamina);
    assert.deepEqual({instance:f.actionInstance,startedAt:f.actionStartedAt,pressId:f.actionPressId},first);
    const receipt=terminal(f,2);
    assert.equal(receipt.length,1);assert.equal(receipt[0].status,"started");
    assert.equal(receipt[0].reason,"pursuit");assert.equal(receipt[0].move,"pursuit");
    assert.equal(receipt[0].actionInstance,first.instance);
    assert.equal(f.inputFeedback.status,"committed");
    play({act:"action",pressId:2});
    assert.equal(f.stamina,drive.stamina);assert.deepEqual(f.stepIn.drive,drive);
    assert.equal(terminal(f,2).length,1);
    play({act:"action",pressId:3});
    assert.equal(terminal(f,3).length,1);assert.equal(terminal(f,3)[0].status,"rejected");
    assert.equal(f.stamina,drive.stamina);
    for(let n=0;n<180 && f.mode==="attack";n++)play();
    assert.equal(f.mode,"throw");assert.equal(p.mode,"thrown");
    assert.equal(f.stepIn,null);
    const original=f.actionTransitions.find(row=>row.instance===first.instance);
    assert.deepEqual(original.stepIn.drive,drive);
    assert.equal(original.tick,first.startedAt);assert.equal(original.actionPressId,1);
    for(let n=0;n<180 && !m.events.some(e=>e.outcome==="hit");n++)play();
    const contact=m.events.find(e=>e.outcome==="hit");
    assert.equal(contact.pursued,true);assert.equal(f.hits,1);
    assert.equal(trace.find(row=>row.tick===1).outcome,"hit");
    const amendment=trace.find(row=>row.tick===drive.t);
    assert.equal(amendment.status,"committed");assert.equal(amendment.reason,"pursuit");
    assert.equal(amendment.outcome,undefined);
  }
});

test("an unavailable pursuit gives a terminal refusal without charging or restarting the signature",()=>{
  for(const slot of [0,1])for(const reason of ["late","stamina","guard","floor"]) {
    const {f,p,play}=setup(slot);
    play({act:"action",pressId:1});
    const instance=f.actionInstance;
    if(reason==="late")while(f.age<Math.round(moves[f.action].anticipationDuration*60)-11)play();
    if(reason==="stamina")f.stamina=chaseCost-.1;
    if(reason==="floor")p.outside=true;
    const stamina=f.stamina;
    play({act:"action",pressId:2,guard:reason==="guard"});
    assert.equal(terminal(f,2).length,1);assert.equal(terminal(f,2)[0].status,"rejected");
    assert.equal(f.stamina,stamina);assert.equal(f.actionInstance,instance);
    assert.ok(!f.stepIn?.drive);
  }
});

test("simultaneous pursued signatures still break away without an orphaned lift",()=>{
  const {m,f,p}=setup();p.hype=100;
  step(m,[{act:"action",pressId:1},{act:"action",pressId:1}]);
  for(let n=0;n<7;n++)step(m,[{},{}]);
  step(m,[{act:"action",pressId:2},{act:"action",pressId:2}]);
  assert.ok(f.stepIn.drive);assert.ok(p.stepIn.drive);
  const wind=Math.round(moves.signature_chad.anticipationDuration*60);
  while(m.tick<wind+2)step(m,[{},{}]);
  assert.equal(f.mode,"stun");assert.equal(p.mode,"stun");
  assert.equal(f.throws,0);assert.equal(p.throws,0);
  assert.equal(f.hp,100);assert.equal(p.hp,100);
  assert.ok(m.events.some(e=>e.type==="grip-contest"));
  for(const a of m.players) {
    assert.equal(terminal(a,2).length,1);
    assert.equal(terminal(a,2)[0].reason,"pursuit");
  }
});

// Complete state digests recorded from exact Follow Through head3fe21666.
test("historical rules 29 preserve their complete authority state",()=>{
  for(const [seed,expected] of [
    [17,"a5b7bdc8e5e43553bd1bc270585945447725769a2a8b0627c2928f9a2118ed85"],
    [77,"a03510fb3b91ea2dd271c479d548278d44b5384ff42e7b131e8bef9bd137b207"]
  ]) {
    const m=createMatch({rules:29,seed,ids:["chad","dale"],mode:"singles"});
    for(let tick=0;tick<540&&!m.result;tick++) {
      const cycle=tick%90,cmd={x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,
        act:cycle===0?"punch":cycle===6?"kick":cycle===24?"grapple":cycle===40?"action":cycle===78?"jump":null};
      step(m,tick<360?[cmd,{}]:{});
    }
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),expected,"seed "+seed);
  }
});

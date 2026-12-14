// tests/breakfall-receipts.test.js
// Release choices consume their own physical press without erasing the paid cast.
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {releaseHint} from "../src/breakfall.js";

const commands=(seat,input)=>({[seat]:input,[1-seat]:{}});
const closed=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));
const until=(m,tick)=>{while(m.tick<tick)step(m,[{},{}]);};
function pending(seat) {
  const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[seat];
  step(m,commands(seat,{act:"slam",z:-1,pressId:1}));
  until(m,10);
  step(m,commands(seat,{act:"punch",pressId:2}));
  assert.equal(f.mode,"grip");assert.equal(f.commit.branch,"sling");
  assert.deepEqual(releaseHint(m,f),{pick:"sling",fill:1});
  return m;
}

test("a committed Sling choice has one receipt and repeated or changed choices cannot replace it",()=>{
  for(const seat of [0,1]) {
    const m=pending(seat),f=m.players[seat],serial=f.inputReceiptSeq;
    step(m,commands(seat,{act:"punch",pressId:2}));
    assert.equal(f.inputReceiptSeq,serial,"a duplicate edge cannot close another action");
    step(m,commands(seat,{act:"kick",pressId:3}));
    assert.equal(f.commit.branch,"sling");
    assert.deepEqual(closed(f,2).map(r=>[r.act,r.status,r.reason,r.tick]),
      [["punch","started","release-choice",11]]);
    assert.deepEqual(closed(f,3).map(r=>[r.status,r.reason]),[["rejected","choice-locked"]]);
    until(m,24);
    assert.equal(f.mode,"throw");assert.equal(f.action,"eagle_suplex");
    assert.equal(f.releaseMove.lane,"sling");assert.equal(f.releaseMove.pending,undefined);
    assert.deepEqual(closed(f,1).map(r=>[r.act,r.status]),[["slam","started"]]);
    assert.equal(f.actionPressId,1);
  }
});

test("Guard and neutral cancel the reserved Slam and date the removal of its pending release hint",()=>{
  for(const seat of [0,1])for(const stop of [{guard:true},{neutral:true}]) {
    const m=pending(seat),f=m.players[seat],p=m.players[1-seat];
    const instance=f.actionInstance,start=f.actionStartedAt;
    step(m,commands(seat,stop));
    assert.equal(f.commit,undefined);assert.equal(f.releaseMove,undefined);
    assert.equal(releaseHint(m,f),undefined);
    const context=f.actionTransitions.at(-1);
    assert.equal(context.tick,12);assert.equal(context.releaseMove,undefined);
    assert.equal(context.actionInstance,instance);assert.equal(context.actionStartedAt,start);
    assert.deepEqual(closed(f,1).map(r=>[r.status,r.reason]),
      [["canceled",stop.guard?"defense":"ownership"]]);
    assert.equal(closed(f,2).length,1,"a prior choice stays an accounted attempt");
    until(m,110);
    assert.equal(f.throws,0);assert.equal(p.hp,100);assert.equal(p.falls,0);
    assert.equal(m.events.some(e=>e.type==="throw"),false);
    assert.equal(releaseHint(m,f),undefined);
  }
});

test("matching and wrong Breakfall replies each close one press and preserve causal landing outcomes",()=>{
  for(const seat of [0,1])for(const matched of [true,false]) {
    const m=pending(seat),f=m.players[seat],p=m.players[1-seat];
    until(m,30);
    const act=matched?"punch":"kick";
    step(m,commands(1-seat,{act,pressId:1}));
    assert.equal(!!f.releaseMove.escape,matched);
    assert.deepEqual(closed(p,1).map(r=>[r.act,r.status,r.reason,r.tick]),
      [[act,"started","breakfall-choice",31]]);
    const serial=p.inputReceiptSeq;
    step(m,commands(1-seat,{act,pressId:1}));
    assert.equal(p.inputReceiptSeq,serial);
    let beforeLanding;
    while(f.mode==="throw" && m.tick<110) {
      beforeLanding=f.stamina;step(m,[{},{}]);
    }
    assert.notEqual(f.mode,"throw");
    assert.equal(p.falls,matched?0:1);
    assert.equal(m.events.filter(e=>e.type==="throw").length,matched?0:1);
    assert.equal(m.events.some(e=>e.type==="reversal" && e.breakfall),matched);
    assert.equal(p.hp===100,matched);
    if(matched)assert.equal(f.stamina,beforeLanding-6,"the failed release pays its recovery cost without a refund");
    assert.equal(closed(p,1).length,1);
  }
});

test("an answer without a release choice is refused and neutral cannot undo an already committed branch",()=>{
  for(const choice of [false,true]) {
    const m=createMatch({rules:currentRules,closeStart:true,seed:424}),[f,p]=m.players;
    step(m,[{act:"slam",z:-1,pressId:1},{}]);until(m,30);
    if(choice) {
      step(m,[{act:"punch",pressId:2},{}]);
      const branch=structuredClone(f.releaseMove);
      step(m,[{neutral:true},{}]);
      for(const key of ["start","side","lane","at"])assert.equal(f.releaseMove[key],branch[key]);
      assert.equal(f.releaseMove.pending,undefined);assert.equal(f.releaseMove.escape,undefined);
      assert.equal(f.mode,"throw");
    } else {
      step(m,[{},{act:"punch",pressId:1}]);
      assert.deepEqual(closed(p,1).map(r=>[r.status,r.reason]),[["rejected","no-release-choice"]]);
    }
    until(m,100);
    assert.equal(p.falls,1);assert.equal(m.events.filter(e=>e.type==="throw").length,1);
  }
});

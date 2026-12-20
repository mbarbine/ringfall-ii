// tests/lock-timing-receipts.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";

function enterHold(seat) {
  const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],closeStart:true,seed:77});
  const f=m.players[seat],p=m.players[1-seat];
  let serial=0;
  const play=(owner={},defender={})=>{
    const identify=cmd=>cmd.act?{...cmd,pressId:++serial}:cmd;
    const a=identify(owner),d=identify(defender);
    step(m,{[seat]:a,[1-seat]:d});
    return [a.pressId,d.pressId];
  };
  const until=(predicate,limit=90)=>{
    for(let n=0;n<limit&&!predicate();n++)play();
    assert.ok(predicate(),"expected authority transition within "+limit+" ticks");
  };
  play({act:"grapple"});
  assert.equal(f.mode,"grip");
  assert.equal(p.mode,"held");
  until(()=>m.tick>=f.gripReadyAt);
  play({act:"dodge"});
  assert.ok(f.rear&&p.rear);
  until(()=>f.age>=19&&m.tick>=(f.gripReadyAt??0));
  play({act:"action",guard:true});
  until(()=>m.lock?.owner===seat,30);
  assert.equal(m.lock.defender,p.slot);
  assert.equal(f.mode,"lock");
  assert.equal(p.mode,"trapped");
  assert.equal(f.target,p.slot);
  assert.equal(p.target,f.slot);
  return {m,f,p,play,until};
}
const terminal=(f,id)=>f.inputReceipts?.filter(r=>r.pressId===id&&
  ["started","rejected","canceled","expired"].includes(r.status))??[];

for(const seat of [0,1]) {
  test("seat "+seat+" submission pressure accepts one deliberate edge per legal beat",()=>{
    const {m,f,p,play,until}=enterHold(seat);
    const score=m.lock.score,hp=p.hp;
    const [early]=play({act:"action"});
    assert.equal(terminal(f,early).length,1);
    assert.equal(terminal(f,early)[0].reason,"timing");
    assert.equal(terminal(f,early)[0].status,"rejected");
    until(()=>m.lock.age===19);
    const [onTime]=play({act:"action"});
    assert.equal(terminal(f,onTime).length,1);
    assert.equal(terminal(f,onTime)[0].status,"started");
    assert.equal(terminal(f,onTime)[0].reason,"hold-pressure");
    assert.equal(m.lock.attack,0);
    const [again]=play({act:"action"});
    assert.equal(terminal(f,again).length,1);
    assert.equal(terminal(f,again)[0].status,"rejected");
    assert.equal(terminal(f,again)[0].reason,"beat-taken");
    assert.equal(p.hp,hp,"no pressure damage before the scoring boundary");
    until(()=>m.lock.age===36);
    assert.equal(m.lock.score,Math.min(100,score+17));
    assert.equal(p.hp,Math.max(1,hp-2.6),"one scored beat, not one hit per press");
  });

  test("seat "+seat+" paced defender escape clears the paired lock",()=>{
    const {m,f,p,play}=enterHold(seat);
    let last;
    for(let n=0;n<60&&m.lock;n++){
      const [,id]=play({},n%3===0?{act:"grapple"}:{});
      if(id!=null)last=id;
    }
    assert.equal(m.lock,null);
    assert.notEqual(f.mode,"lock");
    assert.notEqual(p.mode,"trapped");
    assert.equal(terminal(p,last).length,1);
    assert.equal(terminal(p,last)[0].reason,"escaped");
    assert.ok(m.events.some(e=>e.type==="escape"&&e.slot===p.slot));
  });
}

for(const seat of [0,1])test("seat "+seat+" idle submission terminates within six beats and clears both paired states",()=>{
  const {m,f,p,play}=enterHold(seat);
  for(let n=0;n<253&&m.lock;n++)play();
  assert.equal(m.lock,null);assert.notEqual(f.mode,"lock");assert.notEqual(p.mode,"trapped");
  assert.ok(m.events.some(e=>e.type==="escape"||e.type==="release"));
});
for(const seat of [0,1])test("seat "+seat+" orphaned submission is recovered before pressure advances",()=>{
  const {m,f,p,play}=enterHold(seat);
  p.mode="ready";
  const hp=p.hp;
  play();
  assert.equal(m.lock,null);assert.notEqual(f.mode,"lock");assert.notEqual(p.mode,"trapped");
  assert.equal(p.hp,hp);assert.ok(m.events.some(e=>e.type==="release"&&e.pairRecovery));
});

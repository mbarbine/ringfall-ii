// tests/lock-timing-receipts.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";

import {floorLayout} from "../src/prone-controls.js";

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

for(const seat of [0,1])test("clutch controls follow the accepted inputs on seat "+seat,()=>{
  const {m,f,p,play,until}=enterHold(seat);
  const pressure=()=>floorLayout(m,f,p),escape=()=>floorLayout(m,p,f);
  assert.deepEqual(pressure().buttons,{action:"Tighten hold"});
  assert.deepEqual(escape().buttons,{grapple:"Break hold"});
  assert.equal(pressure().clutch.ready,false);
  until(()=>m.lock.age===19);
  assert.ok(pressure().clutch.ready && escape().clutch.ready);
  play({act:"action"},{act:"grapple"});
  assert.equal(m.lock.attack,0);
  assert.equal(p.breakout.points,2);
  assert.equal(pressure().clutch.spent,true);
  assert.equal(escape().clutch.ready,false);
  play();play();
  assert.equal(escape().clutch.ready,true);
  assert.equal(pressure().clutch.ready,false);
  p.breakout.out=true;
  assert.deepEqual(escape().buttons,{});
  m.lock.move="clutch";m.lock.age=78;
  assert.deepEqual(pressure().buttons,{});
  p.breakout.out=false;
  assert.equal(escape().clutch.ready,true);
  m.result={winner:seat};
  assert.deepEqual(escape().buttons,{});
});
test("timed training shows one accepted escape per green window",()=>{
  const m=createMatch({mode:"training",drill:"iron",ids:["chad","dale"]});
  const layout=()=>floorLayout(m,...m.players);
  assert.equal(layout().clutch.ready,false);
  for(let i=0;i<19;i++)step(m,{});
  assert.equal(layout().clutch.ready,true);
  step(m,{0:{act:"grapple"}});
  assert.equal(m.lock.escape,0);
  assert.equal(layout().clutch.spent,true);
  assert.equal(layout().clutch.ready,false);
});


// Stage the release tail after establishing real reciprocal hold ownership.
for(const seat of [0,1])for(const act of ["punch","kick"])
test("seat "+seat+" "+act+" during claw release retains its terminal receipt",()=>{
  const {m,f,p,play}=enterHold(seat);
  m.lock.move="clutch";
  f.duration=p.duration=118;
  for(const age of [78,117]){
    m.lock.age=f.age=p.age=age;
    const hp=p.hp,stamina=f.stamina;
    const [id]=play({act});
    const receipts=terminal(f,id);
    assert.equal(receipts.length,1);
    assert.equal(receipts[0].status,"rejected");
    assert.equal(receipts[0].reason,"busy");
    assert.equal(p.hp,hp);
    assert.equal(f.stamina,stamina);
    assert.equal(m.lock===null,age===117);
  }
});

test("timed training escape accounts for early, accepted, repeated and unrelated physical presses",()=>{
  const m=createMatch({rules:39,mode:"training",drill:"iron",ids:["chad","dale"]});
  const p=m.players[m.lock.defender];
  const play=(act,pressId)=>step(m,{0:{},1:{},[p.slot]:{act,pressId}});
  const check=(id,status,reason)=>{
    const receipts=terminal(p,id);
    assert.equal(receipts.length,1);
    assert.equal(receipts[0].status,status);
    assert.equal(receipts[0].reason,reason);
  };
  play("grapple",1);
  check(1,"rejected","timing");
  while(m.lock.age<19)step(m,{0:{},1:{}});
  play("punch",2);
  check(2,"rejected","unavailable");
  play("kick",3);
  check(3,"rejected","unavailable");
  assert.equal(m.lock.escape,-1);
  play("grapple",4);
  check(4,"started","hold-escape");
  assert.equal(m.lock.escape,0);
  play("grapple",5);
  check(5,"rejected","beat-taken");
  assert.equal(m.lock.escape,0);
});

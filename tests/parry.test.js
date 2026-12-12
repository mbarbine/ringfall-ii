// tests/parry.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { returnOpen } from "../src/parry.js";
import { parryAdvice } from "../src/controls.js";
import { packFrame, readFrame } from "../src/broadcast.js";
import { TurningPoints, resumeAt } from "../src/turning-point.js";
import { measureBout } from "../src/card-lab.js";
import { exchangeLabel } from "../src/exchange.js";

const ids=["chad","dale"];
const lesson={ids,mode:"training",drill:"parry"};
function matchAtCatch(slot=0,guardAt=73,rules=14,hold=false,shot={act:"punch",z:-1},until=78) {
  const m=createMatch({ids,rules});
  m.players[0].x=-.52;
  m.players[1].x=.52;
  for(let t=1;t<=until;t++)step(m,{
    [slot]:{guard:t===guardAt || (hold && t>=guardAt)},
    [1-slot]:t===60?shot:{}
  });
  return m;
}

test("both seats can catch on any of eight ticks, but an early hold, a whiff and rules 13 cannot",()=>{
  for(const slot of [0,1]){
    for(let t=71;t<=78;t++){
      const m=matchAtCatch(slot,t);
      const e=m.events.at(-1);
      assert.equal(e.type,"parry");
      assert.equal(e.loss,0);
      assert.equal(e.defender,slot);
      assert.equal(e.attacker,1-slot);
      assert.equal(m.players[slot].hp,100);
      assert.match(exchangeLabel(e,slot),/^Parry/);
      const wire=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
      assert.ok(returnOpen(wire,wire.players[slot],wire.players[1-slot]));
      assert.equal(parryAdvice(wire,wire.players[slot],{},true).stage,"reply");
    }
    for(const [start,rules] of [[70,14],[73,13]]){
      const early=matchAtCatch(slot,start,rules,true);
      assert.equal(early.events.at(-1).type,"block");
      assert.ok(early.players[slot].hp<100);
    }
    const late=matchAtCatch(slot,79);
    assert.equal(late.events.at(-1).outcome,"hit");
  }
  const m=createMatch({ids});
  m.players[0].x=-2;m.players[1].x=2;
  for(let i=0;i<55;i++)step(m,[{guard:i===13},i===0?{act:"punch",z:-1}:{}]);
  assert.equal(m.events.at(-1).type,"miss");
  assert.equal(m.players[0].blocks,0);
});

test("the lesson waits for a real reply, including the full arm drag landing",()=>{
  for(const [act,move,zone] of [["punch","return_high_cross","head"],
    ["kick","return_sweep_kick","leg"],["grapple","arm_drag",undefined]]) {
    const m=createMatch(lesson);
    for(let i=1;i<160 && !m.result;i++) {
      step(m,{0:i===73?{guard:true}:i===88?{act,guard:true}:{}});
      if(i===78)assert.equal(m.events.at(-1).type,"parry");
      if(i===88) {
        assert.equal(m.players[0].action,move);
        assert.equal(m.players[1].hp,100);
        assert.equal(m.progress,0);
      }
    }
    const e=m.events.find(e=>e.counter);
    assert.ok(e?.loss>0);
    assert.equal(e.zone,zone);
    assert.equal(e.move,move);
    assert.equal(e.t,m.result.tick);
    assert.equal(m.result.method,"Drill complete");
    assert.equal(m.result.winner,0);
  }
});

test("Guard cannot be pumped, low kicks only block, and the arm drag can be reversed",()=>{
  const spam=matchAtCatch(0,58,14,false,undefined,71);
  while(spam.tick<78)step(spam,[{guard:true},{}]);
  assert.equal(spam.events.at(-1).type,"block");
  const low=matchAtCatch(0,68,14,true,{act:"kick",x:-1,z:1},88);
  assert.equal(low.events.at(-1).type,"block");
  const m=matchAtCatch();
  step(m,[{act:"grapple"},{}]);
  while(m.players[1].age<6)step(m,[{},{}]);
  step(m,[{},{act:"grapple"}]);
  assert.equal(m.events.at(-1).type,"reversal");
  assert.equal(m.players[1].hp,100);
  assert.ok(!m.players[0].returning);
  const late=matchAtCatch();
  while(late.tick<105)step(late,[{},{}]);
  step(late,[{act:"punch"},{}]);
  assert.notEqual(late.players[0].action,"return_high_cross");
  assert.ok(!late.players[0].returning);
});

test("both CPU film and player inputs restore exact live state and accept a different next action",()=>{
  const opts={ids,seed:883,difficulty:"hard"};
  for(const changes of [undefined,[[0,{x:1}],[25,{act:"punch"}],[26,{}],[603,{guard:true}],[634,{}]]]){
    const m=createMatch(opts), points=new TurningPoints();
    let cmd={},i=0;
    while(!m.result && m.tick<m.limit) {
      if(changes && changes[i]?.[0]===m.tick)cmd=changes[i++][1];
      step(m,changes?{0:cmd}:{});
      points.observe(m);
    }
    const point=points.select(m);
    assert.ok(point && point.at<m.tick-300);
    if(!changes)assert.deepEqual(measureBout(opts).point,point);
    const original=createMatch(m.options);
    const branch=createMatch(m.options);
    resumeAt(branch,point,changes);
    i=0;cmd={};
    while(original.tick<point.at){
      if(changes && changes[i]?.[0]===original.tick)cmd=changes[i++][1];
      step(original,changes?{0:cmd}:{});
    }
    assert.deepEqual(branch,original);
    assert.ok(branch.players[0].stamina>=18);
    step(branch,[{act:"punch"},{}]);
    step(original,[{act:"kick"},{}]);
    assert.notEqual(branch.players[0].action,original.players[0].action);
    assert.throws(()=>resumeAt(createMatch(opts),{at:1e12}));
    assert.throws(()=>resumeAt(createMatch(opts),{...point,hp:[-1,-1]},changes));
  }
});

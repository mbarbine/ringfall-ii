// tests/crossfire-repair.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMatch,step,bot} from "../src/simulation.js";
import {moves} from "../src/league.js";
import {leadStep} from "../src/fight-sense.js";
import {gripThrow} from "../src/grip-intent.js";

const inputs=(slot,command={},reply={})=>slot?[reply,command]:[command,reply];
const terminal=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));
function pair(slot=0,options={}) {
  const m=createMatch({rules:39,mode:"online",ids:["chad","chad"],seed:77,...options});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  const play=(command={},reply={})=>step(m,inputs(slot,command,reply));
  return {m,f,p,play};
}
function mount(slot) {
  const setup=pair(slot),{f,p,play}=setup;
  Object.assign(f,{x:.28,z:-1.25,angle:0});
  Object.assign(p,{x:-.9,z:0,angle:-Math.PI/2,mode:"down",duration:300,age:26,
    landed:true,matSafeUntil:0});
  play({act:"punch",guard:true,pressId:1});
  assert.equal(f.mode,"mat");assert.equal(p.mode,"grounded");
  return setup;
}

test("a clean interruption closes every accepted continuation receipt in either seat",()=>{
  for(const slot of [0,1]) {
    const {f,p,play}=pair(slot);
    for(let i=1;i<=5;i++)play({act:"kick",z:-1,pressId:i},i===1?{act:"punch",pressId:1}:{});
    assert.equal(f.pendingPresses.length,4);
    for(let i=0;i<90;i++)play();
    assert.equal(p.hits,1);assert.equal(f.kicks,1);
    assert.equal(terminal(f,1)[0].status,"started");
    for(let id=2;id<=5;id++) {
      assert.equal(terminal(f,id).length,1);
      assert.equal(terminal(f,id)[0].status,"canceled");
      assert.equal(terminal(f,id)[0].reason,"interrupted");
    }
    assert.equal(f.pendingPresses.length,0);
  }
});

test("simultaneous contacts preserve the earned Crossfire riposte regardless of seat order",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play}=pair(slot),move=moves.jab;
    m.tick=100;m.serial=1;
    m.events=[{n:1,t:90,slot:p.slot,target:f.slot,attacker:p.slot,defender:f.slot,
      type:"miss",outcome:"short",move:"jab"}];
    for(const a of m.players)Object.assign(a,{mode:"attack",action:"jab",target:1-a.slot,
      strikeKey:"P",chain:1,age:Math.ceil(move.anticipationDuration*60)-1,
      duration:Math.ceil((move.anticipationDuration+move.activeDuration+move.recoveryDuration)*60)});
    play();
    const hits=m.events.filter(e=>e.outcome==="hit");
    assert.equal(hits.length,2);assert.equal(f.hits,1);assert.equal(p.hits,1);
    assert.equal(hits.find(e=>e.attacker===slot).riposte,true);
    assert.equal(hits.find(e=>e.attacker===1-slot).riposte,undefined);
  }
});

test("neutral footwork commits from the same observed frame as the move and stays fixed",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play}=pair(slot);
    Object.assign(f,{x:-.59});Object.assign(p,{x:.59,vz:4});
    const source=structuredClone(f),target=structuredClone(p);
    play({act:"punch",pressId:1},{z:-1});
    const expected=leadStep(m,source,target,moves[f.action]),plan=structuredClone(f.stepIn);
    assert.ok(plan);assert.equal(plan.angle,expected.angle);assert.equal(plan.travel,expected.travel);
    assert.deepEqual(f.actionTransitions.at(-1).stepIn,plan);
    assert.equal(f.actionPressId,1);
    for(let n=0;n<5;n++) {
      play({},{z:1});
      assert.deepEqual(f.stepIn,plan);
    }
  }
});

test("Crossfire CPU grip releases use Throw under the explicit grammar",()=>{
  for(const [slot,seed] of [[0,6],[1,1]]) {
    const {m,f,p,play}=pair(slot,{seed,difficulty:"rookie"});
    play({act:"grapple",pressId:1});
    while(m.tick<f.gripReadyAt)play();
    const choice=bot(m,f);
    assert.equal(choice.act,"throw");
    assert.equal(choice.cpu,true);
    assert.ok([choice.x,choice.z].every(Number.isFinite));
    const selected=gripThrow(m,f,p,choice);
    const stamina=f.stamina;
    play({...choice,pressId:2});
    assert.equal(f.mode,"throw");assert.equal(p.mode,"thrown");
    assert.equal(f.action,selected);
    assert.equal(f.throws,1);assert.equal(f.inside,undefined);
    assert.equal(f.stamina,stamina-moves[f.action].staminaCost);
    assert.equal(terminal(f,2)[0].status,"started");
  }
});

test("mounted Kick owns one queued body-hook receipt and one real impact in either seat",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play}=mount(slot);
    while(f.age<30)play();
    play({act:"kick",pressId:2});
    assert.equal(f.inputFeedback.status,"queued");
    assert.equal(f.matPlay.press.pressId,2);
    while(f.age<45)play();
    const receipt=terminal(f,2);
    assert.equal(receipt.length,1);assert.equal(receipt[0].status,"started");
    assert.equal(receipt[0].act,"kick");assert.equal(receipt[0].move,"mat_body_hook");
    assert.equal(m.events.filter(e=>e.move==="mat_body_hook" && e.outcome==="hit").length,1);
    assert.equal(p.inputReceipts.length,0,"the attacker's press never becomes the defender's receipt");
    while(f.mode==="mat")play();
    assert.equal(f.hits,2);
    assert.equal(terminal(f,2).length,1);
  }
});

test("a bridge credits its own press and cancels the rider's queued beat exactly once",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play}=mount(slot);
    while(f.age<30)play();
    play({act:"kick",pressId:2});
    while(f.age<44)play();
    play({},{guard:true});
    assert.equal(p.blocks,1);assert.equal(terminal(f,2)[0].status,"started");
    const hp=p.hp;
    play({act:"punch",pressId:3});
    assert.equal(f.inputFeedback.status,"queued");
    play({},{act:"grapple",guard:true,pressId:1});
    assert.ok(f.matPlay.bridge);assert.equal(f.matPlay.queued,null);
    assert.equal(terminal(f,3).length,1);assert.equal(terminal(f,3)[0].status,"canceled");
    assert.equal(terminal(f,3)[0].reason,"escaped");
    assert.equal(terminal(p,1).length,1);assert.equal(terminal(p,1)[0].status,"started");
    assert.equal(terminal(p,1)[0].move,"bridge_escape");
    for(let n=0;n<60;n++)play();
    assert.equal(m.events.filter(e=>e.move==="bridge_escape").length,1);
    assert.equal(f.hits,1);assert.equal(p.hp,hp);assert.equal(p.mode,"ready");
    assert.equal(terminal(f,3).length,1);
    assert.equal(p.inputReceipts.some(r=>r.pressId===2 || r.pressId===3),false);
  }
});

// Complete state digests recorded from exact Crossfire main163d40fd.
test("historical rules 28 preserve their complete authority state",()=>{
  for(const [seed,expected] of [
    [17,"863b9acc1d10365ebccf170928b8b88d2a08ab45fb604a437aca030672c4e71b"],
    [77,"7fde6bcf92a8136d971f0ef3b06e9b07e170e073bd90e4bf81ac56d0453e63ec"]
  ]) {
    const m=createMatch({rules:28,seed,ids:["chad","dale"],mode:"singles"});
    for(let tick=0;tick<540&&!m.result;tick++) {
      const cycle=tick%90,cmd={x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,
        act:cycle===0?"punch":cycle===6?"kick":cycle===24?"grapple":cycle===40?"action":cycle===78?"jump":null};
      step(m,tick<360?[cmd,{}]:{});
    }
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),expected,"seed "+seed);
  }
});

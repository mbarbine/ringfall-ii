// tests/weave.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {parryAdvice} from "../src/controls.js";
import {returnOpen} from "../src/parry.js";

const ids=["chad","dale"];
function exchange({slot=0,at=75,z=-1,rules=19,reply,range=1.04,end=87,attack={act:"punch",z:-1}}={}) {
  const m=createMatch({ids,rules});
  m.players[0].x=-range/2;
  m.players[1].x=range/2;
  for(let t=1;t<=end;t++)step(m,{
    [slot]:t===at?{act:"dodge",z}:t===82?{act:reply}:{},
    [1-slot]:t===60?attack:{}
  });
  return m;
}

test("either seat can step to either side on all six ticks and see the reply in a room",()=>{
  for(const slot of [0,1])for(const z of [-1,1])for(let at=73;at<=78;at++){
    const m=exchange({slot,z,at});
    const f=m.players[slot];
    assert.equal(f.hp,100);
    assert.equal(f.blocks,0);
    assert.ok(f.z*z>.38);
    assert.equal(m.events.filter(e=>e.weave && e.outcome==="evade").length,1);
    const room=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
    assert.ok(returnOpen(room,room.players[slot],room.players[1-slot]));
    assert.equal(parryAdvice(room,room.players[slot],{},true).stage,"reply");
  }
});

test("neutral, early, late, short, low and archived dodges never earn a free return",()=>{
  for(const options of [{z:0},{at:72},{at:79},{range:3},{attack:{act:"kick",z:1}},{rules:18}]){
    const m=exchange({...options,end:110});
    assert.equal(m.version,options.rules??19);
    assert.ok(!m.events.some(e=>e.weave));
  }
});

test("queued answers consume one opening and play out through real contact",()=>{
  for(const slot of [0,1])for(const [reply,move] of [["punch","return_high_cross"],["kick","return_sweep_kick"],["grapple","arm_drag"]]){
    const options={slot,reply,end:150};
    const m=exchange(options);
    assert.deepEqual(m,exchange(options));
    const hits=m.events.filter(e=>e.counter);
    assert.equal(hits.length,1);
    assert.equal(hits[0].move,move);
    assert.ok(hits[0].loss>0);
  }
});

test("Step outside counts landed counters and never credits the dodge alone",()=>{
  const m=createMatch({ids,mode:"training",drill:"weave"});
  for(let i=0;i<450 && m.phase==="live";i++){
    const f=m.players[0], p=m.players[1];
    const cue=parryAdvice(m,f,{},true);
    step(m,{0:cue.stage==="catch"?{act:"dodge",z:-1}:
      cue.stage==="reply" && i>120?{act:"punch"}:{}});
    if(i<120)assert.equal(m.progress,0);
  }
  assert.equal(m.result?.method,"Drill complete");
  assert.equal(m.progress,2);
});

test("current weave and reserved counter have separate physical receipts",()=>{
 const m=createMatch({ids,rules:39,mode:"training",drill:"weave"}),f=m.players[0];
 let dodge=false,reply=false,duplicate=false,extra=false;
 for(let i=0;i<300&&m.phase==="live";i++){
  const cue=parryAdvice(m,f,{},true);
  let cmd={};
  if(!dodge&&cue.stage==="catch"){cmd={act:"dodge",z:-1,pressId:1};dodge=true;}
  else if(f.mode==="dodge"&&f.guardContact?.evaded&&m.tick>=f.guardContact.impact&&f.age+2<f.duration){
   if(!reply){cmd={act:"punch",pressId:2};reply=true;}
   else if(!duplicate){cmd={act:"punch",pressId:2};duplicate=true;}
   else if(!extra){cmd={act:"kick",pressId:3};extra=true;}
  }
  step(m,{0:cmd});
  if(f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"))break;
 }
 assert.ok(dodge&&reply&&duplicate&&extra,"fixture must exercise the retransmission and all three physical inputs");
 const terminal=f.inputReceipts.filter(r=>["started","rejected","canceled","expired"].includes(r.status)&&r.pressId!=null);
 assert.deepEqual(terminal.map(r=>[r.pressId,r.status]),[[1,"started"],[3,"rejected"],[2,"started"]]);
 assert.equal(terminal[1].reason,"weave-return-occupied");
 assert.equal(terminal[2].actionInstance,f.actionInstance);
 assert.equal(f.actionPressId,2);assert.equal(f.attackEntry?.kind,"weave");
});

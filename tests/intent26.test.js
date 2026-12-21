// tests/intent26.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {historicalSnapshotExpected} from "./helpers/historical-snapshot-expectation.js";
import fixtures from "./fixtures/rules24-authority-baseline.json" with {type:"json"};
import {createMatch,step} from "../src/simulation.js";
import {Input} from "../src/input.js";
import {inputReceipt} from "../src/command-queue.js";

function pair(seat=0,kind="ready",rules=39) {
  const m=createMatch({rules,mode:"online",ids:["chad","chad"],seed:77});
  const f=m.players[seat],p=m.players[1-seat],gap=kind==="whiff"?4:1.1;
  Object.assign(f,{x:-gap/2,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:gap/2,z:0,angle:-Math.PI/2,stamina:100});
  if(kind==="recovery")Object.assign(f,{mode:"stun",duration:6,age:0});
  return m;
}
const seats=(i,input,other={})=>i?[other,input]:[input,other];

test("five physical presses retain five distinct attempts through normal and short recovery",()=>{
  for(const seat of [0,1])for(const kind of ["ready","guard","whiff","recovery"])
    for(const spacing of [3,6,9,15]) {
      const m=pair(seat,kind),f=m.players[seat],starts=[];
      for(let tick=0;tick<240;tick++) {
        const press=tick<=4*spacing && tick%spacing===0;
        const cmd=press?{act:"punch",pressId:tick/spacing+1}:{};
        step(m,seats(seat,cmd,kind==="guard"?{guard:true}:{}));
        if(f.mode==="attack" && f.age===0)starts.push({id:f.actionPressId,instance:f.actionInstance,t:m.tick});
        assert.ok((f.pendingPresses?.length??0)<=(f.mode==="attack"?4:5));
      }
      assert.deepEqual(starts.map(x=>x.id),[1,2,3,4,5],JSON.stringify({seat,kind,spacing,starts,receipts:f.inputReceipts}));
      assert.equal(new Set(starts.map(x=>x.instance)).size,5);
      assert.equal(f.hits,kind==="guard" || kind==="whiff"?0:5);
      for(let id=1;id<=5;id++)assert.equal(f.inputReceipts.filter(r=>r.pressId===id && r.status==="started").length,1);
      assert.equal(f.pendingPresses.length,0);
    }
});

test("defense and explicit ownership release cancel each queued press once without a ghost attack",()=>{
  for(const release of [{guard:true},{act:"dodge",pressId:6},{neutral:true}]) {
    const m=pair(),f=m.players[0];
    for(let i=0;i<5;i++)step(m,[{act:"punch",pressId:i+1},{}]);
    assert.equal(f.pendingPresses.length,4);
    step(m,[release,{}]);
    const starts=f.chain;
    for(let i=0;i<150;i++)step(m,[{},{}]);
    assert.equal(f.chain,starts);
    for(let id=2;id<=5;id++)assert.equal(f.inputReceipts.filter(r=>r.pressId===id && r.status==="canceled").length,1);
  }
});

test("a long stun refuses attack taps and never releases stored offense later",()=>{
  const m=pair(),f=m.players[0];Object.assign(f,{mode:"stun",age:0,duration:40});
  for(let i=0;i<180;i++)step(m,[i<15&&i%3===0?{act:"punch",pressId:i/3+1}:{},{}]);
  assert.equal(f.chain,0);assert.equal(f.pendingPresses.length,0);
  assert.equal(f.inputReceipts.filter(r=>r.status==="rejected" && r.reason==="busy").length,5);
});

test("inactive controller edges remain suppressed until a new physical press",()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const pad={axes:[0,0],buttons:Array.from({length:12},()=>({pressed:false}))};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{getGamepads:()=>[pad]}});
  let active=false;
  const input=Object.create(Input.prototype);
  Object.assign(input,{active:()=>active,held:new Set(),touches:new Map(),edges:[],padButtons:[],guardTap:0});
  try {
    pad.buttons[0].pressed=true;input.pollGamepad();assert.equal(input.edges.length,0);
    active=true;assert.equal(input.sample(null,39).act,null);
    pad.buttons[0].pressed=false;input.pollGamepad();
    pad.buttons[0].pressed=true;input.pollGamepad();
    const cmd=input.sample(null,39);assert.equal(cmd.act,"punch");assert.equal(cmd.pressId,1);
    assert.equal(input.sample(null,39).act,null);
  }finally{if(old)Object.defineProperty(globalThis,"navigator",old);else delete globalThis.navigator;}
});

test("transport cancellation does not invalidate earlier ingress IDs or duplicate terminal receipts",()=>{
  const m=pair(),f=m.players[0];
  inputReceipt(f,0,{act:"punch",pressId:5},"canceled","ownership");
  step(m,[{act:"punch",pressId:1},{}]);assert.equal(f.actionPressId,1);
  step(m,[{act:"punch",pressId:5},{}]);
  assert.equal(f.inputReceipts.filter(r=>r.pressId===5 && ["started","canceled","rejected"].includes(r.status)).length,1);
  assert.equal(f.pendingPresses.length,0);
});

test("rules one through twenty-seven retain their complete authority snapshots",()=>{
  for(const row of fixtures) {
    const {rules,seed}=row,m=createMatch({rules,seed,ids:["chad","dale"],mode:"singles"});
    for(let tick=0;tick<540&&!m.result;tick++) {
      const cycle=tick%90,cmd={x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,
        act:cycle===0?"punch":cycle===6?"kick":cycle===24?"grapple":cycle===40?"action":cycle===78?"jump":null};
      step(m,tick<360?[cmd,{}]:{});
    }
    const expected=historicalSnapshotExpected(`authority-${rules}-${seed}`,row.sha256);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),expected,`rules ${rules}, seed ${seed} (${process.platform}/${process.arch})`);
  }
});

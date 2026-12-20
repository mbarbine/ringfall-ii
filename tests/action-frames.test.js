// tests/action-frames.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {sampleAction, packFrame, readFrame, sampleFrame} from "../src/broadcast.js";
import {createMatch,step} from "../src/simulation.js";

test("mounted beat receipts are public while their queued original commands stay private",()=>{
  const m=createMatch({rules:39,mode:"training",drill:"thunder"});
  let inspected=false;
  for(let t=0;t<150 && !m.result;t++) {
    step(m,{0:t===0?{act:"punch",guard:true,pressId:1}:
      t<4?{act:t===2?"kick":"punch",pressId:t+1,x:.27,z:-.19}:{}});
    const f=m.players[0];
    if(!f.matPlay?.press)continue;
    inspected=true;
    const raw=structuredClone(m),packet=packFrame(m),wire=JSON.stringify(packet);
    const view=readFrame(createMatch(m.options),JSON.parse(wire));
    assert.equal(Object.hasOwn(view.players[0].matPlay,"press"),false);
    for(const row of view.players[0].actionTransitions??[])
      assert.equal(Object.hasOwn((row.pose??row).matPlay??{},"press"),false);
    assert.equal(wire.includes('"press":'),false);
    assert.deepEqual(m,raw,"serialization cannot remove authority ownership");
    assert.ok(view.players[0].inputReceipts.some(r=>r.pressId===1));
  }
  assert.ok(inspected,"the real mounted path owns an original input to redact");
});

const pose = (instance, started, action="jab", mode="attack") => ({
  actionInstance:instance, actionStartedAt:started, actionPressId:instance,
  mode, action, target:1, duration:32, guard:false, strikeKey:"P", chain:instance,
});

test("an attack-to-attack transition changes on its tick inside a packet", () => {
  const a={...pose(1,1),age:19}, b={...pose(2,23,"rail_cross"),age:1};
  assert.ok(Math.abs(sampleAction(a,b,20,22.99,24).age-21.99)<1e-9);
  const at=sampleAction(a,b,20,23,24);
  assert.equal(at.action,"rail_cross");
  assert.equal(at.age,0);
  assert.equal(at.actionPressId,2);
});

test("repeating the same move cannot blend backward into the prior attempt", () => {
  const a={...pose(7,4),age:32}, b={...pose(8,39),age:1};
  assert.equal(sampleAction(a,b,36,38,40).age,32);
  assert.equal(sampleAction(a,b,36,39,40).age,0);
  assert.equal(sampleAction(a,b,36,39.5,40).age,.5);
});

test("the previous jab's contact cannot mark the next jab as already hit",()=>{
  const m=createMatch({rules:39,mode:"online"});
  m.tick=20;
  Object.assign(m.players[0],pose(1,1),{age:19,hit:false});
  const before=structuredClone(m);
  m.tick=24;
  Object.assign(m.players[0],pose(2,23),{age:1,hit:false,
    actionTransitions:[{tick:23,...pose(2,23),hit:false}]});
  m.events=[{n:1,t:21,attacker:0,defender:1,move:"jab",outcome:"hit"}];
  const after=readFrame(before,JSON.parse(JSON.stringify(packFrame(m))));
  assert.equal(sampleFrame(before,after,22).players[0].hit,true);
  const restarted=sampleFrame(before,after,23.5).players[0];
  assert.equal(restarted.actionInstance,2);
  assert.equal(restarted.hit,false);
});

test("two state transitions between packets retain the intervening motion", () => {
  const a={...pose(2,20),age:16};
  const b={...pose(4,40,"rail_cross"),age:2,actionTransitions:[
    {tick:37,...pose(3,37,null,"ready")},
    {tick:40,...pose(4,40,"rail_cross")},
  ]};
  assert.equal(sampleAction(a,b,36,38,42).mode,"ready");
  assert.equal(sampleAction(a,b,36,40,42).action,"rail_cross");
});

test("wire sampling and replay seeking preserve action identity and visible start", () => {
  const match=createMatch({mode:"training"});
  match.version=39;match.tick=20;
  Object.assign(match.players[0],pose(1,1),{age:19});
  const before=readFrame(match,JSON.parse(JSON.stringify(packFrame(match))));
  match.tick=24;
  Object.assign(match.players[0],pose(2,23,"rail_cross"),{age:1,
    actionTransitions:[{tick:23,...pose(2,23,"rail_cross")}],
    inputReceipts:[{pressId:2,status:"started",tick:23}],inputReceiptSeq:2});
  const after=readFrame(before,JSON.parse(JSON.stringify(packFrame(match))));
  assert.equal(after.players[0].actionInstance,2);
  assert.deepEqual(after.players[0].inputReceipts,match.players[0].inputReceipts);
  for(const t of [23,21,23.5,22,23]) {
    const f=sampleFrame(before,after,t).players[0];
    assert.equal(f.action,t>=23?"rail_cross":"jab");
    assert.equal(f.actionInstance,t>=23?2:1);
    if(t>=23)assert.equal(f.age,t-23);
  }
});

test("compact packets transmit only new history and the reader keeps a bounded ledger",()=>{
  const m=createMatch({mode:"training"});m.version=39;m.tick=24;
  const p=m.players[0];
  p.actionTransitions=Array.from({length:8},(_,i)=>({tick:i*3,...pose(i+1,i*3)}));
  p.inputReceipts=Array.from({length:16},(_,i)=>({seq:i+1,tick:i+7,pressId:i,status:"started"}));
  p.inputReceiptSeq=16;
  const old=readFrame(m,JSON.parse(JSON.stringify(packFrame(m))));
  m.tick=28;
  p.actionTransitions=[...p.actionTransitions.slice(1),{tick:27,...pose(9,27)}];
  p.inputReceipts=[...p.inputReceipts.slice(1),{seq:17,tick:27,pressId:17,status:"started"}];
  p.inputReceiptSeq=17;
  const full=packFrame(m),delta=packFrame(m,0,undefined,undefined,24);
  assert.ok(JSON.stringify(delta).length<JSON.stringify(full).length);
  const read=readFrame(old,JSON.parse(JSON.stringify(delta)));
  assert.deepEqual(read.players[0].actionTransitions,p.actionTransitions);
  assert.deepEqual(read.players[0].inputReceipts,p.inputReceipts);
  assert.equal(read.players[0].inputReceiptSeq,17);
});

test("one sparse packet preserves a real acquisition and later Drag in the same action instance",()=>{
  for(const seat of [0,1]) {
    const m=createMatch({rules:39,closeStart:true,seed:424});
    const before=structuredClone(m);
    step(m,{[seat]:{act:"grapple",pressId:1},[1-seat]:{}});
    const instance=m.players[seat].actionInstance;
    for(let n=0;n<12;n++)step(m,[{},{}]);
    step(m,{[seat]:{act:"drag",x:1,z:1,pressId:2},[1-seat]:{}});
    const dragTick=m.tick;
    const packet=JSON.parse(JSON.stringify(packFrame(m,0,undefined,undefined,0)));
    const after=readFrame(before,packet);
    const dated=after.players[seat].actionTransitions.filter(row=>row.actionInstance===instance);
    assert.deepEqual(dated.map(row=>row.tick),[1,dragTick]);
    assert.equal(dated[0].haul,undefined);
    assert.deepEqual(dated[1].haul,{start:dragTick,x:1,z:1});
    for(const tick of [1,2.5,dragTick-.5]) {
      const sampled=sampleFrame(before,after,tick).players[seat];
      assert.equal(sampled.mode,"grip");
      assert.equal(sampled.actionInstance,instance);
      assert.equal(sampled.age,tick-1);
      assert.equal(sampled.haul,undefined,"the later steering cue must not leak into acquisition");
    }
    // Retransmitting the same dated rows replaces them without multiplying history.
    const repeated=readFrame(after,packet);
    assert.deepEqual(repeated.players[seat].actionTransitions,after.players[seat].actionTransitions);
    for(let n=0;n<3;n++)step(m,[{},{}]);
    step(m,{[seat]:{guard:true},[1-seat]:{}});
    const stopTick=m.tick;
    for(let n=0;n<2;n++)step(m,[{},{}]);
    const stopped=readFrame(after,JSON.parse(JSON.stringify(packFrame(m,0,undefined,undefined,after.tick))));
    assert.ok(sampleFrame(after,stopped,stopTick-.5).players[seat].haul);
    for(const tick of [stopTick,stopTick+.5]) {
      const sampled=sampleFrame(after,stopped,tick).players[seat];
      assert.equal(sampled.haul,undefined,"Guard stops the visible haul on its authority tick");
      assert.equal(sampled.actionInstance,instance);
      assert.equal(sampled.age,tick-1);
    }
  }
});

test("real cover entry and kick-out keep pair metadata aligned inside four-tick packets",()=>{
  const m=createMatch({rules:39,mode:"online",ids:["chad","dale"]});
  m.tick=2400;
  Object.assign(m.players[0],{x:-.5,z:0,angle:Math.PI/2});
  Object.assign(m.players[1],{x:.5,z:0,angle:-Math.PI/2,mode:"down",age:25,
    duration:900,hp:84,stamina:70,poise:85,landed:true});
  let prior=structuredClone(m),entered=false,exited=false;
  for(let i=0;i<240 && !exited;i++) {
    const defender=i>60 && i%5===0?{act:"kick",pressId:i}:{};
    step(m,[i===0?{act:"jump",pressId:1}:{},defender]);
    if(m.tick%4)continue;
    const next=readFrame(prior,JSON.parse(JSON.stringify(packFrame(m,0,undefined,undefined,prior.tick))));
    for(let tick=prior.tick+.5;tick<next.tick;tick+=.5) {
      const sample=sampleFrame(prior,next,tick);
      const cover=sample.players[0].mode==="cover" && sample.players[1].mode==="covered";
      assert.equal(!!sample.pin,cover,`pin/pose mismatch at ${tick}`);
      if(cover){entered=true;assert.ok(sample.pin.entry>=0);}
      else if(entered)exited=true;
    }
    prior=next;
  }
  assert.ok(entered && exited,"sampled both the real entry and a real kick-out");
});

test("actual repeated presses survive packet deltas and slower presentation clocks",()=>{
  const m=createMatch({rules:39,mode:"online",ids:["chad","dale"]});
  Object.assign(m.players[0],{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(m.players[1],{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  let prior=structuredClone(m),serial=0,objects=m.objects,marks=m.marks;
  const samples=[prior],sizes=[];
  for(let i=0;i<210;i++) {
    step(m,[i<=16 && i%4===0?{act:"punch",pressId:i/4+1}:{},{guard:true}]);
    if(m.tick%4)continue;
    const packet=packFrame(m,serial,objects,marks,prior.tick);
    const wire=JSON.stringify(packet);sizes.push(Buffer.byteLength(wire));
    const next=readFrame(prior,JSON.parse(wire));
    samples.push(next);prior=next;serial=m.serial;objects=m.objects;marks=m.marks;
  }
  for(const cadence of [1,2,3]) {
    const seen=[];
    for(let tick=1;tick<208;tick+=cadence) {
      const i=Math.min(samples.length-2,Math.floor(tick/4));
      const f=sampleFrame(samples[i],samples[i+1],tick).players[0];
      if(f.mode==="attack" && !seen.includes(f.actionPressId))seen.push(f.actionPressId);
    }
    assert.deepEqual(seen,[1,2,3,4,5],`${60/cadence}Hz presented attempts`);
  }
  assert.ok(Math.max(...sizes)<16000,"bounded four-tick payload for this controlled exchange");
});

test("sparse guard-break packet preserves the stun instead of renewing guard",()=>{
 const m=createMatch({rules:39,mode:"online"});m.tick=20;
 const defender=m.players[1];
 Object.assign(defender,{mode:"ready",age:10,guard:true,actionInstance:1,actionStartedAt:10});
 const before=structuredClone(m);
 m.tick=24;
 const contact={t:21,side:1,force:.8,brokenGuard:true};
 Object.assign(defender,{mode:"stun",duration:21,age:3,guard:false,actionInstance:2,actionStartedAt:21,guardContact:contact,
  actionTransitions:[{tick:21,actionInstance:2,actionStartedAt:21,mode:"stun",action:null,target:null,duration:21,guard:false,guardContact:contact}]});
 m.events=[{n:1,t:21,attacker:0,defender:1,move:"jab",type:"block",outcome:"block",brokenGuard:true}];
 const after=readFrame(before,JSON.parse(JSON.stringify(packFrame(m))));
 assert.equal(sampleFrame(before,after,20.5).players[1].guard,true);
 for(const tick of [21,21.5,23.5]){
  const sampled=sampleFrame(before,after,tick).players[1];
  assert.equal(sampled.mode,"stun");assert.equal(sampled.guard,false);assert.equal(sampled.guardContact.brokenGuard,true);
 }
});

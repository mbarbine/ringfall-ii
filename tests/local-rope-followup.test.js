import test from "node:test";
import assert from "node:assert/strict";
import {venues} from "../src/league.js";
import {createMatch,step} from "../src/simulation.js";
import {clearRopeFollowup,pendingRopeFollowup,releaseRopeFollowup} from "../src/local-rope-followup.js";

function fixture(seat,axis,side,entering){
 const m=createMatch({rules:39,ids:["chad","dale"],seed:418001,venue:"dome",mode:"singles",closeStart:true});
 const f=m.players[seat],p=m.players[1-seat],v=venues.dome,tangent=axis==="x"?"z":"x";
 Object.assign(f,{[axis]:side*(v[axis]+(entering?.90:-.40)),[tangent]:2,outside:entering,stamina:100});
 Object.assign(p,{[axis]:side*(v[axis]+(entering?-1.52:1.74)),[tangent]:2,outside:!entering});
 const run=(cmd={})=>step(m,{[seat]:cmd,[1-seat]:{}});
 const send=(cmd={})=>{const out=releaseRopeFollowup(m,f,p,cmd);run(out);return out;};
 run({act:"action",pressId:1});
 assert.equal(f.mode,entering?"ring-in":"ring-out");
 const wait=left=>{while(f.duration-f.age>left)run();};
 return {m,f,p,run,send,wait};
}
for(const seat of [0,1])for(const axis of ["x","z"])for(const side of [-1,1])for(const entering of [true,false])
 test("late attack starts on the cleared floor "+[seat,axis,side,entering].join("/"),()=>{
 const {m,f,p,send,wait}=fixture(seat,axis,side,entering);
 wait(9);
 assert.equal(send({act:"punch",pressId:2}).act,null);
 assert.equal(pendingRopeFollowup(m,f),"punch");
 while(f.mode.startsWith("ring-"))assert.equal(send().act,undefined);
 assert.equal(f.mode,"ready");
 assert.equal(f.outside,!entering);
 assert.equal(f.outside,p.outside);
 assert.equal(send().pressId,2);
 assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"));
 for(let n=0;n<45;n++)send();
 assert.ok(m.events.some(e=>e.attacker===seat&&e.outcome==="hit"));
 assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==="started").length,1);
});

test("early inputs, guard, pause, opponents changing floor and newer actions cannot replay a stale input",()=>{
 for(const reason of ["early","guard","pause","floor","new"]){
  const {m,f,p,send,wait}=fixture(0,"z",1,true);
  wait(reason==="early"?11:8);
  send({act:"kick",pressId:2});
  assert.equal(pendingRopeFollowup(m,f),reason==="early"?null:"kick");
  if(reason==="pause")clearRopeFollowup(m);
  if(reason==="floor")p.outside=true;
  if(reason==="new"){while(f.mode.startsWith("ring-"))send();send({act:"jump",pressId:3});}
  else send(reason==="guard"?{guard:true}:{});
  for(let n=0;n<45;n++)assert.notEqual(send().pressId,2);
  assert.ok(!f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"),reason);
 }
});

test("the same recorded edge after crossing yields byte-identical match state",()=>{
 const a=fixture(1,"x",1,true),b=fixture(1,"x",1,true);
 a.wait(9);b.wait(9);
 let pressed=false;
 for(let n=0;n<75;n++){
  const direct=!pressed&&a.f.mode==="ready"&&a.f.age===0&&a.f.outside===false;
  if(direct)pressed=true;
  a.send(n===0?{act:"kick",pressId:2}:{});
  b.run(direct?{act:"kick",pressId:2}:{});
  assert.deepEqual(a.m,b.m);
 }
 assert.ok(pressed);
});

for(const key of ["kick","grapple"])test("the buffered "+key+" uses its existing match path",()=>{
 const {m,f,send,wait}=fixture(0,"x",-1,true);
 wait(10);
 send({act:key,pressId:2});
 while(f.mode.startsWith("ring-"))send();
 send();
 for(let n=0;n<45;n++)send();
 assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"));
 assert.ok(m.events.some(e=>e.slot===0&&(key==="kick"?e.outcome==="hit":e.type==="grip")));
});


// Use the existing real crossing fixture, comparing every resulting state
// with the same ordinary commands delivered directly after the crossing.
for(const seat of [0,1])for(const axis of ["x","z"])for(const side of [-1,1])for(const entering of [true,false])
 test("ordered crossing strike chain matches direct authority "+[seat,axis,side,entering].join("/"),()=>{
  const a=fixture(seat,axis,side,entering),b=fixture(seat,axis,side,entering);
  a.wait(9);b.wait(9);
  const commands=[{act:"kick",pressId:2},{act:"punch",pressId:3},{act:"kick",pressId:4}];
  let i=0;
  while(a.f.mode.startsWith("ring-")){
   const out=a.send(i<2?commands[i]:{});b.run({});i++;
   assert.ok(!out.act);assert.deepEqual(a.m,b.m);
  }
  assert.equal(a.f.mode,"ready");assert.equal(a.f.age,0);
  for(let n=0;n<commands.length;n++){
   const out=a.send(n===0?commands[2]:{});
   assert.deepEqual(out,commands[n]);b.run(commands[n]);assert.deepEqual(a.m,b.m);
  }
  for(let n=0;n<180&&a.m.phase==="live";n++){
   a.send();b.run({});assert.deepEqual(a.m,b.m);
  }
  const terminal=new Set(["started","rejected","canceled","expired"]);
  for(const {pressId} of commands){
   const receipts=a.f.inputReceipts.filter(r=>r.pressId===pressId&&terminal.has(r.status));
   assert.equal(receipts.length,1,"physical press "+pressId);
  }
  assert.ok(a.f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"));
 });


// P-K-H-K has the same authority and replay semantics as ordinary direct
// inputs. The rope wrapper must not silently replace earlier strikes.
for(const seat of [0,1])for(const entering of [true,false])
 test("headbutt crossing chain matches direct authority "+[seat,entering].join("/"),()=>{
  const a=fixture(seat,"x",1,entering),b=fixture(seat,"x",1,entering);
  a.wait(9);b.wait(9);
  const commands=["punch","kick","headbutt","kick"].map((act,i)=>({act,pressId:i+2}));
  let i=0;
  while(a.f.mode.startsWith("ring-")){
   const out=a.send(i<3?commands[i]:{});b.run({});i++;
   assert.ok(!out.act);assert.deepEqual(a.m,b.m);
  }
  assert.equal(a.f.mode,"ready");assert.equal(a.f.age,0);
  for(let n=0;n<commands.length;n++){
   const out=a.send(n===0?commands[3]:{});
   assert.deepEqual(out,commands[n]);b.run(commands[n]);assert.deepEqual(a.m,b.m);
  }
  for(let n=0;n<180&&a.m.phase==="live";n++){
   a.send();b.run({});assert.deepEqual(a.m,b.m);
  }
  const terminal=new Set(["started","rejected","canceled","expired"]);
  for(const {pressId,act} of commands){
   const receipts=a.f.inputReceipts.filter(r=>r.pressId===pressId&&terminal.has(r.status));
   assert.equal(receipts.length,1,"physical press "+pressId);
   assert.equal(receipts[0].act,act);
  }
  assert.ok(a.f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"));
 });

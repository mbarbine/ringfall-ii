// tests/simple-combat-rope.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {simpleCombatInput,simpleCombatControlAdvice} from "../src/simple-combat-input.js";
import {ropeTravel} from "../src/rope-travel-pose.js";
const m={version:39,options:{mode:"singles"},objects:[]},f={mode:"ready",slot:0,x:0,z:0,runTicks:0},p={mode:"ready",slot:1,x:1.3,z:0},v={ring:true,x:5.75,z:4.25};
const route=()=>true;
const input=(cmd,a=f,b=p,match=m)=>simpleCombatInput(match,a,b,cmd,v,route);
test("local assist preserves physical identity, guard and existing legal commands",()=>{
 const kick={act:"kick",x:1,z:0,pressId:12};
 assert.deepEqual(input(kick),{...kick,x:0});
 assert.equal(input({...kick,guard:true}).x,1);
 assert.equal(input(kick,f,p,{...m,version:38}),kick);
 assert.equal(input(kick,f,p,{...m,options:{mode:"training"}}),kick);
 assert.equal(input({...kick,run:true},{...f,runTicks:11}).act,"kung");
 assert.equal(input({...kick,run:true},{...f,runTicks:20}).act,"kung");
 assert.equal(input({act:"grapple",pressId:13},{...f,mode:"grip",target:1},{...p,mode:"held",target:0}).act,"throw");
 assert.equal(input({act:"grapple",run:true},{...f,mode:"grip",target:1},{...p,mode:"held",target:0}).act,"grapple");
 assert.deepEqual(input({act:"action"},{...f,x:5.4,z:4}),{act:"action",x:-1,z:-1});
 assert.equal(input({act:"action"},{...f,x:5.4,z:4},{...p,mode:"down"}).x,undefined);
});
test("ring crossing envelopes are bounded, distinct and continuous at endpoints",()=>{
 for(const enter of [true,false])for(let i=0;i<=1000;i++){
  const a=ropeTravel(i/1000,enter,1),b=ropeTravel(i/1000,enter,-1);
  assert.ok(Object.values(a).every(Number.isFinite));assert.ok(Math.abs(a.pitch)<1.7&&Math.abs(a.z)<.75);
  assert.ok(a.roll===-b.roll);assert.deepEqual(a,ropeTravel(i/1000,enter,1));
 }
 assert.ok(Object.values(ropeTravel(0,true,1)).every(v=>v===0));
 assert.ok(Object.values(ropeTravel(1,false,-1)).every(v=>v===0));
 assert.notDeepEqual(ropeTravel(.3,true,1),ropeTravel(.3,false,1));
});

test("explicit local follow-ups reserve the same paired landing, not a new target",()=>{
 const thrower={...f,mode:"throw",age:43,duration:55,target:1},receiver={...p,mode:"thrown",target:0};
 assert.equal(input({act:"kick",pressId:17},thrower,receiver).act,"kung");
 assert.equal(input({act:"punch",pressId:18},thrower,receiver).act,"smack");
 assert.equal(input({act:"kick",guard:true},thrower,receiver).act,"kick");
 assert.equal(input({act:"kick"}, {...thrower,age:30},receiver).act,"kick");
 assert.equal(input({act:"kick"},thrower,{...receiver,target:2}).act,"kick");
});
test("a remote downed opponent cannot block climbing; an eligible cover still wins",()=>{
 const corner={...f,x:5.4,z:4},down={...p,mode:"down"};
 const assist=(cmd,cover)=>simpleCombatInput(m,corner,down,cmd,v,route,()=>cover);
 assert.deepEqual(assist({act:"action"},false),{act:"action",x:-1,z:-1});
 assert.deepEqual(assist({act:"action"},true),{act:"action"});
 assert.deepEqual(assist({act:"corner",pressId:7},true),{act:"action",pressId:7,x:-1,z:-1});
});

test("deliberate sprint and running jump attacks retain route access without stealing retreat or counters",()=>{
 const kick={act:"kick",run:true,x:1,z:0,pressId:27};
 assert.equal(input(kick,{...f,runTicks:45}).act,"kung");
 assert.equal(input({...kick,x:-1},{...f,runTicks:45}).act,"kick");
 assert.equal(input({...kick,x:0},{...f,runTicks:45,angle:Math.PI/2}).act,"kung");
 assert.equal(input({...kick,x:0},{...f,runTicks:45,angle:-Math.PI/2}).act,"kick");
 assert.equal(input(kick,{...f,mode:"jump",jumpRun:true,age:8}).act,"kung");
 assert.equal(input({...kick,run:false},{...f,mode:"jump",jumpRun:true,age:8}).act,"kung");
 assert.equal(input(kick,{...f,runTicks:45,guardContact:{t:92}},p,{...m,tick:100}).act,"kick");
 assert.equal(simpleCombatInput(m,{...f,runTicks:45},p,kick,v,()=>false),kick);
});


test("explicit Run + Jump uses the legal existing ground senton route without stealing Jump",()=>{
 const down={...p,mode:"down"},raw={act:"jump",run:true,pressId:42};
 const send=(cmd,a=f,b=down,legal=()=>true)=>simpleCombatInput(m,a,b,cmd,v,route,()=>true,legal);
 assert.deepEqual(send(raw),{...raw,act:"fly",run:false,x:0,z:0});
 assert.equal(send({...raw,run:false}).act,"jump");
 assert.equal(send({...raw,x:1}).act,"jump");
 assert.equal(send({...raw,guard:true}).act,"jump");
 assert.equal(send(raw,f,down,()=>false),raw);
 const thrower={...f,mode:"throw",age:43,duration:55,target:1,stamina:20};
 const receiver={...p,mode:"thrown",target:0};
 assert.equal(send(raw,thrower,receiver).act,"fly");
 assert.equal(send(raw,{...thrower,stamina:10},receiver).act,"jump");
 assert.equal(send(raw,thrower,{...receiver,target:2}).act,"jump");
});
test("ring traversal stages the lead hand and trailing leg at separate times",()=>{
 for(const entering of [true,false]){
  const early=ropeTravel(.2,entering,1),late=ropeTravel(.72,entering,1);
  assert.ok(early.leadHand>early.trailHand);
  assert.ok(late.trailLeg>0);
  assert.notEqual(ropeTravel(.42,entering,1).leadLeg,ropeTravel(.42,entering,1).trailLeg);
 }
});

test("local Throw label follows the dispatcher's reciprocal grip, never a stale tie",()=>{
 const a={...f,mode:"grip",target:1},b={...p,mode:"held",target:0};
 for(const [match,actor,target,aim,word] of [
  [m,a,b,{},"Throw"],
  [m,{...a,rear:true},b,{},"Throw"],
  [m,a,{...b,target:3},{},null],
  [m,a,{...b,outside:true},{},null],
  [m,a,b,{guard:true},null],
  [m,a,b,{run:true},null],
  [m,a,b,{neutral:true},null],
  [{...m,lock:{active:true}},a,b,{},null],
  [{...m,version:38},a,b,{},null],
 ]){
   assert.equal(simpleCombatControlAdvice(match,actor,target,aim,v)?.grab??null,word);
   assert.equal(input({...aim,act:"grapple"},actor,target,match).act,word?"throw":"grapple");
 }
});

test("the Senton label follows exactly the legal Jump chord and distinguishes a queued landing",()=>{
 const down={...p,mode:"down"};
 const thrower={...f,mode:"throw",age:43,duration:55,target:1,stamina:20};
 const airborne={...p,mode:"thrown",target:0};
 for(const [actor,target,aim,allowed,expected] of [
  [f,down,{run:true},true,{jump:"Senton",queued:false}],
  [f,down,{},true,null],
  [f,down,{run:true,guard:true},true,null],
  [f,down,{run:true,x:1},true,null],
  [f,down,{run:true},false,null],
  [f,p,{run:true},true,null],
  [thrower,airborne,{run:true},true,{jump:"Senton",queued:true}],
  [{...thrower,stamina:10},airborne,{run:true},true,null],
  [thrower,{...airborne,target:2},{run:true},true,null],
 ]){
  const matchBefore=JSON.stringify([m,actor,target,aim]);
  const ground=()=>allowed;
  const advice=simpleCombatControlAdvice(m,actor,target,aim,v,()=>true,ground);
  const dispatched=simpleCombatInput(m,actor,target,{...aim,act:"jump"},v,route,()=>true,ground);
  assert.deepEqual(advice,expected);
  assert.equal(dispatched.act,expected?"fly":"jump");
  assert.equal(JSON.stringify([m,actor,target,aim]),matchBefore);
 }
});

test("a settling opponent can be booked without taking directional Jump or using stale recovery",()=>{
 const edge={act:"jump",run:true,pressId:43};
 const down={...p,mode:"down",age:5,duration:102};
 const legal=(_m,actor,target)=>actor.mode==="ready"&&target.age>=24;
 const dispatch=(actor,target=down,cmd=edge)=>simpleCombatInput(m,actor,target,cmd,v,route,()=>false,legal);
 assert.deepEqual(dispatch(f),{...edge,act:"fly",run:false,x:0,z:0});
 assert.deepEqual(simpleCombatControlAdvice(m,f,down,edge,v,()=>false,legal),{jump:"Senton",queued:true});
 const actor={...f,mode:"attack",hit:true,target:1,age:30,duration:53};
 assert.equal(dispatch(actor).act,"fly");
 assert.equal(dispatch({...actor,duration:54}),edge);
 assert.equal(dispatch({...actor,hit:false}),edge);
 assert.equal(dispatch({...actor,target:2}),edge);
 const direction={...edge,x:1};
 assert.equal(dispatch(f,down,direction),direction);
});

// tests/athletic-motion.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {athleticStep,facialEffort,ordinaryGait,gaitTurn,regionalLegLoad} from "../src/athletic-motion.js";
const step=(phase,extra={})=>athleticStep({phase,duty:.54,stride:1.8,lift:.12,speed:3,vx:0,vz:3,angle:0,side:1,...extra});
test("support foot cancels constant root translation and swing wraps continuously",()=>{
  assert.ok(Math.abs(step(.1).z-step(.3).z-.36)<1e-9);
  assert.ok(Math.abs(step(0).z-step(1-1e-7).z)<1e-5);
  assert.ok(Math.abs(step(.54-1e-7).z-step(.54+1e-7).z)<1e-5);
  for(const phase of [0,.12,.35,.539])assert.equal(step(phase).y,0);
});
test("directional stride, reverse seeking and injury lift are reproducible",()=>{
  const reverse=step(.2,{vz:-3});
  assert.equal(reverse.z,-step(.2).z);
  assert.equal(step(.2,{vx:3,vz:0}).x,step(.2).z);
  const samples=Array.from({length:1000},(_,i)=>step(i/1000));
  assert.deepEqual(samples,Array.from({length:1000},(_,i)=>step((999-i)/1000)).reverse());
  assert.ok(samples.every(s=>s.y>=0&&s.y<.35&&Object.values(s).every(v=>typeof v==="boolean"||Number.isFinite(v))));
  assert.ok(step(.75,{legLoad:1}).y<step(.75).y);
});
test("facial effort follows reserve, movement and committed motion",()=>{
  const f={mode:"ready",speed:0,slot:0};
  assert.ok(facialEffort(f,10,.1).jaw>facialEffort(f,10,1).jaw);
  assert.ok(facialEffort({...f,speed:5},10,1).jaw>0);
  assert.ok(facialEffort({...f,mode:"throw",age:15,duration:30},10,1).jaw>.6);
  assert.deepEqual(facialEffort(f,10,.4),facialEffort(f,10,.4));
  assert.deepEqual(f,{mode:"ready",speed:0,slot:0});
});

test("completed reactions do not permanently disable the ordinary gait",()=>{
  const f={mode:"ready",speed:3,gaitPhase:.4,reaction:{t:10,duration:12,settle:12}};
  assert.equal(ordinaryGait(f,22),false);
  assert.equal(ordinaryGait(f,35),true);
  assert.equal(ordinaryGait({...f,launch:{}},35),false);
});


test("low-speed direction reversals collapse stride targets continuously",()=>{
 for(const phase of [0,.2,.54,.75,.99]){
  const a=step(phase,{speed:.101,vz:.101}),b=step(phase,{speed:.101,vz:-.101});
  assert.ok(Math.abs(a.z-b.z)<.0001);
  assert.ok(a.y<.0001);
  assert.ok(Math.abs(a.roll-b.roll)<.0001);
 }
});
test("visual facing follows the short arc with bounded per-tick rotation and seeks reset",()=>{
 const a=gaitTurn(Math.PI-.04,-Math.PI+.04,1,true);
 assert.ok(a>Math.PI-.04&&a<Math.PI+.04);
 assert.equal(gaitTurn(0,Math.PI,1,true),.145);
 assert.equal(gaitTurn(0,1,0,true),0);
 assert.equal(gaitTurn(0,1,14,true),1);
 assert.equal(gaitTurn(0,1,1,false),1);
 let yaw=0;for(let i=0;i<60;i++)yaw=gaitTurn(yaw,2,1,true);
 assert.ok(Math.abs(yaw-2)<1e-6);
});
test("persistent leg injury is side-specific and cannot exceed the bounded presentation load",()=>{
 const f={damageMap:{leg:[1,.1]}};
 assert.equal(regionalLegLoad(f,-1),.72);
 assert.equal(regionalLegLoad(f,1),0);
 assert.equal(regionalLegLoad(f,1,.9),.9);
 assert.equal(regionalLegLoad(f,1,4),1);
 assert.equal(regionalLegLoad({damageMap:{leg:[NaN]}},-1),0);
 assert.ok(step(.75,{legLoad:regionalLegLoad(f,-1)}).y<step(.75).y);
});

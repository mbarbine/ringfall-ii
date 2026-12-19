// tests/kick-choreography.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {kickChoreography} from "../src/kick-choreography.js";
const lanes=["snap","drive","cut","reap","round","wheel","drop"];
const zones=["head","body","leg"];
const sample=(lane,zone,p,side=1,reach=.9)=>kickChoreography(lane,zone,p,(p-1)*.25,side,reach);
const zero={x:0,y:0,z:0,poleX:0,poleY:0,poleZ:0,recover:0};
test("distinct chambers preserve the contact endpoint and mirror both legs",()=>{
 for(const lane of lanes)for(const zone of zones){
  assert.deepEqual(sample(lane,zone,0),zero);
  assert.deepEqual(sample(lane,zone,1),zero);
  for(let i=0;i<=1000;i++){
   const p=i/1000,a=sample(lane,zone,p),b=sample(lane,zone,p,-1);
   assert.ok(Object.values(a).every(Number.isFinite));
   assert.ok(Math.abs(a.x+b.x)<1e-12&&Math.abs(a.poleX+b.poleX)<1e-12);
   for(const k of ["y","z","poleY","poleZ","recover"])assert.equal(a[k],b[k]);
   assert.ok(a.y>=0&&a.y<.24&&Math.abs(a.x)<.17&&Math.abs(a.z)<.16);
   assert.equal(a.recover,0);
  }
 }
 assert.equal(new Set(lanes.map(lane=>JSON.stringify(sample(lane,"body",.4)))).size,lanes.length);
 assert.ok(sample("drop","head",.5).y>sample("cut","leg",.5).y);
});
test("recovery folds only after release, and settles without a residual pose",()=>{
 for(const lane of lanes){
  for(const out of [0,.05,.14,.15,.36,.4])assert.equal(kickChoreography(lane,"body",1+out/.25,out,1,.9).recover,0);
  assert.ok(kickChoreography(lane,"body",1.92,.23,1,.9).recover>0);
 }
 assert.deepEqual(kickChoreography("unknown","head",.5,-.1,1,.9),zero);
 assert.deepEqual(kickChoreography("constructor","head",.5,-.1,1,.9),zero);
 assert.deepEqual(kickChoreography("snap","head",NaN,-.1,1,.9),zero);
});
test("chambers remain bounded on short and tall rigs and do not snap near contact",()=>{
 for(const lane of lanes)for(const reach of [.3,.6,.9,1.3,2]){
  const a=sample(lane,"head",.999,1,reach);
  assert.ok(Object.values(a).every(x=>Math.abs(x)<.0001));
  assert.ok(sample(lane,"head",.4,1,reach).y<.32);
 }
});

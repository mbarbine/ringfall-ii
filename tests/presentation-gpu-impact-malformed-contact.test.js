// tests/presentation-gpu-impact-malformed-contact.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactSamples} from "../src/gpu-impact-samples.js";
const event={n:7,t:20,type:"dive-hit",outcome:"hit",mat:true,impulse:1,defender:0};
const packet={event,origin:{x:0,y:.055,z:0},floor:0};
const malformed=()=>[["rolling_elbow"],{toString:()=>"rolling_elbow"},{[Symbol.toPrimitive](){throw Error("coercion");}}];

test("non-string ground move identity cannot select an authored particle profile",()=>{
 const expected=impactSamples(packet,22);
 for(const move of malformed())assert.deepEqual(impactSamples({...packet,event:{...event,move}},22),expected);
 assert.notDeepEqual(impactSamples({...packet,event:{...event,move:"rolling_elbow"}},22),expected);
});
test("missing impact packet is neutral",()=>{
 for(const p of [null,undefined])assert.deepEqual(impactSamples(p,22),[]);
});

test("negative receipt serials cannot seed hit or guard particles",()=>{
 for(const outcome of ["hit","block"]){
  for(const n of [-1,Number.MIN_SAFE_INTEGER]){
   assert.deepEqual(impactSamples({...packet,event:{...event,n,outcome}},22),[]);
  }
 }
});
test("zero and positive receipt serials retain deterministic visible particles",()=>{
 for(const n of [0,1,Number.MAX_SAFE_INTEGER]){
  const p={...packet,event:{...event,n}};
  const a=impactSamples(p,22);
  assert.ok(a.length>0&&a.every(row=>Object.values(row).every(Number.isFinite)));
  assert.deepEqual(impactSamples(p,22),a);
 }
});

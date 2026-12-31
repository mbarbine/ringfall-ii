// tests/presentation-gpu-impact-authority-tick.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactKind,impactSamples} from "../src/gpu-impact-samples.js";

const packet={event:{n:7,t:20,type:"punch",outcome:"hit",impulse:1,mark:true},origin:{x:0,y:1.5,z:0},floor:0};
for(const [label,t] of [["negative",-1],["fractional",20.5],["unsafe",Number.MAX_SAFE_INTEGER+1]]){
 test(`${label} authority ticks cannot seed hit or guard particles`,()=>{
  for(const outcome of ["hit","block"]){
   const p={...packet,event:{...packet.event,t,outcome}};
   assert.deepEqual({kind:impactKind(p.event),samples:impactSamples(p,t+1).length},{kind:null,samples:0});
  }
 });
}
test("integer recorded ticks permit fractional presentation clocks and tick zero",()=>{
 for(const t of [0,20]){
  const p={...packet,event:{...packet.event,t}};
  assert.equal(impactKind(p.event),"strike");
  const samples=impactSamples(p,t+.5);
  assert.ok(samples.length>0&&samples.every(s=>Object.values(s).every(Number.isFinite)));
  assert.deepEqual(impactSamples(p,t+.5),samples);
  assert.deepEqual(impactSamples(p,t-.5),[]);
 }
});

// tests/gpu-impact-samples.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactKind,impactSamples,pressTrace,traceSummary} from "../src/gpu-impact-samples.js";
const packet={event:{n:1,t:20,outcome:"hit",mark:true,impulse:1,zone:"head"},origin:{x:0,y:1.5,z:0},floor:0};
test("actual contacts produce bounded seekable particles, blood opt-out and reduced motion",()=>{
 for(let tick=20;tick<60;tick++){
  const a=impactSamples(packet,tick);
  assert.deepEqual(a,impactSamples(packet,tick));assert.ok(a.length<=36);
  assert.ok(a.every(s=>s.y>=.008&&Object.values(s).every(Number.isFinite)));
  assert.ok(impactSamples(packet,tick,false).every(s=>s.color!==0x981b29));
  assert.deepEqual(impactSamples(packet,tick,true,true),[]);
 }
 assert.ok(impactSamples(packet,22).some(s=>s.color===0x981b29));
 const red=impactSamples(packet,22).filter(s=>s.color===0x981b29);
 const neutral=impactSamples(packet,22,false);
 assert.ok(Math.max(...red.map(s=>s.size))>Math.max(...neutral.map(s=>s.size))*1.5);
 for(const outcome of ["miss","evade","short",undefined]){
  const p={...packet,event:{...packet.event,outcome}};
  assert.equal(impactKind(p.event),null);assert.deepEqual(impactSamples(p,22),[]);
 }
 assert.ok(impactSamples({...packet,event:{...packet.event,outcome:"block"}},22).every(s=>s.color===0x9ed2e8));
});
test("original physical input and dispatched action remain distinct from receipts",()=>{
 const a=pressTrace({act:"kick",pressId:3,x:1},{act:"kung",x:1},20);
 const b=pressTrace({act:"grapple",pressId:4},{act:"throw"},22);
 const report=traceSummary([a,b],[{pressId:3,status:"queued"},{pressId:3,status:"started",move:"stampede_kick"}]);
 assert.deepEqual(report.counts,{physical:2,translated:2,started:1,queued:0,stopped:0,unconfirmed:1});
 assert.equal(report.rows[0].physicalAct,"kick");assert.equal(report.rows[0].sentAct,"kung");
 assert.equal(report.rows[0].receipt.move,"stampede_kick");assert.equal(report.rows[1].receipt,null);
 assert.equal(pressTrace({act:null},{},0),null);
});

// tests/gameplay-liveness-ancestor-admission.test.js
// Contradictory enclosing clocks must not fabricate a freeze attribution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

function fixture(samples,opening){
 let i=0;
 const p=createCombatLiveness({now:()=>samples[i++]});
 if(opening)p.matchActivity({tick:0},true,0);else p.activity(true,0);
 return {p,stages:()=>p.report(0)[opening?'openingStages':'stages']};
}
for(const opening of [false,true]){
 const phase=opening?'opening':'live';
 test(`${phase}: a rejected enclosing interval cannot double-charge a grandchild`,()=>{
  const {p,stages}=fixture([0,10,5010,20,30,5030,5040,5050,5060,5065,5070,5080],opening);
  let calls=0;
  const result=p.measureStage('hud',()=>{
   p.measureStage('audio',()=>++calls);
   p.measureStage('diagnostics',()=>p.measureStage('render',()=>++calls));
   // A later independently admitted sibling remains measurable.
   p.measureStage('input',()=>++calls);
   return 'done';
  });
  assert.equal(result,'done');assert.equal(calls,3);
  assert.equal(stages().audio.maxSelfMs,5000);
  assert.equal(stages().diagnostics.samples,0);
  assert.equal(stages().render.samples,0);
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().input.maxSelfMs,10);
  assert.equal(p.measureStage('haptics',()=>42),42);
  assert.equal(stages().haptics.maxSelfMs,10);
 });
 test(`${phase}: an unknown ancestor start cannot authenticate descendants`,()=>{
  const {p,stages}=fixture([NaN,0,10,5010,5020,5030,5040,5041],opening);
  const original=new Error('original operation');
  assert.throws(()=>p.measureStage('hud',()=>p.measureStage('diagnostics',()=>p.measureStage('render',()=>{throw original;}))),err=>err===original);
  for(const name of ['hud','diagnostics','render'])assert.equal(stages()[name].samples,0,name);
  assert.equal(p.measureStage('input',()=>7),7);
  assert.equal(stages().input.maxSelfMs,1);
 });
 test(`${phase}: new observation epoch does not inherit rejected clock admission`,()=>{
  const {p}=fixture([NaN,10,15,20],opening);
  p.measureStage('hud',()=>{
   p.reset();p.activity(true,0);
   p.measureStage('input',()=>42);
  });
  assert.equal(p.report(20).stages.input.maxSelfMs,5);
  assert.equal(p.report(20).stages.hud.samples,0);
 });
}

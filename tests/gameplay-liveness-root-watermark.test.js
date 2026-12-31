// tests/gameplay-liveness-root-watermark.test.js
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
 test(`${phase}: overlapping root intervals cannot falsely attribute a five-second stall`,()=>{
  const {p,stages}=fixture([0,5010,10,5010,5010,5015],opening);
  assert.equal(p.measureStage('simulation',()=>1),1);
  assert.equal(p.measureStage('input',()=>2),2);
  assert.equal(p.measureStage('render',()=>3),3);
  assert.equal(stages().simulation.maxSelfMs,5010);
  assert.equal(stages().input.samples,0);
  assert.equal(stages().render.maxSelfMs,5);
 });
 test(`${phase}: a failed root retains the end of a recorded descendant`,()=>{
  const {p,stages}=fixture([0,10,5010,9,20,5020,5010,5011],opening);
  p.measureStage('hud',()=>p.measureStage('audio',()=>{}));
  p.measureStage('input',()=>{});
  p.measureStage('render',()=>{});
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().audio.maxSelfMs,5000);
  assert.equal(stages().input.samples,0);
  assert.equal(stages().render.maxSelfMs,1);
 });
 test(`${phase}: a regressing root cannot authenticate a descendant`,()=>{
  const {p,stages}=fixture([0,100,50,101,5101,5102,100,101],opening);
  p.measureStage('simulation',()=>{});
  p.measureStage('hud',()=>p.measureStage('audio',()=>{}));
  p.measureStage('input',()=>{});
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().audio.samples,0);
  assert.equal(stages().input.maxSelfMs,1);
 });
 test(`${phase}: rejected endpoints do not spend a valid root clock interval`,()=>{
  const {p,stages}=fixture([0,100,90,5000,100,101],opening);
  p.measureStage('simulation',()=>{});
  const error=new Error('original');
  assert.throws(()=>p.measureStage('hud',()=>{throw error;}),e=>e===error);
  p.measureStage('input',()=>{});
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().input.maxSelfMs,1);
 });
}
test('reset starts a new independent diagnostic clock watermark',()=>{
 const {p}=fixture([0,100,0,1],false);
 p.measureStage('simulation',()=>{});
 p.reset();p.activity(true,0);
 p.measureStage('input',()=>{});
 assert.equal(p.report(0).stages.input.maxSelfMs,1);
});

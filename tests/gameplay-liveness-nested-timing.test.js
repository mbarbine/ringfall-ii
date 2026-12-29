// tests/gameplay-liveness-nested-timing.test.js
// Reject contradictory nested clock intervals without affecting operations.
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
 test(`${phase}: a child starting before its parent cannot report exclusive elapsed time`,()=>{
  const {p,stages}=fixture([6000,0,5000,6010,6020,6025],opening);
  assert.equal(p.measureStage('hud',()=>p.measureStage('audio',()=>42)),42);
  assert.equal(stages().audio.samples,0);assert.equal(stages().hud.samples,0);
  assert.equal(p.measureStage('input',()=>7),7);assert.equal(stages().input.maxSelfMs,5);
 });
 test(`${phase}: overlapping sequential child clocks cannot double charge work`,()=>{
  const {p,stages}=fixture([0,10,5010,20,5020,11000],opening);
  p.measureStage('hud',()=>{p.measureStage('audio',()=>{});p.measureStage('haptics',()=>{});});
  assert.equal(stages().audio.maxSelfMs,5000);assert.equal(stages().haptics.samples,0);
  assert.equal(stages().hud.samples,0);
 });
 test(`${phase}: a parent ending before its child must not report a false inclusive duration`,()=>{
  const {p,stages}=fixture([0,6000,6001,5000],opening);
  p.measureStage('simulation',()=>p.measureStage('input',()=>{}));
  assert.equal(stages().input.maxSelfMs,1);assert.equal(stages().simulation.samples,0);
 });
 test(`${phase}: contradictory grandchild interval invalidates all enclosing attribution`,()=>{
  const {p,stages}=fixture([0,6000,10,5010,6010,6020],opening);
  const error=new Error('original operation');
  assert.throws(()=>p.measureStage('simulation',()=>p.measureStage('hud',()=>p.measureStage('audio',()=>{throw error;}))),err=>err===error);
  for(const name of ['simulation','hud','audio'])assert.equal(stages()[name].samples,0,name);
 });
 test(`${phase}: valid adjacent nested intervals and zero-duration samples retain exact attribution`,()=>{
  const {p,stages}=fixture([0,2,5002,5002,5002,5005],opening);
  p.measureStage('hud',()=>{p.measureStage('audio',()=>{});p.measureStage('haptics',()=>{});});
  assert.equal(stages().audio.maxSelfMs,5000);assert.equal(stages().haptics.samples,1);
  assert.equal(stages().haptics.maxSelfMs,0);assert.equal(stages().hud.maxSelfMs,5);
  assert.equal(stages().hud.maxElapsedMs,5005);
 });
}

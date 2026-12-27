// tests/gameplay-liveness-clock-isolation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

function fixture(samples,opening=false){
 let i=0;
 const probe=createCombatLiveness({now:()=>samples[i++]});
 if(opening)probe.matchActivity({tick:0},true,0);
 else probe.activity(true,0);
 return {probe,stages:()=>probe.report(0)[opening?'openingStages':'stages']};
}
for(const opening of [false,true]){
 const phase=opening?'opening':'live';
 test(`${phase}: invalid diagnostic clock values cannot replace a successful operation`,()=>{
  const result={ok:true};
  for(const bad of [Symbol('clock'),1n,{},'10',null,undefined,Infinity,NaN]){
   for(const samples of [[bad,20],[10,bad],[bad,bad]]){
    const {probe,stages}=fixture(samples,opening);
    assert.equal(probe.measureStage('input',()=>result),result);
    assert.equal(stages().input.samples,0);
   }
  }
 });
 test(`${phase}: malformed exit sample cannot mask an original simulation exception`,()=>{
  const {probe,stages}=fixture([10,Symbol('clock')],opening);
  const original=new Error('simulation failure');
  assert.throws(()=>probe.measureStage('simulation',()=>{throw original;}),err=>err===original);
  assert.equal(stages().simulation.samples,0);
 });
 test(`${phase}: finite endpoints with overflowing elapsed duration are discarded`,()=>{
  const {probe,stages}=fixture([-Number.MAX_VALUE,Number.MAX_VALUE],opening);
  assert.equal(probe.measureStage('render',()=>42),42);
  assert.equal(stages().render.samples,0);
  assert.equal(stages().render.maxElapsedMs,0);
 });
 test(`${phase}: invalid nested timing does not poison the parent or later valid samples`,()=>{
  const {probe,stages}=fixture([10,20,Symbol('clock'),40,50,55],opening);
  assert.equal(probe.measureStage('hud',()=>probe.measureStage('audio',()=>7)),7);
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().audio.samples,0);
  assert.equal(probe.measureStage('input',()=>8),8);
  assert.equal(stages().input.samples,1);
  assert.equal(stages().input.maxSelfMs,5);
 });
}

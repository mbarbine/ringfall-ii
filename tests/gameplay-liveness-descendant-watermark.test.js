// tests/gameplay-liveness-descendant-watermark.test.js
// A failed enclosing measurement must retain its descendants' measured time.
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
 test(`${phase}: failed enclosing end retains a completed descendant watermark`,()=>{
  const {p,stages}=fixture([0,1,2,5002,NaN,2,5002,5003,5008,5010],opening);
  let calls=0;
  assert.equal(p.measureStage('hud',()=>{
   p.measureStage('diagnostics',()=>p.measureStage('audio',()=>++calls));
   p.measureStage('render',()=>++calls);
   p.measureStage('input',()=>++calls);
   return 'done';
  }),'done');
  assert.equal(calls,3);
  assert.equal(stages().audio.maxSelfMs,5000);
  assert.equal(stages().render.samples,0);
  assert.equal(stages().diagnostics.samples,0);
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().input.maxSelfMs,5);
 });
 test(`${phase}: measured descendants survive multiple invalid enclosing spans`,()=>{
  const {p,stages}=fixture([0,1,2,3,5003,NaN,4,3,5003,5004,5007,5008],opening);
  p.measureStage('hud',()=>{
   p.measureStage('diagnostics',()=>p.measureStage('simulation',()=>p.measureStage('audio',()=>{})));
   p.measureStage('render',()=>{});
   p.measureStage('input',()=>{});
  });
  assert.equal(stages().audio.maxSelfMs,5000);
  for(const stage of ['hud','diagnostics','simulation','render'])assert.equal(stages()[stage].samples,0,stage);
  assert.equal(stages().input.maxSelfMs,3);
 });
 test(`${phase}: a failed span without recorded descendants cannot poison later ordered work`,()=>{
  const {p,stages}=fixture([0,9000,NaN,10,15,20],opening);
  p.measureStage('hud',()=>{
   p.measureStage('diagnostics',()=>{});
   p.measureStage('input',()=>{});
  });
  assert.equal(stages().diagnostics.samples,0);
  assert.equal(stages().hud.samples,0);
  assert.equal(stages().input.maxSelfMs,5);
 });
}

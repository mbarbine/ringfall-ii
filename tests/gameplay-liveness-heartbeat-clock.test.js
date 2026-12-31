// tests/gameplay-liveness-heartbeat-clock.test.js
// Stage timing and accepted heartbeat samples share one monotonic clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

function fixture(opening){
 let clock=10000;
 const p=createCombatLiveness({now:()=>clock});
 const match={tick:opening?0:1};
 p.matchActivity(match,true,clock);
 return {p,match,set:at=>clock=at,report:()=>p.report(clock),stages:()=>p.report(clock)[opening?'openingStages':'stages']};
}
for(const opening of [false,true]){
 const phase=opening?'opening':'live';
 test(`${phase}: a stage cannot begin before observation admission`,()=>{
  const {p,set,stages}=fixture(opening);
  set(5000);assert.equal(p.measureStage('input',()=>{set(10000);return 42;}),42);
  assert.equal(stages().input.samples,0);
  p.measureStage('render',()=>set(10005));
  assert.equal(stages().render.maxSelfMs,5);
 });
 test(`${phase}: a regressing clock after a heartbeat cannot authenticate nested work`,()=>{
  const {p,set,stages}=fixture(opening);
  assert.equal(p.sample('frame',15000),true);
  set(10000);
  p.measureStage('hud',()=>{set(15000);p.measureStage('audio',()=>set(20000));set(20001);});
  assert.equal(stages().hud.samples,0);assert.equal(stages().audio.samples,0);
  p.measureStage('input',()=>set(20006));assert.equal(stages().input.maxSelfMs,5);
 });
 test(`${phase}: a stage cannot finish before its accepted heartbeat`,()=>{
  const {p,set,stages,report}=fixture(opening);
  p.measureStage('input',()=>{assert.equal(p.sample('input',15000),true);set(10005);});
  assert.equal(stages().input.samples,0);
  const r=report()[opening?'openingChannels':'channels'].input;
  assert.equal(r.samples,1);assert.equal(r.maxGapMs,5000);
  set(15000);p.measureStage('render',()=>set(15005));
  assert.equal(stages().render.maxSelfMs,5);
 });
 test(`${phase}: a rejected enclosing end retains a valid descendant`,()=>{
  const {p,set,stages}=fixture(opening);
  p.measureStage('hud',()=>{
   p.measureStage('audio',()=>set(10005));
   assert.equal(p.sample('frame',15000),true);set(10006);
  });
  assert.equal(stages().hud.samples,0);assert.equal(stages().audio.maxSelfMs,5);
  set(15000);p.measureStage('input',()=>set(15001));assert.equal(stages().input.maxSelfMs,1);
 });
}
test('resuming an admitted match cannot attribute excluded pause time to a stage',()=>{
 const {p,match,set,stages}=fixture(false);
 p.activity(false,10016);p.matchActivity(match,true,20016);
 set(10016);p.measureStage('input',()=>set(20016));
 assert.equal(stages().input.samples,0);
 p.measureStage('render',()=>set(20021));assert.equal(stages().render.maxSelfMs,5);
});

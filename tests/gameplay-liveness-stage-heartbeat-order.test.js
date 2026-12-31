// tests/gameplay-liveness-stage-heartbeat-order.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

for(const opening of [false,true]){
 const phase=opening?'opening':'live';
 test(`${phase}: completed synchronous work prevents backdated service evidence`,()=>{
  let clock=0;
  const p=createCombatLiveness({now:()=>clock}),match={tick:opening?0:1};
  p.matchActivity(match,true,0);p.sample('input',0);
  p.measureStage('simulation',()=>{clock=5120;});
  assert.equal(p.sample('input',16),false);
  const r=p.report(16)[opening?'openingChannels':'channels'].input;
  assert.equal(r.ageMs,5120);assert.equal(r.samples,1);
  assert.equal(p.sample('input',5120),true);
  assert.equal(p.report(5120)[opening?'openingChannels':'channels'].input.maxGapMs,5120);
 });
 test(`${phase}: stale suspension cannot exclude time already observed by a stage`,()=>{
  let clock=0;
  const p=createCombatLiveness({now:()=>clock}),match={tick:opening?0:1};
  p.matchActivity(match,true,0);p.measureStage('render',()=>{clock=5000;});
  p.activity(false,16);
  const r=p.report(5000);
  assert.equal(r.active,!opening);assert.equal(r.opening,opening);
  p.activity(false,5000);assert.equal(p.report(5000).active,false);assert.equal(p.report(5000).opening,false);
 });
}
test('a completed child still bounds heartbeat admission when its parent clock fails',()=>{
 let clock=0;
 const p=createCombatLiveness({now:()=>clock});p.activity(true,0);
 p.measureStage('hud',()=>{
  p.measureStage('audio',()=>{clock=5000;});
  assert.equal(p.sample('input',16),false);clock=10;
 });
 const r=p.report(10);
 assert.equal(r.stages.hud.samples,0);assert.equal(r.stages.audio.maxSelfMs,5000);
 assert.equal(r.channels.input.ageMs,5000);
 assert.equal(p.sample('input',4999),false);assert.equal(p.sample('input',5000),true);
});

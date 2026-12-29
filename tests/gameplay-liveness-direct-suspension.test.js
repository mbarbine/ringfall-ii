// tests/gameplay-liveness-direct-suspension.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

for(const resumedTick of [90,89])test(`direct suspension preserves match progress at tick ${resumedTick}`,()=>{
 const p=createCombatLiveness(),match={tick:90};
 p.matchActivity(match,true,0);
 for(const name of ['authority','render'])p.sample(name,0,90);
 // Match the entrypoint's direct suspendCombatLiveness call, not matchActivity(false).
 p.activity(false,16);p.activity(false,10000);
 match.tick=resumedTick;p.matchActivity(match,true,10016);
 for(let at=10032;at<=15024;at+=16){
  p.matchActivity(match,true,at);p.sample('input',at);
  for(const name of ['authority','render'])p.sample(name,at,resumedTick);
 }
 for(const name of ['authority','render']){
  const c=p.report(15024).channels[name];
  assert.equal(c.advances,1,name);assert.equal(c.lastTick,90,name);
  assert.equal(c.progressAgeMs,5008,name);assert.equal(c.maxProgressGapMs,5008,name);
 }
 match.tick=91;p.matchActivity(match,true,15040);
 for(const name of ['authority','render']){
  p.sample(name,15040,91);const c=p.report(15040).channels[name];
  assert.equal(c.advances,2,name);assert.equal(c.progressAgeMs,0,name);
 }
});

test('direct suspension followed by a replacement admits the new tick namespace',()=>{
 const p=createCombatLiveness(),a={tick:900},b={tick:1};
 p.matchActivity(a,true,0);p.sample('authority',0,900);
 p.activity(false,16);p.matchActivity(b,true,10016);p.sample('authority',10032,1);
 const c=p.report(10032).channels.authority;
 assert.equal(c.advances,2);assert.equal(c.lastTick,1);assert.equal(c.progressAgeMs,0);
 assert.equal(c.maxProgressGapMs,16);
});

test('direct suspension without a match identity retains generic activity semantics',()=>{
 const p=createCombatLiveness();p.activity(true,0);p.sample('authority',0,90);
 p.activity(false,16);p.activity(true,10016);p.sample('authority',10032,1);
 const c=p.report(10032).channels.authority;
 assert.equal(c.advances,2);assert.equal(c.lastTick,1);assert.equal(c.maxProgressGapMs,16);
});

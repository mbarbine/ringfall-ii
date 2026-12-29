// tests/gameplay-liveness-pause-watermark.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

for(const resumedTick of [90,89])test(`same-match pause cannot count tick ${resumedTick} as new progress`,()=>{
 const p=createCombatLiveness(),match={tick:90};
 p.matchActivity(match,true,0);
 for(const name of ['authority','render'])p.sample(name,0,90);
 p.matchActivity(match,false,16);
 match.tick=resumedTick;p.matchActivity(match,true,10016);
 for(const name of ['authority','render'])p.sample(name,10032,resumedTick);
 for(const name of ['authority','render']){
  const c=p.report(10032).channels[name];
  assert.equal(c.advances,1,name);
  assert.equal(c.lastTick,90,name);
 }
 for(let at=10048;at<=15024;at+=16){
  p.matchActivity(match,true,at);p.sample('input',at);
  for(const name of ['authority','render'])p.sample(name,at,resumedTick);
 }
 for(const name of ['authority','render']){
  const c=p.report(15024).channels[name];
  assert.equal(c.advances,1,name);
  assert.equal(c.maxProgressGapMs,5008,name);
  assert.equal(c.progressAgeMs,5008,name);
 }
 match.tick=91;p.matchActivity(match,true,15040);
 for(const name of ['authority','render']){
  p.sample(name,15040,91);
  const c=p.report(15040).channels[name];
  assert.equal(c.advances,2,name);assert.equal(c.progressAgeMs,0,name);
  assert.equal(c.maxProgressGapMs,5024,name);
 }
});

test('replacement while paused clears the previous tick namespace',()=>{
 const p=createCombatLiveness(),a={tick:900},b={tick:1};
 p.matchActivity(a,true,0);p.sample('authority',0,900);
 p.matchActivity(a,false,16);p.matchActivity(b,false,32);
 p.matchActivity(b,true,48);p.sample('authority',64,1);
 const c=p.report(64).channels.authority;
 assert.equal(c.advances,2);assert.equal(c.lastTick,1);
 assert.equal(c.progressAgeMs,0);assert.equal(c.maxProgressGapMs,16);
});

test('actual resume progress counts once and reset clears watermark',()=>{
 const p=createCombatLiveness(),match={tick:90};
 p.matchActivity(match,true,0);p.sample('authority',0,90);
 p.matchActivity(match,false,16);match.tick=91;p.matchActivity(match,true,10016);
 p.sample('authority',10032,91);p.sample('authority',10048,91);
 assert.equal(p.report(10048).channels.authority.advances,2);
 p.reset();match.tick=1;p.matchActivity(match,true,10064);p.sample('authority',10064,1);
 assert.equal(p.report(10064).channels.authority.advances,1);
});

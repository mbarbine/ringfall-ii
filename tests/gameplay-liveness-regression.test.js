// tests/gameplay-liveness-regression.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

for(const badTick of [0,-1,NaN])test(`admitted live match cannot hide a five-second stall at tick ${badTick}`,()=>{
 const p=createCombatLiveness(),match={tick:90};
 p.matchActivity(match,true,0);
 for(const name of ['frame','input','authority','render'])p.sample(name,0,90);
 match.tick=badTick;
 for(let at=16;at<=5120;at+=16){
  p.matchActivity(match,true,at);
  p.sample('frame',at);p.sample('input',at);
  p.sample('authority',at,badTick);p.sample('render',at,badTick);
 }
 const r=p.report(5120);
 assert.equal(r.active,true);assert.equal(r.opening,false);
 for(const name of ['authority','render']){
  assert.equal(r.channels[name].advances,1,name);
  assert.equal(r.channels[name].lastTick,90,name);
  assert.equal(r.channels[name].maxProgressGapMs,5120,name);
 }
 assert.equal(r.channels.input.maxGapMs,16);
 match.tick=91;p.matchActivity(match,true,5136);p.sample('authority',5136,91);
 assert.equal(p.report(5136).channels.authority.advances,2);
 assert.equal(p.report(5136).channels.authority.maxProgressGapMs,5136);
});

test('explicitly admitted first step cannot lose its live epoch on invalid tick',()=>{
 const p=createCombatLiveness(),match={tick:0};
 p.matchActivity(match,true,0,true);match.tick=NaN;
 p.matchActivity(match,true,5000);
 assert.equal(p.report(5000).active,true);
 assert.equal(p.report(5000).channels.authority.maxProgressGapMs,5000);
});

test('replacement opening and intentional pause still exclude inactive authority time',()=>{
 const p=createCombatLiveness(),a={tick:90},b={tick:0};
 p.matchActivity(a,true,0);p.sample('authority',0,90);
 p.matchActivity(a,false,16);p.matchActivity(a,true,5016);
 assert.equal(p.report(5016).channels.authority.maxProgressGapMs,16);
 p.matchActivity(b,true,5032);p.matchActivity(b,true,10032);
 const r=p.report(10032);
 assert.equal(r.active,false);assert.equal(r.opening,true);
 assert.equal(r.channels.authority.maxProgressGapMs,16);
});

for(const malformed of [Infinity,90.5,Number.MAX_SAFE_INTEGER+1,'91'])test(`invalid initial tick ${malformed} cannot admit authority`,()=>{
 const p=createCombatLiveness(),match={tick:malformed};
 p.matchActivity(match,true,0);
 assert.equal(p.report(0).active,false);
 match.tick=1;p.matchActivity(match,true,16);
 assert.equal(p.report(16).active,true);
 assert.equal(p.sample('authority',16,1),true);
 assert.equal(p.report(16).channels.authority.advances,1);
});

test('fractional and unsafe ticks cannot hide a live authority or render stall',()=>{
 const p=createCombatLiveness(),match={tick:90};
 p.matchActivity(match,true,0);
 for(const name of ['authority','render'])p.sample(name,0,90);
 for(let at=16;at<=5120;at+=16){
  match.tick=at===5120?Number.MAX_SAFE_INTEGER+1:90+at/8192;
  p.matchActivity(match,true,at);p.sample('input',at);
  assert.equal(p.sample('authority',at,match.tick),false);
  assert.equal(p.sample('render',at,match.tick),at!==5120);
 }
 const r=p.report(5120);
 assert.equal(r.active,true);assert.equal(r.channels.input.maxGapMs,16);
 for(const name of ['authority','render']){
  assert.equal(r.channels[name].lastTick,90);assert.equal(r.channels[name].advances,1);
  assert.equal(r.channels[name].maxProgressGapMs,5120);
 }
 match.tick=91;p.matchActivity(match,true,5136);
 assert.equal(p.sample('authority',5136,91),true);
 assert.equal(p.report(5136).channels.authority.advances,2);
});

test('opening render service rejects fractional and unsafe authority ticks',()=>{
 const p=createCombatLiveness(),match={tick:0};
 p.matchActivity(match,true,0);
 assert.equal(p.sample('render',16,0.5),false);
 assert.equal(p.sample('render',32,Number.MAX_SAFE_INTEGER+1),false);
 assert.equal(p.sample('render',48,0),true);
 assert.equal(p.report(48).openingChannels.render.samples,1);
 assert.equal(p.report(48).openingChannels.render.maxGapMs,48);
});

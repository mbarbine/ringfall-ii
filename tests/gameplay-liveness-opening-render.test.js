// tests/gameplay-liveness-opening-render.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

test('opening render service accepts fractional pose time without admitting authority progress',()=>{
 const p=createCombatLiveness(),id={};
 p.matchActivity({tick:0},true,0,false,id);
 assert.equal(p.sample('render',0,0),true);
 for(let at=16;at<=5120;at+=16){
  p.matchActivity({tick:0},true,at,false,id);
  assert.equal(p.sample('frame',at),true);
  assert.equal(p.sample('render',at,.25),true);
 }
 const r=p.report(5120);
 assert.equal(r.opening,true);assert.equal(r.active,false);
 assert.equal(r.openingChannels.render.samples,321);
 assert.equal(r.openingChannels.render.maxGapMs,16);
 assert.equal(r.channels.render.advances,0);
 assert.equal(r.channels.authority.samples,0);
});

test('opening pose admission rejects malformed clocks and preserves the last valid heartbeat',()=>{
 const p=createCombatLiveness(),match={tick:0};
 p.matchActivity(match,true,0);
 assert.equal(p.sample('render',16,.75),true);
 for(const tick of [NaN,Infinity,-1,-.25,'0',Number.MAX_SAFE_INTEGER+1])
  assert.equal(p.sample('render',32,tick),false);
 assert.equal(p.sample('render',8,.5),false);
 assert.equal(p.sample('authority',32,0),false);
 const r=p.report(32);
 assert.equal(r.openingChannels.render.samples,1);
 assert.equal(r.openingChannels.render.ageMs,16);
 assert.equal(r.channels.authority.samples,0);
});

test('opening pose service cannot hide a subsequent live whole-tick stall',()=>{
 const p=createCombatLiveness(),match={tick:0};
 p.matchActivity(match,true,0);
 assert.equal(p.sample('render',16,.5),true);
 match.tick=1;p.matchActivity(match,true,32);
 p.sample('authority',32,1);p.sample('render',32,.75);
 for(let at=48;at<=5152;at+=16){
  p.sample('authority',at,1);p.sample('render',at,.875);
 }
 const r=p.report(5152);
 assert.equal(r.opening,false);assert.equal(r.active,true);
 assert.equal(r.channels.render.advances,1);
 assert.equal(r.channels.render.progressAgeMs,5120);
 assert.equal(r.channels.authority.progressAgeMs,5120);
 assert.equal(r.channels.render.ageMs,0);
});

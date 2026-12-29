// tests/gameplay-liveness-interpolated-render.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

test('interpolated poses retain rendered heartbeat and whole-tick progress',()=>{
 const p=createCombatLiveness(),match={tick:1};
 p.matchActivity(match,true,0);p.sample('authority',0,1);p.sample('render',0,0);
 // Match sampleFrame's fractional pose tick between consecutive authority snapshots.
 for(let i=1;i<=120;i++){
  const at=i*8,poseTick=i/2+.25;
  match.tick=Math.ceil(poseTick);p.matchActivity(match,true,at);
  p.sample('authority',at,match.tick);
  assert.equal(p.sample('render',at,poseTick),true);
 }
 const r=p.report(960).channels;
 assert.equal(r.render.samples,121);assert.equal(r.render.ageMs,0);
 assert.equal(r.render.maxGapMs,8);assert.equal(r.render.advances,61);
 assert.equal(r.render.lastTick,60);assert.equal(r.render.maxProgressGapMs,16);
});

test('fractional rendering cannot hide a five-second whole-tick stall',()=>{
 const p=createCombatLiveness(),match={tick:91};
 p.matchActivity(match,true,0);p.sample('authority',0,91);p.sample('render',0,90.25);
 for(let i=1;i<=320;i++){
  const at=i*16;p.matchActivity(match,true,at);p.sample('input',at);
  p.sample('authority',at,91);
  assert.equal(p.sample('render',at,90+(i%4)/4),true);
 }
 let r=p.report(5120).channels;
 assert.equal(r.render.samples,321);assert.equal(r.render.ageMs,0);
 assert.equal(r.render.advances,1);assert.equal(r.render.lastTick,90);
 assert.equal(r.render.progressAgeMs,5120);assert.equal(r.authority.progressAgeMs,5120);
 match.tick=92;p.matchActivity(match,true,5136);p.sample('render',5136,91.25);r=p.report(5136).channels;
 assert.equal(r.render.lastTick,91);assert.equal(r.render.advances,2);
 assert.equal(r.render.progressAgeMs,0);assert.equal(r.render.maxProgressGapMs,5136);
});

test('interpolated tick watermark survives direct suspension but not replacement',()=>{
 const p=createCombatLiveness(),a={tick:91},b={tick:1};
 p.matchActivity(a,true,0);p.sample('render',0,90.75);
 p.activity(false,16);p.matchActivity(a,true,10016);
 assert.equal(p.sample('render',10032,90.875),true);
 assert.equal(p.report(10032).channels.render.advances,1);
 assert.equal(p.report(10032).channels.render.progressAgeMs,16);
 p.matchActivity(b,true,10048);p.sample('render',10064,.75);
 assert.equal(p.report(10064).channels.render.lastTick,0);
 assert.equal(p.report(10064).channels.render.advances,2);
});

test('authority remains integer-only; invalid render ticks do not establish service',()=>{
 const p=createCombatLiveness(),match={tick:10};
 p.matchActivity(match,true,0);p.sample('authority',0,10);p.sample('render',0,10);
 for(const tick of [NaN,Infinity,-1,-.25,'10',Number.MAX_SAFE_INTEGER+1])
  assert.equal(p.sample('render',16,tick),false);
 assert.equal(p.sample('authority',16,10.5),false);
 const r=p.report(16).channels;
 assert.equal(r.render.samples,1);assert.equal(r.render.ageMs,16);
 assert.equal(r.authority.samples,1);assert.equal(r.authority.ageMs,16);
});

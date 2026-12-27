// tests/gameplay-liveness-match-epoch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

test('an already-running replacement match cannot inherit prior tick watermark',()=>{
 const p=createCombatLiveness(),a={tick:900},b={tick:1};
 p.matchActivity(a,true,0);
 for(const name of ['authority','render'])p.sample(name,0,900);
 p.matchActivity(b,true,16);
 for(const name of ['authority','render'])p.sample(name,16,1);
 b.tick=2;p.matchActivity(b,true,32);
 for(const name of ['authority','render'])p.sample(name,32,2);
 const r=p.report(32);
 for(const name of ['authority','render']){
  assert.equal(r.channels[name].advances,3,name);
  assert.equal(r.channels[name].lastTick,2,name);
  assert.equal(r.channels[name].progressAgeMs,0,name);
  assert.equal(r.channels[name].maxProgressGapMs,16,name);
 }
});

test('a replacement opening starts fresh ages but retains prior gap maxima',()=>{
 const p=createCombatLiveness(),a={tick:0},b={tick:0};
 p.matchActivity(a,true,0);p.sample('input',10);
 p.matchActivity(b,true,5010);
 const r=p.report(5010);
 assert.equal(r.opening,true);
 assert.equal(r.openingChannels.input.ageMs,0);
 assert.equal(r.openingChannels.input.maxGapMs,5000);
 assert.equal(r.openingChannels.input.samples,1);
 p.sample('input',5026);
 assert.equal(p.report(5026).openingChannels.input.maxGapMs,5000);
});

test('a measured stage spanning replacement does not blame the new match',()=>{
 let clock=0;
 const p=createCombatLiveness({now:()=>clock}),a={tick:10},b={tick:1};
 p.matchActivity(a,true,clock);
 p.measureStage('simulation',()=>{
  clock=5000;p.matchActivity(b,true,clock);
  p.measureStage('render',()=>{clock+=16;});
 });
 const r=p.report(clock);
 assert.equal(r.stages.simulation.samples,0);
 assert.equal(r.stages.render.maxSelfMs,16);
 assert.equal(r.channels.authority.maxProgressGapMs,5000);
});

test('same-match regressing ticks remain stalls and invalid identity observations are ignored',()=>{
 const p=createCombatLiveness(),a={tick:10},b={tick:1};
 p.matchActivity(a,true,100);p.sample('authority',100,10);
 p.matchActivity(b,true,99);p.matchActivity(b,true,NaN);
 a.tick=9;p.matchActivity(a,true,116);p.sample('authority',116,9);
 a.tick=10;p.matchActivity(a,true,132);p.sample('authority',132,10);
 const r=p.report(132).channels.authority;
 assert.equal(r.advances,1);assert.equal(r.progressAgeMs,32);
});

test('an explicitly admitted same-match tick-zero pause resumes normally',()=>{
 const p=createCombatLiveness(),a={tick:0};
 p.matchActivity(a,true,0,true);p.matchActivity(a,false,16);
 p.matchActivity(a,true,5016);assert.equal(p.report(5016).active,true);
 p.sample('authority',5032,1);
 assert.equal(p.report(5032).channels.authority.maxProgressGapMs,16);
});

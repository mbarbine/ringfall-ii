// tests/gameplay-liveness-anonymous-epoch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

for (const kind of ['local','room']) test(`${kind}: first identified authority closes anonymous service ages`,()=>{
 const p=createCombatLiveness(), match={tick:1}, id=kind==='room'?{}:match;
 p.activity(true,0);
 for(const n of ['frame','input','authority','render'])p.sample(n,0,900);
 p.matchActivity(match,true,5000,false,id);
 const before=p.report(5000);
 assert.equal(before.active,true);
 for(const [name,c] of Object.entries(before.channels)){
  assert.equal(c.ageMs,0,name);assert.equal(c.maxGapMs,5000,name);
  if(name==='authority'||name==='render'){
   assert.equal(c.progressAgeMs,0,name);assert.equal(c.maxProgressGapMs,5000,name);
   assert.equal(c.lastTick,null,name);
  }
 }
 for(const n of ['frame','input','authority','render'])p.sample(n,5016,1);
 const after=p.report(5016).channels;
 assert.equal(after.authority.advances,2);assert.equal(after.render.advances,2);
 assert.equal(after.input.maxGapMs,5000);assert.equal(after.authority.maxProgressGapMs,5000);
});

test('a synchronous stage crossing anonymous-to-identified admission cannot be attributed to the new authority',()=>{
 let clock=0;const p=createCombatLiveness({now:()=>clock}), match={tick:1};
 p.activity(true,0);
 p.measureStage('input',()=>{
  clock=10;p.measureStage('audio',()=>{clock=20;});
  clock=5000;p.matchActivity(match,true,clock);
  p.measureStage('simulation',()=>{clock=5016;});
  clock=5020;
 });
 const r=p.report(clock);
 assert.equal(r.stages.input.samples,0);
 assert.equal(r.stages.audio.maxSelfMs,10);
 assert.equal(r.stages.simulation.maxSelfMs,16);
 assert.equal(r.channels.input.maxGapMs,5000);
 assert.equal(r.channels.input.ageMs,20);
});

test('identified same-authority samples still accumulate a five-second stall',()=>{
 const p=createCombatLiveness(),id={};
 p.matchActivity({tick:8},true,0,false,id);p.sample('authority',0,8);
 for(let at=16;at<=5120;at+=16){p.matchActivity({tick:8},true,at,false,id);p.sample('input',at);p.sample('authority',at,8);}
 const c=p.report(5120).channels;
 assert.equal(c.authority.advances,1);assert.equal(c.authority.progressAgeMs,5120);assert.equal(c.input.maxGapMs,16);
});

test('anonymous-only direct suspension keeps existing semantics',()=>{
 const p=createCombatLiveness();p.activity(true,0);p.sample('authority',0,900);
 p.activity(false,16);p.activity(true,10000);p.sample('authority',10016,1);
 const c=p.report(10016).channels.authority;
 assert.equal(c.advances,2);assert.equal(c.maxProgressGapMs,16);
});

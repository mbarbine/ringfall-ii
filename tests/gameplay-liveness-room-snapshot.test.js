// tests/gameplay-liveness-room-snapshot.test.js
// Stable admitted authority identity is distinct from replaceable room packets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

const room=()=>({});
const observe=(p,epoch,tick,at,eligible=true,admit=false)=>
 p.matchActivity({tick},eligible,at,admit,epoch);
const sample=(p,at,tick)=>{
 p.sample('frame',at);p.sample('input',at);p.sample('authority',at,tick);
 p.sample('render',at,tick-.25);
};

test('fresh room packets at an unchanged tick cannot hide five seconds without authority or pose progress',()=>{
 const p=createCombatLiveness(),id=room();
 observe(p,id,91,0);sample(p,0,91);
 for(let at=16;at<=5120;at+=16){observe(p,id,91,at);sample(p,at,91);}
 const r=p.report(5120);
 for(const n of ['authority','render']){
  assert.equal(r.channels[n].samples,321,n);
  assert.equal(r.channels[n].advances,1,n);
  assert.equal(r.channels[n].ageMs,0,n);
  assert.equal(r.channels[n].maxProgressGapMs,5120,n);
 }
 assert.equal(r.channels.input.maxGapMs,16);
 observe(p,id,92,5136);sample(p,5136,92);
 assert.equal(p.report(5136).channels.authority.advances,2);
 assert.equal(p.report(5136).channels.authority.maxProgressGapMs,5136);
});

test('missing and malformed snapshots cannot withdraw admission of a still-eligible authority',()=>{
 const p=createCombatLiveness(),id=room();
 observe(p,id,90,0);sample(p,0,90);
 for(let at=16;at<=5120;at+=16){
  p.matchActivity(at%32?null:{tick:NaN},true,at,false,id);
  p.sample('input',at);
 }
 const r=p.report(5120);
 assert.equal(r.active,true);assert.equal(r.opening,false);
 assert.equal(r.channels.authority.lastTick,90);
 assert.equal(r.channels.authority.progressAgeMs,5120);
 assert.equal(r.channels.render.progressAgeMs,5120);
 assert.equal(r.channels.input.maxGapMs,16);
});

test('intentional suspension excludes inactive time, not the same room tick watermark',()=>{
 const p=createCombatLiveness(),id=room();
 observe(p,id,90,0);sample(p,0,90);
 p.activity(false,16);observe(p,id,90,10016);sample(p,10032,90);
 for(const n of ['authority','render']){
  const c=p.report(10032).channels[n];
  assert.equal(c.advances,1,n);assert.equal(c.progressAgeMs,16,n);
  assert.equal(c.maxProgressGapMs,16,n);
 }
});

test('newly admitted room epoch owns a lower tick namespace and retains historical maximum',()=>{
 const p=createCombatLiveness(),a=room(),b=room();
 observe(p,a,900,0);sample(p,0,900);
 observe(p,a,900,5000);sample(p,5000,900);
 observe(p,b,1,5016);sample(p,5016,1);
 const r=p.report(5016).channels;
 for(const n of ['authority','render']){
  assert.equal(r[n].advances,2,n);assert.equal(r[n].progressAgeMs,0,n);
  assert.equal(r[n].maxProgressGapMs,5016,n);
 }
 assert.equal(r.authority.lastTick,1);assert.equal(r.render.lastTick,0);
});

test('room opening packets do not reset service ages or first-step admission',()=>{
 const p=createCombatLiveness(),id=room();
 observe(p,id,0,0);p.sample('input',16);
 observe(p,id,0,5016);
 let r=p.report(5016);assert.equal(r.opening,true);
 assert.equal(r.openingChannels.input.ageMs,5000);
 assert.equal(r.openingChannels.input.maxGapMs,5000);
 observe(p,id,0,5032,true,true);p.sample('authority',5032,0);
 observe(p,id,0,10048);r=p.report(10048);
 assert.equal(r.active,true);assert.equal(r.opening,false);
 assert.equal(r.channels.authority.progressAgeMs,5016);
});

test('a same-epoch room packet cannot erase completed stage attribution',()=>{
 let clock=0;const p=createCombatLiveness({now:()=>clock}),id=room();
 observe(p,id,10,0);
 p.measureStage('input',()=>{clock=5000;observe(p,id,10,clock);});
 assert.equal(p.report(clock).stages.input.samples,1);
 assert.equal(p.report(clock).stages.input.maxSelfMs,5000);
});

test('unknown room without a valid first snapshot is not admitted by identity alone',()=>{
 const p=createCombatLiveness(),id=room();
 p.matchActivity(null,true,0,false,id);
 observe(p,id,NaN,16);assert.equal(p.report(16).active,false);
 observe(p,id,1,32);assert.equal(p.report(32).active,true);
});

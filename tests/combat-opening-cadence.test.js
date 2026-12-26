// tests/combat-opening-cadence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness as create} from '../src/combat-liveness.js';
const open=()=>{const p=create(),m={tick:0};p.matchActivity(m,true,100);return {p,m};};
const beat=(p,t)=>{p.sample('frame',t);p.sample('input',t);p.sample('render',t,0);};
test('a long deliberate idle opening with healthy presentation is not a combat stall',()=>{
 const {p,m}=open(); for(let t=100;t<=9100;t+=20)beat(p,t);
 const r=p.report(9100);assert.equal(r.opening,true);assert.equal(r.active,false);
 for(const c of Object.values(r.openingChannels)){assert.equal(c.samples,451);assert.equal(c.maxGapMs,20);}
 assert.equal(r.channels.authority.samples,0);assert.equal(r.channels.authority.maxProgressGapMs,0);
 p.matchActivity(m,true,9100,true);m.tick=1;p.sample('authority',9116,1);
 assert.equal(p.report(9116).channels.authority.maxProgressGapMs,16);
});
test('a five-second opening blackout remains visible after admission',()=>{
 const {p,m}=open();beat(p,100);beat(p,5100);p.matchActivity(m,true,5100,true);
 m.tick=1;p.sample('authority',5116,1);const r=p.report(5116);
 assert.equal(r.opening,false);for(const c of Object.values(r.openingChannels)){assert.equal(c.maxGapMs,5000);assert.equal(c.ageMs,null);}
 assert.equal(r.channels.authority.maxProgressGapMs,16);
});
test('isolated opening input starvation is distinguishable from frame and render service',()=>{
 const {p}=open();beat(p,100);for(let t=120;t<=5100;t+=20){p.sample('frame',t);p.sample('render',t,0);}
 const r=p.report(5100).openingChannels;assert.equal(r.input.maxGapMs,5000);assert.equal(r.frame.maxGapMs,20);assert.equal(r.render.maxGapMs,20);
});
test('missing initial opening sample and silence through admission are retained',()=>{
 const {p,m}=open();assert.equal(p.report(5100).openingChannels.render.samples,0);assert.equal(p.report(5100).openingChannels.render.ageMs,5000);
 p.matchActivity(m,true,5100,true);assert.equal(p.report(5100).openingChannels.render.maxGapMs,5000);
});
test('pause excludes inactive duration and resume retains earlier opening maxima',()=>{
 const {p,m}=open();beat(p,100);p.matchActivity(m,false,250);p.matchActivity(m,true,10250);beat(p,10270);
 assert.equal(p.report(10270).openingChannels.input.maxGapMs,150);assert.equal(p.report(10270).openingChannels.input.samples,2);
});
test('reset clears opening observations, invalid times and names are refused, reports detached',()=>{
 const {p}=open();assert.equal(p.sample('frame',NaN),false);assert.equal(p.sample('input',99),false);
 assert.equal(p.sample('render',101,NaN),false);assert.equal(p.sample('authority',101,0),false);assert.equal(p.sample('invalid',101),false);
 beat(p,120);const r=p.report(120);r.openingChannels.frame.samples=99;assert.equal(p.report(120).openingChannels.frame.samples,1);
 p.reset();assert.equal(p.report(10000).openingChannels.frame.samples,0);assert.equal(p.report(10000).openingChannels.frame.ageMs,null);
});
test('opening cadence never changes admitted channel and stage accounting',()=>{
 const {p,m}=open();beat(p,100);beat(p,5100);p.matchActivity(m,true,5100,true);
 for(let i=1;i<=1000;i++){
  const at=5100+16*i;m.tick=i;
  for(const n of ['frame','input','authority','render'])assert.equal(p.sample(n,at,i),true);
 }
 const r=p.report(21100);
 assert.equal(r.active,true);assert.equal(r.opening,false);
 for(const c of Object.values(r.channels)){assert.equal(c.samples,1000);assert.equal(c.maxGapMs,16);}
 for(const n of ['authority','render']){assert.equal(r.channels[n].advances,1000);assert.equal(r.channels[n].maxProgressGapMs,16);}
 for(const c of Object.values(r.openingChannels)){assert.equal(c.samples,2);assert.equal(c.maxGapMs,5000);assert.equal(c.ageMs,null);}
});

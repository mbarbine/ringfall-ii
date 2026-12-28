// tests/presentation-impact-accent-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';
const contact=(t,fields={})=>({t,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87,...fields});
const scene=(events,t=21,age=6,version=39)=>({m:{events,tick:t+age,version},f:{slot:1,damageMap:{t}}});
const read=(events,t,age,version)=>{const {m,f}=scene(events,t,age,version);return impactAccent(m,f);};
const expected=(age,force=.87,zone='head')=>({zone,force,age,pulse:Math.sin(Math.PI*Math.sqrt(age/36))**2*Math.min(1,force)});
const future=Array.from({length:40000},(_,i)=>contact(22+i,{zone:'leg',landingForce:1.5}));
const counted=events=>{let reads=0;return {events:new Proxy(events,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}}),reads:()=>reads};};

test('rewound impact lookup avoids scanning the future event tail',()=>{
 const history=[contact(20),contact(21),...future],c=counted(history);
 assert.deepEqual(read(c.events),expected(6));
 assert.ok(c.reads()<40,`event reads: ${c.reads()}`);
});
test('rewound missing impact also avoids scanning the future event tail',()=>{
 const c=counted([contact(20),contact(21,{outcome:'block'}),...future]);
 assert.equal(read(c.events),null);
 assert.ok(c.reads()<40,`event reads: ${c.reads()}`);
});
test('same-tick contacts retain newest confirmed matching hit and reject other seats',()=>{
 const events=[contact(20),contact(21),contact(21,{zone:'body',landingForce:1.3}),contact(21,{defender:0}),contact(21,{outcome:'miss'}),contact(21,{loss:0})];
 const before=structuredClone(events);
 for(const tail of [[],future.slice(0,15),future.slice(0,16),future]){
  assert.deepEqual(read([...events,...tail]),expected(6,1.3,'body'));
 }
 assert.deepEqual(events,before);
});
test('exact live and seek results match the authored reverse scan across ordered histories',()=>{
 const events=Array.from({length:2400},(_,i)=>contact(Math.floor(i/4),{defender:i%3,zone:['head','body','leg'][i%3],loss:i%7?2:0,outcome:i%5?'hit':'miss',landingForce:i%4===0?NaN:(i%21)/10}));
 for(const t of [0,1,2,17,19,20,120,550,595,596,597,598,599,600,601]){
  const hits=events.filter(e=>e.t===t&&e.defender===1&&e.outcome==='hit'&&e.loss>0);
  const e=hits.at(-1),force=e?Math.min(1.5,Math.max(.2,Number.isFinite(e.landingForce)?e.landingForce:e.impulse)):0;
  for(const age of [0,1,6,35])assert.deepEqual(read(events,t,age),e?expected(age,force,e.zone):null);
 }
});
test('empty histories, historical rules and stale/future damage stay silent',()=>{
 assert.equal(read([]),null);assert.equal(read([contact(21)],21,6,38),null);
 assert.equal(read([contact(21)],21,-1),null);assert.equal(read([contact(21)],21,36),null);
 assert.equal(read([contact(22),...future.slice(1)],21),null);
});

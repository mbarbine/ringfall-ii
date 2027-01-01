// tests/presentation-impact-wash-expired-prefix.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';
const players=[{x:1,z:2},{x:-2,z:3}];
const hit={type:'throw',t:20,target:1,deck:[-3,4,1.4]};
const old=Array.from({length:256},(_,i)=>({...hit,t:i}));
const future=Array.from({length:40000},(_,i)=>({...hit,t:300+i}));
const wash=(events,tick)=>selectImpactWash(events,tick,players);
function inspect(events,tick){
 let reads=0;
 const tape=new Proxy(events,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
 return {cue:wash(tape,tick),reads};
}
test('quiet live frames stop at the first expired ordered receipt',()=>{
 const {cue,reads}=inspect(old,287);
 assert.equal(cue,null);
 assert.ok(reads<=2,`read ${reads} receipts`);
});
test('rewound quiet frames do not scan the expired physical prefix',()=>{
 const {cue,reads}=inspect([...old,...future],287);
 assert.equal(cue,null);
 assert.ok(reads<=25,`read ${reads} receipts`);
});
test('recent contact survives expiry cutoff and malformed interior slots',()=>{
 const recent={...hit,t:270};
 const {cue,reads}=inspect([...old,null,{t:NaN},recent,null],287);
 assert.deepEqual(cue,wash([recent],287));
 assert.ok(reads<=7,`read ${reads} receipts`);
});
test('fractional render times, duplicate clocks and the 32-tick boundary remain exact',()=>{
 const older={...hit,t:255,deck:[8,9,1.4]},newer={...older,deck:[-8,-9,1.4]};
 const tape=[...old.slice(0,224),older,null,newer];
 for(const tick of [255,255.5,286.999,287,287.001])
  assert.deepEqual(wash(tape,tick),wash([newer],tick));
});
test('the 64 physical receipt budget is unchanged even with holes and stale clocks',()=>{
 const eligible={...hit,t:270},quiet={t:271,type:'unknown'};
 assert.deepEqual(wash([...old,eligible,...Array(62).fill(null),quiet],287),wash([eligible],287));
 assert.equal(wash([...old,eligible,...Array(63).fill(null),quiet],287),null);
});

// tests/presentation-impact-wash-invalid-tail.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const future=Array.from({length:40000},(_,i)=>({...hit,t:25+i}));
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);
const invalid=[null,{}, {t:-1}, {t:23.5}, {t:NaN}, {t:'20'}, {t:Infinity}, {t:20n}];
const tail=n=>Array.from({length:n},(_,i)=>invalid[i%invalid.length]);

for(const n of [16,32,128])test(`rewind with ${n} invalid trailing receipts still seeks`,()=>{
  const events=[hit,...future,...tail(n)];
  let reads=0;
  const tape=new Proxy(events,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
  assert.deepEqual(wash(tape),wash([hit]));
  assert.ok(reads<=n+82,`read ${reads} events`);
});

test('recovering an invalid suffix retains tie order, physical budget and no future wash',()=>{
  const newest={...hit,deck:[7,8,1.4]};
  const neutral=Array.from({length:63},()=>({t:21,type:'unknown'}));
  for(const n of [15,16,17,32,128]){
    const suffix=tail(n);
    assert.deepEqual(wash([hit,newest,...future,...suffix]),wash([hit,newest]));
    assert.deepEqual(wash([hit,...neutral,...future,...suffix]),wash([hit]));
    assert.equal(wash([hit,...neutral,{t:22},...future,...suffix]),null);
    assert.equal(wash([...future,...suffix]),null);
    assert.equal(wash(suffix),null);
    assert.deepEqual(wash([hit,...suffix]),wash([hit]));
  }
});

test('dense interior corruption retains the exact fallback after suffix recovery',()=>{
  const tape=[hit,...future,...tail(32)],mid=Math.floor((1+future.length)/2);
  for(let i=mid;i<mid+32;i++)tape[i]=null;
  assert.deepEqual(wash(tape),wash([hit]));
  assert.equal(wash(tape,19),null);
});

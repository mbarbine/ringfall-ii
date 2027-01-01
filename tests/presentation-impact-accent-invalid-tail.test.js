// tests/presentation-impact-accent-invalid-tail.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';

const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87};
const future=Array.from({length:40000},(_,i)=>({...hit,t:22+i,zone:'leg'}));
const read=(events,t=21,slot=1)=>impactAccent({version:39,tick:t+6,events},{slot,damageMap:{t}});
const invalid=[null,{t:NaN},{t:-1},{t:21.5},{t:'21'},undefined];
const suffix=n=>Array.from({length:n},(_,i)=>invalid[i%invalid.length]);
function measure(history,t=21,slot=1){
 const reads=new Map();
 const tape=new Proxy(history,{get(o,k,r){
  if(typeof k==='string'&&/^\d+$/.test(k))reads.set(+k,(reads.get(+k)??0)+1);
  return Reflect.get(o,k,r);
 }});
 const cue=read(tape,t,slot);
 return {cue,reads,count:[...reads.values()].reduce((sum,n)=>sum+n,0)};
}
for(const n of [16,32,128]){
 test(`invalid suffix of ${n} receipts does not rescan a 40000-event future tail`,()=>{
  for(const first of [hit,{...hit,outcome:'block'}]){
   const history=[first,...future,...suffix(n)];
   const {cue,count,reads}=measure(history);
   assert.deepEqual(cue,read([first]));
   assert.ok(count<n+40,`read ${count} events for ${n} invalid receipts`);
   for(let i=history.length-n;i<history.length;i++)assert.equal(reads.get(i),1,`invalid suffix slot ${i}`);
  }
 });
}
test('all-invalid history and short live prefix retain null and authored newest matching hit',()=>{
 for(const n of [0,1,15,16,17,32,128]){
  assert.equal(read(suffix(n)),null);
  const last={...hit,zone:'body',landingForce:1.3};
  assert.deepEqual(read([hit,last,{...hit,defender:0},...suffix(n)]),read([last]));
 }
});
test('invalid suffix and dense midpoint preserve reverse fallback semantics for both seats',()=>{
 const last={...hit,zone:'body',landingForce:1.3};
 const history=[hit,last,{...hit,defender:0},...future,...suffix(64)];
 const mid=Math.floor((history.length-64)/2);
 for(let i=mid;i<mid+32;i++)history[i]=null;
 for(const seat of [0,1,2])assert.deepEqual(read(history,21,seat),read(history.slice(0,3),21,seat));
 assert.equal(read(history,20),null);
});
test('dense invalid suffixes keep parity with an ordered physical reverse scan across holes',()=>{
 const oracle=(events,t,slot)=>read(events.filter(e=>Number.isSafeInteger(e?.t)&&e.t>=0&&e.t<=t),t,slot);
 for(let mask=0;mask<256;mask++){
  const head=Array.from({length:8},(_,i)=>mask&(1<<i)?null:{...hit,t:20+Math.floor(i/2),defender:i%2,zone:['head','body','leg'][i%3],landingForce:(i+1)/10});
  for(const n of [15,16,17,32]){
   const events=[...head,...future.slice(4,40),...suffix(n)];
   for(const t of [19,20,21,22,23,28,61,62])for(const slot of [0,1])assert.deepEqual(read(events,t,slot),oracle(events,t,slot));
  }
 }
});

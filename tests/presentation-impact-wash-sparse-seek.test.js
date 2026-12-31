// tests/presentation-impact-wash-sparse-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';
const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const future=Array.from({length:40000},(_,i)=>({t:25+i,type:'throw',deck:[9,9,1.75]}));
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);
function measure(history){
 let reads=0;
 const tape=new Proxy(history,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
 return {cue:wash(tape),reads};
}
test('sparse invalid tail clocks preserve the wash without a full rewind scan',()=>{
 for(const t of [null,NaN,Symbol('clock'),-1]){
  const history=[hit,...future,{...hit,t}];
  const {cue,reads}=measure(history);
  assert.deepEqual(cue,wash([hit]));assert.ok(reads<100,`read ${reads} events`);
 }
});
test('sparse invalid midpoint clocks preserve the wash with bounded reads',()=>{
 const history=[hit,...future],mid=Math.floor(history.length/2);
 for(let i=mid;i<mid+8;i++)history[i]=null;
 const {cue,reads}=measure(history);
 assert.deepEqual(cue,wash([hit]));assert.ok(reads<100,`read ${reads} events`);
});
test('physical 64-receipt budget includes holes inside the observed prefix',()=>{
 const neutral=Array.from({length:63},()=>({t:21,type:'unknown'}));
 const prefix=[hit,...neutral];prefix[20]=null;
 assert.deepEqual(wash([...prefix,...future,null]),wash([hit]));
 assert.equal(wash([...prefix,{t:22,type:'unknown'},...future,null]),null);
 assert.deepEqual(wash([...prefix,null,null]),wash([hit]));
});
test('dense corruption retains the correctness fallback, tie ordering and no future cue',()=>{
 const newest={...hit,deck:[7,8,1.4]};
 const history=[hit,newest,...future],mid=Math.floor(history.length/2);
 for(let i=mid;i<mid+32;i++)history[i]=null;
 assert.deepEqual(wash(history),wash([hit,newest]));
 assert.equal(wash(history,19),null);
 assert.deepEqual(wash([hit,...Array(32).fill(null)]),wash([hit]));
});

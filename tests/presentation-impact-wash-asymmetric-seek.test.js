// tests/presentation-impact-wash-asymmetric-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';
const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const future=Array.from({length:40000},(_,i)=>({...hit,t:25+i}));
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);
const valid=t=>Number.isSafeInteger(t)&&t>=0;
function oracle(history,tick){
  let end=history.length;
  while(end>0){const t=history[end-1]?.t;if(valid(t)&&t<=tick)break;end--;}
  return wash(history.slice(Math.max(0,end-64),end),tick);
}
for(const n of [256,4096,18000])test(`asymmetric right gap ${n}: nearest witness avoids scanning distant invalid slots`,()=>{
  const history=[hit,...future],mid=Math.floor(history.length/2);
  history.fill(null,mid,mid+n);
  let reads=0;
  const tape=new Proxy(history,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
  assert.deepEqual(wash(tape),oracle(history,24));
  assert.ok(reads<100,`read ${reads} receipts`);
});
test('bidirectional gap search preserves exact last eligible physical prefix',()=>{
  for(const n of [16,63,64,65,256,4096]){
    const history=[hit,...future.slice(0,160),...Array(n).fill(null),...future.slice(160,320),...Array(n).fill({t:NaN}),...future.slice(320,500)];
    for(const tick of [19,20,24,25,160,184,185,185.5,186,300,344,345,346,524,550])assert.deepEqual(wash(history,tick),oracle(history,tick),`gap ${n} tick ${tick}`);
  }
});

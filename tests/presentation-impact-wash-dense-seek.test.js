// tests/presentation-impact-wash-dense-seek.test.js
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
for(const gap of [16,32,128,1024])test(`dense ${gap}-receipt midpoint gap does not rescan the remaining future`,()=>{
  const history=[hit,...future],mid=Math.floor(history.length/2);
  for(let i=mid;i<mid+gap;i++)history[i]=null;
  let reads=0;
  const tape=new Proxy(history,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
  assert.deepEqual(wash(tape),oracle(history,24));
  assert.ok(reads<=gap+82,`read ${reads} receipts for gap ${gap}`);
});
test('dense seek agrees with the physical prefix across duplicate clocks and invalid runs',()=>{
  for(const gap of [16,17,32,63,64,65,128,1024]){
    const history=[hit,...Array(gap).fill(null),{...hit,deck:[7,8,1.4]},...Array(gap).fill({t:NaN}),{...hit,t:21},...future.slice(0,256),...Array(gap).fill(null)];
    for(const tick of [19,20,20.5,21,24,25,26,40,51.5,52,100,280,300])assert.deepEqual(wash(history,tick),oracle(history,tick),`gap ${gap} tick ${tick}`);
  }
});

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
test('dense invalid tails do not re-read excluded slots',()=>{
  const history=[hit,...future,...Array(32).fill(null)];
  const reads=new Map();
  const tape=new Proxy(history,{get(o,k,r){
    if(typeof k==='string'&&/^-?\d+$/.test(k))reads.set(k,(reads.get(k)??0)+1);
    return Reflect.get(o,k,r);
  }});
  assert.deepEqual(wash(tape),wash([hit]));
  for(let i=history.length-32;i<history.length;i++)assert.equal(reads.get(String(i)),1,`tail ${i}`);
});
test('empty tapes do not probe negative indexes',()=>{
  assert.equal(wash(new Proxy([],{get(o,k,r){assert.notEqual(k,'-1');return Reflect.get(o,k,r);}})),null);
});
test('seek agrees with a linear physical-prefix oracle across holes and duplicate clocks',()=>{
  const oracle=(history,tick)=>{
    let end=history.length;
    while(end>0){const t=history[end-1]?.t;if(Number.isSafeInteger(t)&&t>=0&&t<=tick)break;end--;}
    return wash(history.slice(Math.max(0,end-64),end),tick);
  };
  for(let mask=0;mask<256;mask++){
    const history=Array.from({length:8},(_,i)=>mask&(1<<i)?null:{...hit,t:20+Math.floor(i/2),deck:[i,4,1.4]});
    for(const tick of [19,20,20.5,21,22,23,24,51.5,52])assert.deepEqual(wash(history,tick),oracle(history,tick),`mask ${mask} tick ${tick}`);
  }
  for(const n of [15,16,17,63,64,65]){
    const history=[hit,...Array(n).fill(null),{...hit,t:21,deck:[7,8,1.4]},...Array(n).fill(null),...future.slice(0,200),...Array(n).fill(null)];
    for(const tick of [19,20,20.5,21,24,40,51.5,52,300])assert.deepEqual(wash(history,tick),oracle(history,tick),`gap ${n} tick ${tick}`);
  }
});

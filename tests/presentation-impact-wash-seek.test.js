// tests/presentation-impact-wash-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const future=Array.from({length:40000},(_,i)=>({t:25+i,type:'throw',deck:[9,9,1.75]}));
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);

test('long rewind retains the exact observed wash with bounded indexed reads',()=>{
  const history=[hit,...future];
  let reads=0;
  const counted=new Proxy(history,{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(target,key,receiver);}});
  assert.deepEqual(wash(counted),wash([hit]));
  assert.ok(reads<=82,`read ${reads} events`);
});
test('equal-strength simultaneous contacts retain the last observed contact',()=>{
  const last={...hit,deck:[7,8,1.4]};
  assert.deepEqual(wash([hit,last,...future]),wash([hit,last]));
  assert.equal(wash([hit,last]).x,7);
});
test('observed history budget stays at 64 even during a long seek',()=>{
  const neutral=Array.from({length:64},()=>({t:21,type:'unknown'}));
  assert.equal(wash([hit,...neutral,...future]),null);
  assert.deepEqual(wash([hit,...neutral.slice(1),...future]),wash([hit]));
});
test('no future, stale, blocked or missed receipt may emit a wash',()=>{
  assert.equal(wash(future),null);
  assert.equal(wash([hit,...future],19),null);
  assert.equal(wash([hit],52),null);
  assert.equal(wash([{...hit,contact:{outcome:'block'}},...future]),null);
  assert.equal(wash([]),null);
});
test('ordered short live tails retain the original result and do not mutate inputs',()=>{
  const history=[{...hit,t:12},hit,{...hit,t:23,outcome:'miss'}];
  const snapshot=structuredClone(history);
  const expected={x:-3,z:4,height:1.15,amount:(.2+1.4*.46)*(1-4/32)**2,surface:true};
  assert.deepEqual(wash(history),expected);
  assert.deepEqual(history,snapshot);
});

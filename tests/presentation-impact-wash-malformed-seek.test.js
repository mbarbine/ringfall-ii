// tests/presentation-impact-wash-malformed-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const future=Array.from({length:256},(_,i)=>({...hit,t:25+i,deck:[9,9,1.75]}));
const invalid=[null,undefined,NaN,Infinity,-Infinity,false,'23',Symbol('clock'),23n];
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);
const expected={x:-3,z:4,height:1.15,amount:(.2+1.4*.46)*(1-4/32)**2,surface:true};

test('an absent or malformed live receipt cannot interrupt an observed contact',()=>{
 for(const event of [null,undefined,...invalid.map(t=>({...hit,t}))]){
  assert.deepEqual(wash([hit,event]),expected);
  assert.deepEqual(wash([event,hit]),expected);
  assert.equal(wash([event]),null);
 }
});
test('a malformed future-tail clock cannot suppress the recorded rewind contact',()=>{
 for(const event of [null,undefined,...invalid.map(t=>({...hit,t}))]){
  assert.deepEqual(wash([hit,...future,event]),expected);
 }
});
test('a malformed binary probe falls back to the recorded prefix without coercion',()=>{
 for(const event of [null,undefined,...invalid.map(t=>({...hit,t}))]){
  const history=[hit,...future];
  history[Math.floor(history.length/2)]=event;
  assert.deepEqual(wash(history),expected);
 }
});
test('fallback never emits a future contact and preserves the 64-event budget',()=>{
 const neutral=Array.from({length:64},()=>({t:21,type:'unknown'}));
 assert.equal(wash([...future,null]),null);
 assert.equal(wash([hit,...neutral,...future,null]),null);
 assert.deepEqual(wash([hit,...neutral.slice(1),...future,null]),expected);
 assert.equal(wash([hit,...future,null],19),null);
});

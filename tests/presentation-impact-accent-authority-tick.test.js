// tests/presentation-impact-accent-authority-tick.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';

const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87};
const read=(events,tick=27.5,damageTick=21)=>impactAccent({version:39,tick,events},{slot:1,damageMap:{t:damageTick}});
const expected={zone:'head',force:.87,age:6.5,pulse:Math.sin(Math.PI*Math.sqrt(6.5/36))**2*.87};
for(const [label,t] of [['negative',-1],['fractional',21.5],['unsafe',Number.MAX_SAFE_INTEGER+1]]){
 test(`${label} damage and contact ticks cannot create a visual accent`,()=>{
  assert.equal(read([{...hit,t}],t+6,t),null);
 });
}
test('malformed tail clocks cannot suppress a real contact',()=>{
 for(const t of [-1,20.5])assert.deepEqual(read([hit,{...hit,t}]),expected);
});
test('malformed binary seek probe cannot hide a real contact',()=>{
 const history=[hit,...Array.from({length:80},(_,i)=>({...hit,t:22+i}))];
 for(const t of [-1,20.5]){
  const malformed=history.slice();malformed[32]={...hit,t};
  assert.deepEqual(read(malformed),expected);
 }
});
test('fractional presentation time, zero and maximum safe authority tick remain supported',()=>{
 assert.deepEqual(read([hit]),expected);
 for(const t of [0,Number.MAX_SAFE_INTEGER]){
  assert.deepEqual(read([{...hit,t}],t,t),{...expected,age:0,pulse:0});
 }
});

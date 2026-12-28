// tests/presentation-impact-accent-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';

const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87};
const read=(events=[hit],tick=27,damageTick=21)=>impactAccent({version:39,tick,events},{slot:1,damageMap:{t:damageTick}});
const expected={zone:'head',pulse:Math.sin(Math.PI*Math.sqrt(6/36))**2*.87,force:.87,age:6};
const invalid=[null,false,true,'27',[27],{},NaN,Infinity,-Infinity,Symbol('tick'),27n];

test('non-numeric presentation clocks cannot produce an accent or throw',()=>{
 for(const tick of invalid)assert.equal(read([hit],tick),null);
});
test('non-numeric damage clocks cannot produce an accent or throw',()=>{
 for(const t of invalid)assert.equal(read([hit],27,t),null);
});
test('invalid event clocks cannot hide the recorded impact in the short tail',()=>{
 for(const t of invalid)assert.deepEqual(read([hit,{...hit,t,zone:'leg'}]),expected);
 assert.deepEqual(read([hit,null]),expected);
});
test('invalid seek probes preserve the recorded impact without coercion',()=>{
 const future=Array.from({length:80},(_,i)=>({...hit,t:22+i}));
 for(const t of [Symbol('tick'),null,NaN,27n]){
  const history=[hit,...future];
  history[history.length-16]={...hit,t};
  assert.deepEqual(read(history),expected);
  history[history.length-16]={...hit,t:87};
  history[32]={...hit,t};
  assert.deepEqual(read(history),expected);
 }
});
test('numeric contact clocks preserve the authored pulse exactly',()=>{
 assert.deepEqual(read(),expected);
 assert.equal(read([hit],20),null);
 assert.equal(read([hit],57),null);
 assert.deepEqual(read([hit],21),{...expected,age:0,pulse:0});
});

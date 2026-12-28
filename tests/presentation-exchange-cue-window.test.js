// tests/presentation-exchange-cue-window.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
const live=[{x:-.6,z:0,mode:'ready',hp:100,outside:false},{x:.6,z:0,mode:'ready',hp:100,outside:false}];
const neutral=t=>({t,type:'step'});
const strike=t=>({t,type:'strike',outcome:'hit',move:'uppercut'});
const splash=t=>({t,type:'splash',contact:{kind:'splash',outcome:'hit'}});
const select=(events,tick,phone=false,venue=null)=>exchangeCinema({version:39,tick,events},live,phone,venue);
function counted(events){
  let reads=0;
  return {events:new Proxy(events,{get(target,key,receiver){
    if(typeof key==='string'&&/^\d+$/.test(key))reads++;
    return Reflect.get(target,key,receiver);
  }}),reads:()=>reads};
}
const past=Array.from({length:40000},(_,t)=>neutral(t));
const future=Array.from({length:40000},(_,i)=>neutral(40010+i));

test('neutral frames do not traverse expired ordered history',()=>{
  const tick=40001, input=counted(past);
  assert.deepEqual(select(input.events,tick),select(past.slice(-30),tick));
  assert.ok(input.reads()<=32,`expired history reads: ${input.reads()}`);
});
test('rewind skips future history and retains same-tick authored contact',()=>{
  const tick=40005, recent=[strike(40000),splash(40000)];
  const input=counted([...past,...recent,...future]);
  assert.deepEqual(select(input.events,tick,true,{ring:false}),select(recent,tick,true,{ring:false}));
  assert.ok(input.reads()<=64,`rewind history reads: ${input.reads()}`);
});
test('exact 30-tick boundary, newer cues and repeated seeks preserve output',()=>{
  const recent=[splash(40000),strike(40005),neutral(40007)];
  const events=[...past,...recent,...future], before=structuredClone(events);
  for(const tick of [40029,40030,40035,40003,40005,40029])for(const phone of [false,true]){
    assert.deepEqual(select(events,tick,phone),select(recent,tick,phone));
  }
  assert.deepEqual(events,before);
});

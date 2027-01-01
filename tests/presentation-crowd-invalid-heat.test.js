// tests/presentation-crowd-invalid-heat.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdHeat} from '../src/crowd.js';
const strike=(t,slot=0)=>({t,type:'punch',slot,outcome:'hit',loss:1,move:'spear'});
test('invalid event clocks never change heat or repeat and handoff state',()=>{
  const valid=[strike(990),strike(995),strike(1000,1)];
  const expected=crowdHeat(valid,1000);
  for(const t of [undefined,null,NaN,Infinity,-Infinity,'995',995n,Symbol('tick')]){
    const bad=strike(t,3);
    assert.equal(crowdHeat([bad,...valid],1000),expected);
    assert.equal(crowdHeat([valid[0],bad,...valid.slice(1)],1000),expected);
    assert.equal(crowdHeat([...valid,bad],1000),expected);
  }
});
test('missing event entries neither throw nor suppress valid heat',()=>{
  const valid=[strike(990),strike(1000,1)];
  for(const bad of [null,undefined])assert.equal(crowdHeat([bad,valid[0],bad,valid[1]],1000),crowdHeat(valid,1000));
});
test('invalid display clocks return quiet without inspecting event data',()=>{
  const events=[{get t(){throw new Error('invalid display clock read event');}}];
  for(const tick of [undefined,null,NaN,Infinity,-Infinity,'1000',1000n,Symbol('tick')])assert.equal(crowdHeat(events,tick),0);
});

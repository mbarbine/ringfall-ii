// tests/presentation-crowd-heat-window.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {crowdHeat,crowdCall} from '../src/crowd.js';

const strike=(t,slot=0)=>({t,type:'punch',slot,outcome:'hit',loss:1,move:'spear'});
function observed(t){
  let reads=0;
  const event=new Proxy(strike(t),{get(target,key){if(key!=='t')reads++;return Reflect.get(target,key);}});
  return {event,reads:()=>reads};
}
test('expired events need no contact classification',()=>{
  const old=observed(399),now=strike(1000);
  assert.equal(crowdHeat([old.event,now],1000),crowdHeat([now],1000));
  assert.equal(old.reads(),0);
});
test('future events need no contact classification during a rewind',()=>{
  const future=observed(1001),now=strike(1000);
  assert.equal(crowdHeat([now,future.event],1000),crowdHeat([now],1000));
  assert.equal(future.reads(),0);
});
test('inclusive 600-tick boundary retains repeat and handoff state',()=>{
  const old=strike(400),now=strike(1000);
  assert.equal(crowdHeat([old,now],1000),9);
  assert.equal(crowdHeat([strike(399),now],1000),13);
  assert.equal(crowdHeat([old,strike(1000,1)],1000),17);
});
test('unordered input and same-tick ordering retain original weighting',()=>{
  const now=strike(1000),other=strike(1000,1),old=strike(399),future=strike(1001);
  assert.equal(crowdHeat([future,now,old,other,now],1000),47);
  assert.equal(crowdHeat([now,now,other],1000),39);
});
test('empty and expired-only windows remain quiet',()=>{
  assert.equal(crowdHeat([],1000),0);
  assert.equal(crowdHeat([strike(399),strike(1001)],1000),0);
  assert.equal(crowdCall(0),'');
});

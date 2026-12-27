// tests/presentation-impact-wash-outcomes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const dive={t:20,type:'dive-hit',target:1,deck:[-3,4,1.4]};
const wash=events=>selectImpactWash(events,24,players);

test('nested guard and miss receipts cannot generate a false landing flash',()=>{
  for(const outcome of ['block','miss','short','evade','out-of-reach','whiff']) {
    assert.equal(wash([{...dive,contact:{kind:'splash',outcome}}]),null,outcome);
  }
});
test('negative contact classification takes precedence over a generic hit envelope',()=>{
  for(const contact of [{outcome:'block'},{outcome:'miss'},{type:'block'},{type:'dive-miss'}]) {
    assert.equal(wash([{...dive,outcome:'hit',contact}]),null,JSON.stringify(contact));
  }
});
test('a rejected stronger landing cannot displace a genuine simultaneous strike',()=>{
  const strike={t:20,type:'kick',outcome:'hit',defender:1,zone:'leg',impulse:1.02};
  const rejected={...dive,contact:{outcome:'block'}};
  assert.deepEqual(wash([strike,rejected]),wash([strike]));
  assert.deepEqual(wash([rejected,strike]),wash([strike]));
});
test('valid nested contacts and historical flat receipts retain the exact authored wash',()=>{
  const expected={x:-3,z:4,height:1.15,amount:(.2+1.4*.46)*(1-4/32)**2,surface:true};
  for(const event of [dive,{...dive,outcome:'hit'},{...dive,contact:{kind:'splash',outcome:'hit'}},{...dive,contact:{kind:'splash'}}]) {
    const before=structuredClone(event);
    assert.deepEqual(wash([event]),expected);
    assert.deepEqual(event,before);
  }
  assert.equal(wash([{...dive,outcome:'miss',contact:{outcome:'hit'}}]),null);
});

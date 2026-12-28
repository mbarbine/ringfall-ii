// tests/presentation-haptic-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseImpactHaptic} from '../src/impact-haptics.js';

const land={type:'throw',attacker:0,defender:1,slamPower:1.6,outcome:'hit'};
const hit={type:'punch',attacker:0,defender:1,t:100,outcome:'hit'};

test('coercible timestamps cannot displace an actual local contact',()=>{
  for(const t of ['100',[100],{valueOf:()=>100}]){
    const invalid={...land,t};
    for(const seat of [0,1]){
      assert.equal(chooseImpactHaptic([hit,invalid],seat,104),hit);
      assert.equal(chooseImpactHaptic([invalid],seat,104),null);
    }
  }
});
test('null and boolean timestamps cannot invent opening-tick impacts',()=>{
  for(const t of [null,false,true,'',[]]){
    assert.equal(chooseImpactHaptic([{...land,t}],0,4),null);
  }
});
test('invalid timestamp types cannot throw or abort a valid haptic batch',()=>{
  for(const t of [Symbol('tick'),100n,undefined,NaN,Infinity,-Infinity]){
    assert.equal(chooseImpactHaptic([{...land,t},hit],1,104),hit);
  }
});
test('numeric boundaries, ranking, and seat routing stay unchanged',()=>{
  const zero={...land,t:0};
  const same={...land,t:100};
  assert.equal(chooseImpactHaptic([zero],0,0),zero);
  assert.equal(chooseImpactHaptic([zero],1,6),zero);
  assert.equal(chooseImpactHaptic([zero],1,6.01),null);
  assert.equal(chooseImpactHaptic([hit,same],0,104),same);
  assert.equal(chooseImpactHaptic([hit,same],2,104),null);
  assert.equal(chooseImpactHaptic([hit,same],1,99),null);
});

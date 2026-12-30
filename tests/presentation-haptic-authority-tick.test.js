// tests/presentation-haptic-authority-tick.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseImpactHaptic} from '../src/impact-haptics.js';
const hit={type:'punch',attacker:0,defender:1,t:0,outcome:'hit'};
const land={...hit,type:'throw',slamPower:1.6};
test('negative event clocks cannot invent or outrank an opening contact',()=>{
 for(const seat of [0,1]){
  const bad={...land,t:-1};
  assert.equal(chooseImpactHaptic([bad],seat,0),null);
  assert.equal(chooseImpactHaptic([hit,bad],seat,0),hit);
 }
});
test('fractional event clocks cannot outrank a confirmed integer contact',()=>{
 const valid={...hit,t:100},bad={...land,t:100.5};
 for(const seat of [0,1]){
  assert.equal(chooseImpactHaptic([bad],seat,101),null);
  assert.equal(chooseImpactHaptic([valid,bad],seat,101),valid);
 }
});
test('unsafe event clocks cannot establish a valid contact age',()=>{
 const tick=Number.MAX_SAFE_INTEGER+1;
 assert.equal(chooseImpactHaptic([{...land,t:tick}],0,tick),null);
});
test('fractional presentation time preserves the six-tick window and ranking',()=>{
 const valid={...land,t:100};
 for(const seat of [0,1]){
  assert.equal(chooseImpactHaptic([valid],seat,100.5),valid);
  assert.equal(chooseImpactHaptic([valid],seat,106),valid);
  assert.equal(chooseImpactHaptic([valid],seat,106.001),null);
  assert.equal(chooseImpactHaptic([valid],seat,99.9),null);
 }
});

// tests/presentation-haptic-move-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseImpactHaptic,impactPulse} from '../src/impact-haptics.js';
const mat={type:'punch',outcome:'hit',mat:true,t:100,attacker:0,defender:1,impulse:.9};
const parry={...mat,mat:false,type:'parry',outcome:'block'};
test('array-valued move cannot impersonate an authored ground profile',()=>{
  assert.deepEqual(impactPulse({...mat,move:['knee_drop']}),impactPulse(mat));
});
test('malformed JSON move objects cannot abort a confirmed impact batch',()=>{
  const invalid={...mat,move:{toString:null}};
  assert.deepEqual(impactPulse(invalid),impactPulse(mat));
  for(const seat of [0,1])assert.equal(chooseImpactHaptic([invalid,parry],seat,104),parry);
});
test('invalid move identity cannot outrank a real simultaneous parry',()=>{
  const invalid={...mat,move:['knee_drop']};
  for(const seat of [0,1])for(const events of [[invalid,parry],[parry,invalid]])
    assert.equal(chooseImpactHaptic(events,seat,104),parry);
});
test('valid authored profile and unknown string fallback stay distinct',()=>{
  assert.equal(impactPulse({...mat,move:'knee_drop'}).kind,'ground-knee_drop');
  assert.deepEqual(impactPulse({...mat,move:'unknown'}),impactPulse(mat));
  assert.equal(chooseImpactHaptic([{...mat,move:'knee_drop'},parry],1,104).move,'knee_drop');
});

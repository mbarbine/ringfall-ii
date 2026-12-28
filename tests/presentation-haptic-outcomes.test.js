// tests/presentation-haptic-outcomes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseImpactHaptic,impactPulse} from '../src/impact-haptics.js';

const land={type:'dive-hit',t:100,attacker:0,defender:1,slamPower:1.6,impulse:.9};
const strike={type:'kick',t:100,attacker:0,defender:1,outcome:'hit',impulse:.9};

test('nested and flat miss evidence suppresses landing even with a hit envelope',()=>{
  for(const contact of [{outcome:'miss'},{outcome:'out-of-reach'},{outcome:'dodge'},{outcome:'evaded'},{type:'dive-miss'}]) {
    assert.equal(impactPulse({...land,outcome:'hit',contact}),null,JSON.stringify(contact));
  }
  assert.equal(impactPulse({...land,outcome:'out-of-reach'}),null);
  assert.equal(impactPulse({...land,type:'dive-miss',outcome:'hit'}),null);
  assert.equal(impactPulse({...land,outcome:'miss',contact:{outcome:'hit'}}),null);
});
test('nested guard uses the existing guard profile, never the landing profile',()=>{
  const guard=impactPulse({...land,outcome:'block'});
  for(const contact of [{outcome:'block'},{type:'block'}]) {
    assert.deepEqual(impactPulse({...land,outcome:'hit',contact}),guard);
  }
  assert.equal(impactPulse({...land,outcome:'block',contact:{outcome:'miss'}}),null);
});
test('recovery and pre-contact announcements cannot impersonate an impact',()=>{
  for(const event of [{...land,pairRecovery:true},{...land,breakfall:true},{...land,type:'chain-slam'}]) {
    assert.equal(impactPulse(event),null);
  }
});
test('rejected and guarded landings cannot eclipse the actual simultaneous strike for either seat',()=>{
  for(const contact of [{outcome:'miss'},{outcome:'block'}]) {
    const bad={...land,contact};
    for(const seat of [0,1]) for(const events of [[bad,strike],[strike,bad]]) {
      assert.equal(chooseImpactHaptic(events,seat,104),strike);
    }
  }
});
test('valid landing, ground, guard and historical pulse parameters remain unchanged',()=>{
  const expected={kind:'landing',parameters:{startDelay:0,duration:168,strongMagnitude:.97,weakMagnitude:.77}};
  for(const event of [land,{...land,outcome:'hit'},{...land,contact:{outcome:'hit'}}]) {
    const before=structuredClone(event);
    assert.deepEqual(impactPulse(event),expected);
    assert.deepEqual(event,before);
  }
  const ground={...land,mat:true,move:'knee_drop',outcome:'hit'};
  assert.equal(impactPulse(ground).kind,'ground-knee_drop');
  assert.equal(impactPulse({...strike,type:'parry',outcome:'block'}).kind,'parry');
  assert.equal(chooseImpactHaptic([strike,land],1,104),land);
});

// tests/presentation-fan-emotion-finite.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {applyFanEmotion} from '../src/crowd-personality.js';

const pose=()=>({left:.1,right:.2,leftForward:.4,rightForward:.5,leftElbow:.3,rightElbow:.4,leftYaw:.1,rightYaw:-.1,lean:.02,crouch:.05,rock:.03});
const apply=(read,amount=1,reduced=false)=>applyFanEmotion(pose(),read,amount,reduced);
const valid={strength:.7,rhythm:.8,celebrate:.6,anticipation:.9};
const bad=[NaN,Infinity,-Infinity,'invalid',{},undefined,null];
const moods=['applaud','respect','relief','rally','celebrate','worry','disbelief','frustration','count','anticipate','watch'];
for(const [field,fallback,affected] of [
  ['strength',0,moods.filter(x=>!['anticipate','watch'].includes(x))],
  ['rhythm',.5,['applaud','respect','relief','rally','celebrate']],
  ['celebrate',0,['rally','celebrate']],
  ['anticipation',0,['anticipate']]
])test(`malformed ${field} cannot poison finite joints or suppress other valid inputs`,()=>{
  for(const mood of affected)for(const value of bad){
    const read=Object.freeze({...valid,mood,[field]:value});
    const actual=apply(read);
    assert.deepEqual(actual,apply({...read,[field]:fallback}),`${mood}/${field}/${String(value)}`);
    assert.ok(Object.values(actual).every(Number.isFinite));
  }
});
test('invalid caller gain becomes zero without corrupting independent celebration',()=>{
  for(const mood of moods)for(const amount of bad.filter(x=>x!==undefined)){
    const actual=apply({...valid,mood},amount);
    assert.deepEqual(actual,apply({...valid,mood},0));
    assert.ok(Object.values(actual).every(Number.isFinite));
  }
});
test('reduced motion and absent read preserve the original pose',()=>{
  assert.deepEqual(apply({mood:'rally',strength:NaN},NaN,true),pose());
  assert.deepEqual(apply(null),pose());
});
test('authored finite reactions retain meaningful distinct gestures and joint limits',()=>{
  const gestures=moods.map(mood=>apply({...valid,mood}));
  assert.ok(new Set(gestures.map(JSON.stringify)).size>=8);
  for(const g of gestures){
    assert.ok(Object.values(g).every(Number.isFinite));
    assert.ok(g.leftElbow<=2&&g.rightElbow<=2&&g.leftForward<=2.75&&g.rightForward<=2.75);
  }
});

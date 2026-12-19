// tests/strike-handoff.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {keepStrikeSupport,rememberSolvedLeg} from '../src/strike-handoff.js';
const prev={tick:20,mode:'attack',target:1,outside:false,standingStrike:true};
const next={mode:'attack',target:1,outside:false};
test('adjacent grounded strike chains retain support across repeated and changed moves',()=>{
  for(const dt of [0.25,1,2,4])for(const action of ['high_kick','high_punch','low_kick'])
    assert.equal(keepStrikeSupport({...prev,action:'high_kick'},{...next,action},20+dt,true),true);
});
test('seeks, stale frames, changed targets, ring crossings and paired actions reset support',()=>{
  for(const dt of [-1,0,4.01,15,NaN,Infinity])assert.equal(keepStrikeSupport(prev,next,20+dt,true),false);
  for(const n of [{...next,target:0},{...next,outside:true},{...next,mode:'throw'},{...next,mode:'stun'}])
    assert.equal(keepStrikeSupport(prev,n,21,true),false);
  assert.equal(keepStrikeSupport(prev,next,21,false),false);
  assert.equal(keepStrikeSupport({...prev,standingStrike:false},next,21,true),false);
  assert.equal(keepStrikeSupport({...prev,target:null},{...next,target:null},21,true),false);
});
test('leg history records final solved rotations without aliasing the rig',()=>{
  const q=value=>({value,clone(){return q(this.value);},copy(other){this.value=other.value;return this;}});
  const foot={leg:{upper:{quaternion:q(1)},lower:{quaternion:q(2)}}};
  rememberSolvedLeg(foot);
  assert.equal(foot.lastThigh.value,1);assert.equal(foot.lastShin.value,2);
  const cached=foot.lastThigh;
  foot.leg.upper.quaternion.value=3;foot.leg.lower.quaternion.value=4;
  assert.equal(cached.value,1);
  rememberSolvedLeg(foot);
  assert.equal(foot.lastThigh,cached);assert.equal(cached.value,3);assert.equal(foot.lastShin.value,4);
  foot.leg.lower.quaternion.value=5;assert.equal(foot.lastShin.value,4);
  assert.doesNotThrow(()=>rememberSolvedLeg({}));
});

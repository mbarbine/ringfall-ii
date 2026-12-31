// tests/presentation-fall-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearedCollapsePlan} from '../src/fall-presentation.js';
const state=(rules,direction='forward')=>{
  const collapse={kind:'fall',fall:true,direction,axis:.4};
  return {rules,mode:'down',actionStartedAt:100,downStrikeFall:{...collapse},reaction:{t:100,collapse}};
};
test('coercible or noninteger rules cannot select a newer directional pose',()=>{
  for(const rules of ['39',39.5,Infinity,Number.MAX_SAFE_INTEGER+1,[39],{valueOf:()=>39},null,undefined,38])
    assert.equal(clearedCollapsePlan(state(rules)),null);
});
test('malformed rules cannot throw or invoke coercion during presentation',()=>{
  let calls=0;
  for(const rules of [Symbol('rules'),{valueOf(){calls++;throw new Error('unexpected coercion');}}])
    assert.equal(clearedCollapsePlan(state(rules)),null);
  assert.equal(calls,0);
});
test('matching but unauthored direction tokens cannot select a fall',()=>{
  for(const direction of [null,'', 'diagonal',42,Symbol('side'),{}])
    assert.equal(clearedCollapsePlan(state(39,direction)),null);
  const f=state(39);delete f.downStrikeFall.direction;delete f.reaction.collapse.direction;
  assert.equal(clearedCollapsePlan(f),null);
});
test('authored directions and supported rules retain the exact original collapse receipt',()=>{
  for(const rules of [39,40,Number.MAX_SAFE_INTEGER])for(const direction of ['forward','backward','side']){
    const f=state(rules,direction);
    assert.equal(clearedCollapsePlan(f),f.reaction.collapse);
  }
});

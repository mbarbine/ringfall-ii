// tests/presentation-crowd-pin-age.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdAttention,fanResponse} from '../src/crowd.js';

const seat={x:3,z:4,row:2,fan:{favorite:1,taste:2,section:1,sectionTempo:.145}};
const match=(version,age)=>({version,tick:120,phase:'live',options:{mode:'singles',seed:17},events:[],
  players:[{slot:0,x:0,z:0,mode:'cover',outside:false},{slot:1,x:.4,z:.3,mode:'covered',outside:false}],
  pin:{attacker:0,defender:1,age}});

for(const rules of [38,39]){
  test(`rules ${rules}: invalid recorded pin age retains the initial cover anticipation`,()=>{
    const expected=crowdAttention(match(rules,0));
    const readExpected=fanResponse(expected,seat,.6);
    const frame={},read={};
    for(const age of [undefined,null,NaN,Infinity,-Infinity,'90']){
      const m=match(rules,age),before=structuredClone(m);
      const actual=crowdAttention(m,frame);
      assert.equal(actual.anticipation,expected.anticipation);
      assert.deepEqual(fanResponse(actual,seat,.6,read),readExpected);
      assert.deepEqual(m,before);
      assert.ok(Number.isFinite(read.anticipation));
    }
  });
  test(`rules ${rules}: a bad cover age cannot poison a subsequent valid cover frame`,()=>{
    const frame={},read={};
    for(const age of [0,90,NaN,180,undefined,12]){
      const m=match(rules,age),reference=match(rules,Number.isFinite(age)?age:0);
      const expected=fanResponse(crowdAttention(reference),seat,.6);
      const actual=fanResponse(crowdAttention(m,frame),seat,.6,read);
      assert.deepEqual(actual,expected);
      assert.ok(Number.isFinite(actual.anticipation));
    }
  });
}

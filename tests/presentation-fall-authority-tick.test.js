// tests/presentation-fall-authority-tick.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearedCollapsePlan} from '../src/fall-presentation.js';

const plan={kind:'fall',fall:true,direction:'forward',axis:.4,downDuration:63};
const state=(tick,p=plan)=>({rules:39,mode:'down',actionStartedAt:tick,
  downStrikeFall:{...p},reaction:{t:tick,collapse:p}});

for(const [label,tick] of [['missing',undefined],['null',null],['negative',-1],
  ['fractional',100.5],['unsafe',Number.MAX_SAFE_INTEGER+1],['infinite',Infinity],['string','100']]){
  test(`matching ${label} clocks cannot authorize a cleared fall`,()=>{
    assert.equal(clearedCollapsePlan(state(tick)),null);
  });
}
for(const axis of [undefined,null,Infinity,'0']){
  test(`matching nonfinite or nonnumeric axis ${String(axis)} cannot authorize a cleared fall`,()=>{
    assert.equal(clearedCollapsePlan(state(100,{...plan,axis})),null);
  });
}
test('valid authority clocks retain the exact collapse object during fractional playback',()=>{
  for(const tick of [0,1,100,Number.MAX_SAFE_INTEGER]){
    for(const direction of ['forward','backward','side']){
      const p={...plan,direction};
      assert.equal(clearedCollapsePlan({...state(tick,p),age:12.75}),p);
    }
  }
});

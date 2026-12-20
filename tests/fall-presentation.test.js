// tests/fall-presentation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearedCollapsePlan,allowsDirectionalFallback} from '../src/fall-presentation.js';
const plan={kind:'fall',fall:true,direction:'forward',axis:.4,downDuration:63};
const state={rules:39,mode:'down',actionStartedAt:100,landed:false,downStrikeFall:{...plan},reaction:{t:100,collapse:plan}};
test('only current floor-cleared falls own the directional collapse pose',()=>{
  for(const direction of ['forward','backward','side'])for(const axis of [-Math.PI,-1,0,1,Math.PI]){
    const p={...plan,direction,axis};
    const f={...state,downStrikeFall:{...p},reaction:{t:100,collapse:p}};
    assert.equal(clearedCollapsePlan(f),p);
    assert.equal(clearedCollapsePlan({...f,wake:{start:24},duration:40}),p);
    assert.equal(clearedCollapsePlan({...f,downStrikeFall:undefined}),null);
  }
});
test('blocked lanes, corner landings, stale reactions and historic states cannot activate the new pose',()=>{
  for(const patch of [{rules:38},{mode:'ready'},{landed:true},{matPlay:{}},{cornerLanding:{}},{downStrikeFall:null},{downStrikeFall:{...plan,kind:'knee'}},{downStrikeFall:{...plan,direction:'side'}},{downStrikeFall:{...plan,axis:0}},{reaction:{t:99,collapse:plan}},{reaction:{t:100}},{reaction:null}])
    assert.equal(clearedCollapsePlan({...state,...patch}),null);
});
test('settled recorded falls cannot re-enter the fallback while ordinary fallback remains available',()=>{
  for(const end of [24,28,32,36])for(let age=0;age<=40;age+=.25){
    const f={...state,age,wake:{start:24}};
    const k={strikePlan:plan,directionalEnd:end,directional:age<end?{}:null};
    assert.equal(allowsDirectionalFallback(f,k),false);
    assert.equal(allowsDirectionalFallback(f,{}),true);
    assert.equal(allowsDirectionalFallback({...f,cornerLanding:{}},{}),false);
  }
});

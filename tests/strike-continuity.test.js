// tests/strike-continuity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {comboTransitionTicks,explicitStrikeHandoff} from '../src/combo-transition.js';
const previous={mode:'attack',target:1,outside:false,tick:100,strikeKey:'P',actionInstance:7,actionPressId:11};
const next={mode:'attack',target:1,outside:false,strikeKey:'K',actionInstance:8,actionPressId:12};
const options={rules:39,previousMode:'attack',previousTarget:1,mode:'attack',target:1,kind:'K',combo:null,tick:101,windTicks:12,base:2.25,committed:true,excluded:false};
test('individually accepted same-target strikes blend even without hit-confirm combo credit',()=>{
 for(const before of ['P','K'])for(const after of ['P','K'])for(const dt of [.25,1,2,4]){
  const explicitHandoff=explicitStrikeHandoff({...previous,strikeKey:before},{...next,strikeKey:after},100+dt);
  assert.equal(explicitHandoff,true);
  for(let windTicks=1;windTicks<=60;windTicks++){
   const base=after==='P'?1.75:2.25;
   const d=comboTransitionTicks({...options,kind:after,windTicks,base,explicitHandoff});
   assert.ok(d>=base&&d<=6);
   if(d>base)assert.ok(d<=Math.floor(windTicks)-2);
  }
 }
});
test('seek, duplicate, changed surface, target or special motion cannot extend the transition',()=>{
 for(const p of [{...previous,specialMotion:true},{...previous,strikeKey:'G'},{...previous,actionPressId:null}])assert.equal(explicitStrikeHandoff(p,next,101),false);
 for(const n of [{...next,actionPressId:11},{...next,actionInstance:7},{...next,target:0},{...next,outside:true},{...next,mode:'ready'},{...next,strikeKey:'G'}])assert.equal(explicitStrikeHandoff(previous,n,101),false);
 for(const tick of [99,100,104.01,NaN])assert.equal(explicitStrikeHandoff(previous,next,tick),false);
 assert.equal(comboTransitionTicks({...options,explicitHandoff:true,excluded:true}),options.base);
 assert.equal(comboTransitionTicks({...options,explicitHandoff:false}),options.base);
});

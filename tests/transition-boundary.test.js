// tests/transition-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {comboTransitionTicks,explicitStrikeHandoff} from '../src/combo-transition.js';
const options={rules:39,previousMode:'attack',previousTarget:1,mode:'attack',target:1,kind:'K',combo:{target:1,until:120},tick:100,windTicks:12,base:2.25,committed:true,excluded:false,previousOutside:false,outside:false};
test('confirmed combo credit cannot extend a transition across an outgoing special pose or surface change',()=>{
 for(const kind of ['P','K'])for(const explicitHandoff of [false,true])for(const windTicks of [8,12,30])for(const boundary of [{previousSpecialMotion:true},{previousOutside:true},{outside:true}]){
  assert.equal(comboTransitionTicks({...options,kind,explicitHandoff,windTicks,...boundary}),options.base);
 }
});
test('normal standing strings retain the existing blend envelope',()=>{
 for(const kind of ['P','K'])for(let windTicks=1;windTicks<=60;windTicks++){
  const base=kind==='P'?1.75:2.25;
  assert.equal(comboTransitionTicks({...options,kind,windTicks,base}),Math.max(base,Math.min(kind==='P'?4.5:6,Math.floor(windTicks)-2)));
 }
});
test('explicit handoffs require distinct valid action instances',()=>{
 const before={mode:'attack',target:1,outside:false,tick:100,strikeKey:'P',actionInstance:7,actionPressId:11};
 const after={mode:'attack',target:1,outside:false,strikeKey:'K',actionInstance:8,actionPressId:12};
 assert.equal(explicitStrikeHandoff(before,after,101),true);
 for(const value of [undefined,null,NaN,Infinity,-1,1.5]){
  assert.equal(explicitStrikeHandoff({...before,actionInstance:value},after,101),false);
  assert.equal(explicitStrikeHandoff(before,{...after,actionInstance:value},101),false);
 }
});

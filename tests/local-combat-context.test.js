// tests/local-combat-context.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {localCombatEnabled,localCombatCommand,localCombatAdvice} from '../src/local-combat-context.js';
const match={version:39,phase:'live',tick:100,options:{mode:'singles'},objects:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,stamina:100,outside:false,runTicks:0};
const p={slot:1,mode:'ready',x:1.3,z:0,outside:false};
const v={ring:true,x:5,z:4};
const route=()=>true, cover=()=>false, ground=()=>true;
const ordinary={}, exhibition={gym:{openRulesCard:{mode:'singles'}}};
const dispatch=(edge,a=f,b=p,context=exhibition,m=match)=>localCombatCommand(m,a,b,edge,v,route,cover,ground,context);
const advice=(aim,a=f,b=p,context=exhibition,m=match)=>localCombatAdvice(m,a,b,aim,v,cover,ground,context);

test('ordinary and Open Rules use the same forward kick and aerial routes',()=>{
 for(const context of [ordinary,exhibition]){
  const kick=Object.freeze({act:'kick',x:1,z:0,pressId:1});
  assert.deepEqual(dispatch(kick,f,p,context),{...kick,x:0});
  for(const act of ['kick','punch']){
   const edge=Object.freeze({act,run:true,x:0,z:0,pressId:2});
   const air={...f,mode:'jump',jumpRun:true,age:8};
   assert.deepEqual(dispatch(edge,air,p,context),{...edge,act:act==='kick'?'kung':'smack'});
  }
 }
});
test('Open Rules Throw and Senton advice agrees with the actual dispatched command',()=>{
 const a={...f,mode:'grip',target:1},b={...p,mode:'held',target:0};
 assert.deepEqual(advice({},a,b),{grab:'Throw'});
 assert.equal(dispatch({act:'grapple',pressId:3},a,b).act,'throw');
 assert.equal(dispatch({act:'grapple',guard:true},a,b).act,'grapple');
 const down={...p,mode:'down',age:30};
 assert.deepEqual(advice({run:true},f,down),{jump:'Senton',queued:false});
 assert.equal(dispatch({act:'jump',run:true,pressId:4},f,down).act,'fly');
 assert.equal(dispatch({act:'jump',pressId:5},f,down).act,'jump');
 const corner={...f,x:4.6,z:3.6};
 assert.deepEqual(dispatch({act:'corner',pressId:6},corner),{act:'action',pressId:6,x:-1,z:-1});
 assert.deepEqual(dispatch({act:'corner',pressId:7},{...corner,mode:'perched'}),{act:'action',pressId:7,x:0,z:0});
});
test('rooms, replays, scripted lessons, archived rules and finished matches retain raw edges',()=>{
 const edge=Object.freeze({act:'grapple',pressId:8});
 const a={...f,mode:'grip',target:1},b={...p,mode:'held',target:0};
 for(const [context,m] of [
  [{network:{}},match],[{replay:{}},match],[{gym:{practice:true}},match],
  [{...exhibition,network:{}},match],[{...exhibition,replay:{}},match],
  [exhibition,{...match,version:38}],[exhibition,{...match,result:{winner:0}}],
  [exhibition,{...match,options:{mode:'training'}}],[exhibition,{...match,options:{mode:'tag'}}],
 ]){
  assert.equal(localCombatEnabled(m,context),false);
  assert.equal(dispatch(edge,a,b,context,m),edge);
  assert.equal(advice({},a,b,context,m),null);
 }
});

// tests/local-air-rush.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {simpleCombatInput} from '../src/simple-combat-input.js';
import {rushRoute} from '../src/breakneck.js';
const match={version:39,options:{mode:'singles'},objects:[],tick:100};
const fighter={mode:'jump',jumpRun:true,age:8,x:0,z:0,angle:Math.PI/2,slot:0,stamina:100,outside:false};
const rival={mode:'ready',slot:1,x:1.3,z:0,outside:false};
const dispatch=(edge,f=fighter,p=rival,m=match)=>simpleCombatInput(m,f,p,edge,undefined,rushRoute);
for(const [act,translated,route] of [['kick','kung','switchback_kick'],['punch','smack','thunder_high_punch']]){
 test(`centered running ${act} retains its edge and selects a real rush route`,()=>{
   const edge=Object.freeze({act,run:true,x:0,z:0,pressId:17});
   const cmd=dispatch(edge);
   assert.deepEqual(cmd,{...edge,act:translated});
   assert.equal(rushRoute(match,fighter,rival,cmd),route);
 });
 test(`directional running ${act} still works`,()=>{
   const edge={act,run:true,x:1,z:0,pressId:18};
   assert.equal(dispatch(edge).act,translated);
   const released={...edge,run:false};
   assert.equal(dispatch(released).act,translated);
   assert.equal(dispatch(released).pressId,edge.pressId);
 });
 test(`ordinary ${act} survives unavailable or ambiguous rush contexts`,()=>{
   const edge={act,run:true,x:0,z:0,pressId:19};
   for(const [cmd,f,p,m] of [
      [{...edge,run:false},{...fighter,jumpRun:false},rival,match],
      [{...edge,guard:true},fighter,rival,match],
      [{...edge,x:-1},fighter,rival,match],
      [{...edge,z:1},fighter,rival,match],
      [{...edge,x:.35},fighter,rival,match],
      [edge,{...fighter,angle:-Math.PI/2},rival,match],
      [edge,{...fighter,jumpRun:false},rival,match],
      [edge,{...fighter,age:29},rival,match],
      [edge,{...fighter,stamina:0},rival,match],
      [edge,fighter,{...rival,outside:true},match],
      [edge,fighter,{...rival,mode:'down'},match],
      [edge,fighter,{...rival,x:2.2},match],
      [edge,fighter,{...rival,x:.6},match],
      [edge,fighter,rival,{...match,version:38}],
      [edge,fighter,rival,{...match,options:{mode:'training'}}],
   ])assert.equal(dispatch(cmd,f,p,m),cmd);
 });
}

// tests/air-handoff.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordJumpHandoff,airHandoffHeight} from '../src/air-handoff.js';
const fixture=(height,age)=>({start:height*4*(age/34)*(1-age/34),jumpHandoff:recordJumpHandoff({mode:'jump',age,duration:34,jumpMotion:{height}})});
test('every tuned handoff starts at the recorded jump envelope and lands on its authored endpoint',()=>{
 for(let h=35;h<=145;h+=5)for(let age=0;age<34;age++)for(const catching of [false,true]){
  const f=fixture(h/100,age),wind=13,end=43,lift=.44,land=catching?wind:end-6;
  assert.equal(airHandoffHeight(f,0,wind,end,lift,catching),f.start);
  assert.equal(airHandoffHeight(f,land,wind,end,lift,catching),0);
  let previous=f.start;
  for(let i=1;i<=land*10;i++){
   const y=airHandoffHeight(f,i/10,wind,end,lift,catching);
   assert.ok(Number.isFinite(y)&&y>=0&&y<=Math.max(h/100,lift)+1e-12);
   if(age>=17)assert.ok(y<=previous+1e-12);
   assert.ok(Math.abs(y-previous)<.06);previous=y;
  }
 }
});
test('ascending handoffs can rise; descending catches and strikes never relaunch',()=>{
 const rising=fixture(1.02,8),falling=fixture(1.02,22);
 for(const catching of [false,true]){
  assert.ok(airHandoffHeight(rising,1,13,43,.44,catching)>rising.start);
  assert.ok(airHandoffHeight(falling,1,13,43,.44,catching)<falling.start);
 }
 assert.equal(recordJumpHandoff({mode:'ready'}),null);
 assert.equal(recordJumpHandoff({mode:'jump',age:34,duration:34,jumpMotion:{height:1}}),null);
 assert.equal(airHandoffHeight({start:.4},1,13,43,.44),null);
 assert.equal(airHandoffHeight({...falling,start:9},1,13,43,.44),null);
});

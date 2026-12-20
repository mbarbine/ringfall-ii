// tests/weave-support.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {easeInOut} from '../src/rhythm.js';
import {weaveStep,weaveReturnSource,weaveReturnEligible} from '../src/weave-support.js';
const fighter={mode:'dodge',age:5,duration:15,guardContact:{weave:true,side:1,attacker:1,angle:0,impact:100,evaded:true}};
test('mirrored weave matches actual root displacement and keeps a support boot down',()=>{
 for(let h=0;h<360;h++)for(const side of [-1,1]){
  const a=h*Math.PI/180,f={...fighter,guardContact:{...fighter.guardContact,side,angle:a}};
  for(let i=0;i<=90;i++){
   const t=i/90,tick=100+i/10,first=weaveStep(f,tick,side),second=weaveStep(f,tick,-side);
   assert.ok(!(first.swing&&second.swing));
   for(const s of [first,second]){assert.ok(Math.hypot(s.x,s.z)<=.43+1e-12);assert.ok(s.y>=0&&s.y<=.06);}
   const support=i<=45?second:first;
   const projected=.43*side*easeInOut(t)+support.x*Math.cos(a)-support.z*Math.sin(a);
   assert.ok(Math.abs(projected-(i<=45?0:.43*side))<1e-12);
   if(i===0||i===90)for(const s of [first,second])assert.equal(Math.hypot(s.x,s.y,s.z),0);
  }
 }
});
test('anticipation stays grounded and invalid or interrupted defense cannot own the feet',()=>{
 const s=weaveStep(fighter,95,1);assert.equal(Math.hypot(s.x,s.y,s.z),0);assert.equal(s.swing,false);
 for(const p of [{mode:'ready'},{eliminated:true},{launch:true},{age:16},{guardContact:null},{guardContact:{...fighter.guardContact,side:0}},{guardContact:{...fighter.guardContact,angle:NaN}}])assert.equal(weaveStep({...fighter,...p},104,1),null);
 for(const t of [93,111,NaN])assert.equal(weaveStep(fighter,t,1),null);
 assert.equal(weaveStep(fighter,104,0),null);
});
test('only a confirmed late weave can lend support to its own counterattack',()=>{
 assert.equal(weaveReturnSource(fighter,104),null);assert.equal(weaveReturnSource(fighter,105),1);
 assert.equal(weaveReturnSource({...fighter,guardContact:{...fighter.guardContact,evaded:false}},108),null);
 const prev={mode:'dodge',weaveAttacker:1},next={mode:'attack',target:1,returning:'weave'};
 assert.ok(weaveReturnEligible(prev,next));
 for(const p of [{target:0},{mode:'throw'},{returning:true},{returning:false}])assert.equal(weaveReturnEligible(prev,{...next,...p}),false);
 assert.equal(weaveReturnEligible({...prev,weaveAttacker:null},next),false);
});
import {keepStrikeSupport} from '../src/strike-handoff.js';
import {seedSupportFoot} from '../src/support-handoff.js';
test('real strike support helpers carry only a fresh bounded weave return sample',()=>{
 const previous={mode:'dodge',weaveAttacker:1,grounded:true,actionInstance:3,tick:20,outside:false};
 const next={mode:'attack',returning:'weave',target:1,actionInstance:5,outside:false};
 const v=(x=0)=>({x,y:.1,z:0,copy(p){Object.assign(this,{x:p.x,y:p.y,z:p.z});return this;}});
 const foot=x=>({leg:{tipPosition:v(x)},anchor:v(),takeoff:v(),placed:v()});
 const ctx={rules:39,newStep:true,discontinuity:false,previous,next,tick:21,solvedTick:20};
 assert.ok(keepStrikeSupport(previous,next,21,true));assert.equal(keepStrikeSupport(previous,next,25,true),false);
 assert.equal(keepStrikeSupport(previous,next,21,false),false);
 for(let i=0;i<=1000;i++)assert.equal(seedSupportFoot(foot(i/1000),v(),ctx),i<=450);
 for(const patch of [{solvedTick:19},{discontinuity:true},{next:{...next,target:0}},{next:{...next,returning:false}},{next:{...next,outside:true}}])assert.equal(seedSupportFoot(foot(.2),v(),{...ctx,...patch}),false);
});

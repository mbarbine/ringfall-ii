// tests/gameplay-impact-clock-invalid.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactPaintGate,impactPaintDeadline,impactCredit,combatCredit,maximumCombatCredit,movingStrikePaint} from '../src/combat-clock.js';
const match={version:39,phase:'live',tick:301,players:[{mode:'attack',strikeKey:'K',age:1}]};
const pending=(at=1000,strikePose=false)=>({game:match,tick:match.tick,at,strikePose});

test('invalid ordinary latch timestamps cannot hold timer service indefinitely',()=>{
 for(const [at,now] of [[NaN,1100],[undefined,1100],[1000,NaN],[1000,Infinity],[1000,-Infinity],['1000',1001],[1000,'1001'],[null,1001],[1000,null],[1000,1001n],[Symbol('clock'),1001],[-Number.MAX_VALUE,Number.MAX_VALUE]]){
  for(const realTime of [true,false])assert.equal(impactPaintGate({...pending(),at},match,false,now,false,realTime),'clear',`at=${String(at)} now=${String(now)} realTime=${realTime}`);
 }
});
test('invalid strike latch expires on timer but still allows its current draw',()=>{
 for(const [at,now] of [[NaN,1001],[1000,NaN],[1000,-Infinity],['1000',1001],[1000,'1001'],[1000,1001n],[Symbol('clock'),1001]]){
  for(const realTime of [true,false]){
   const p=pending(at,true);
   assert.equal(impactPaintGate(p,match,false,now,false,realTime),'clear');
   assert.equal(impactPaintGate(p,match,false,now,false,realTime,true),'wait');
  }
 }
});
test('invalid impact credit never poisons subsequent catch-up accounting',()=>{
 for(const credit of [NaN,undefined,Infinity,-Infinity,'0.1',null,1n,Symbol('credit')])for(const realTime of [true,false]){
  const bounded=impactCredit(credit,realTime);
  assert.equal(bounded,0);
  assert.equal(combatCredit(bounded,1000/60,1),1/60);
 }
});
test('valid timing preserves responsive deadline and cinematic draw semantics',()=>{
 const p=pending();
 assert.equal(impactPaintGate(p,match,false,1000+impactPaintDeadline-1,false,true),'wait');
 assert.equal(impactPaintGate(p,match,false,1000+impactPaintDeadline,false,true),'clear');
 assert.equal(impactPaintGate(p,match,false,1200,false,false),'wait');
 assert.equal(impactPaintGate(p,match,false,1200,true,false),'clear');
 // An earlier rAF timestamp may legitimately follow a timer callback.
 assert.equal(impactPaintGate(p,match,false,999,false,true,true),'wait');
 const strike=pending(1000,true);
 assert.equal(impactPaintGate(strike,match,false,1200,false,true),'clear');
 assert.equal(impactPaintGate(strike,match,false,1200,false,true,true),'wait');
});
test('identity and room authority bypass stale draw latches',()=>{
 const p=pending(NaN,true);
 assert.equal(impactPaintGate(p,match,true,NaN,false,true,true),'clear');
 assert.equal(impactPaintGate(p,{...match},false,NaN,false,true,true),'clear');
 assert.equal(impactPaintGate({...p,tick:300},match,false,NaN,false,true,true),'clear');
});
test('finite credit and genuine strike paint retain original behavior',()=>{
 assert.equal(impactCredit(.09,true),.09);
 assert.equal(impactCredit(9,true),maximumCombatCredit);
 assert.equal(impactCredit(.09,false),.95/60);
 assert.equal(impactCredit(-1,true),0);
 const pose=movingStrikePaint(match,false,false,1200,false,0,1/60);
 assert.deepEqual(pose,{resetInterpolation:true,hold:{game:match,tick:301,at:1200,strikePose:true}});
 assert.equal(movingStrikePaint(match,false,true,1200,false,0,1/60),null);
});

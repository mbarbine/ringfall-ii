// tests/grip-movement-polish.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {controlledHeading,gripSlamOption,rearTurnActive} from '../src/grip-movement-polish.js';
test('controlled pivots follow the shortest arc with no overshoot or instant reversal',()=>{
 for(const speed of [0,3,6])for(const traction of [.74,1,1.16])for(let i=0;i<360;i++){
  let heading=i*Math.PI/180;const target=heading+Math.PI*.99;
  for(let j=0;j<150;j++){
   const next=controlledHeading(heading,target,speed,traction);
   assert.ok(next>=heading-1e-12&&next<=target+1e-12);
   assert.ok(next-heading<=(10-5*speed/6)*traction/60+1e-12);heading=next;
  }
  assert.ok(Math.abs(heading-target)<1e-9);
 }
 const x=controlledHeading(Math.PI-.01,-Math.PI+.01,4,1);assert.ok(x>Math.PI);
 assert.equal(controlledHeading(1,NaN,2,1),1);
});
test('front grip offers a named real slam on either seat, and low stamina disables it',()=>{
 for(const slot of [0,1]){
  const m={version:39,phase:'live'},f={slot,mode:'grip',target:1-slot,outside:false,stamina:30},p={slot:1-slot,mode:'held',target:slot,outside:false};
  const payable=(_m,f,cmd)=>{assert.equal(cmd.act,'slam');assert.equal(cmd.guard,false);return f.stamina>=15?'drop':null;};
  const moves={drop:{displayName:'Crater Drop'}};
  const o=gripSlamOption(m,f,p,payable,moves);assert.equal(o.name,'Slam · Crater Drop');assert.equal(o.enabled,true);
  assert.equal(gripSlamOption(m,{...f,stamina:2},p,payable,moves).enabled,false);
  for(const patch of [{mode:'ready'},{rear:true},{outside:true},{target:3},{eliminated:true}])assert.equal(gripSlamOption(m,{...f,...patch},p,payable,moves),null);
  assert.equal(gripSlamOption({...m,lock:{}},f,p,payable,moves),null);
  assert.equal(gripSlamOption(m,f,{...p,target:3},payable,moves),null);
 }
});
test('rear turn owns roots only during the authored nineteen ticks',()=>{
 for(const age of [0,1,18,19])assert.equal(rearTurnActive({age,turnStart:{}},39),true);
 for(const age of [20,21,85,240,NaN,-1])assert.equal(rearTurnActive({age,turnStart:{}},39),false);
 assert.equal(rearTurnActive({age:10},39),false);
 assert.equal(rearTurnActive({age:240,turnStart:{}},38),true);
});

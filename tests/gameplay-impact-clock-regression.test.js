// tests/gameplay-impact-clock-regression.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactPaintGate,impactPaintDeadline} from '../src/combat-clock.js';
const match={version:39,phase:'live',tick:301};
for(const strikePose of [false,true])for(const realTime of [false,true]){
 const gate=(at,now,singleStep,painting=false)=>impactPaintGate({game:match,tick:301,at,strikePose},match,false,now,singleStep,realTime,painting);
 test(`future latch releases timer: strike=${strikePose} responsive=${realTime}`,()=>{
  // An inconsistent timestamp must not retain a five-second timer-only stall.
  for(const singleStep of [false,true])for(const now of [1000,1016,5999])
   assert.equal(gate(6000,now,singleStep),'clear');
 });
 test(`earlier rAF still paints: strike=${strikePose} responsive=${realTime}`,()=>{
  assert.equal(gate(1000,999,false,true),'wait');
 });
 test(`valid timer waits before deadline: strike=${strikePose} responsive=${realTime}`,()=>{
  assert.equal(gate(1000,1000,false),'wait');
  assert.equal(gate(1000,1000+impactPaintDeadline-1,true),'wait');
  assert.equal(gate(1000,1000+impactPaintDeadline,true),'clear');
 });
}

// tests/corner-interruption.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {beginCornerInterruption,cornerDismountActive,cornerDismountPlant,cornerInterruptionHeight} from '../src/corner-dismount.js';
import {cornerClimb} from '../src/paired-motion.js';
const state=(age,side=1,duration=14)=>({mode:'stun',outside:false,actionInstance:8,actionStartedAt:100,duration,reaction:{t:100,side},actionTransitions:[{mode:'perched',instance:7,tick:100-age,actionStartedAt:100-age},{mode:'stun',instance:8,tick:100,actionStartedAt:100}]});
test('confirmed interrupted climbs reconstruct the same descent from history and live samples',()=>{
 for(const age of [4,8,12,16,20,60])for(const side of [-1,1]){
  const f=state(age,side),previous={mode:'perched',age:age-1,tick:99};
  const r=beginCornerInterruption(null,f,100,1);
  assert.ok(r);assert.equal(r.height,cornerClimb(age).height);assert.equal(r.lead,-side);
  assert.deepEqual(r,beginCornerInterruption(previous,{...f,actionTransitions:[]},100,1));
  assert.deepEqual(r,beginCornerInterruption(previous,f,100,1));
  assert.deepEqual(r,beginCornerInterruption(null,f,101,1));
 }
});
test('interrupted descent stays within the actual stun duration and transfers support smoothly',()=>{
 for(const age of [4,8,12,20])for(const duration of [3,8,14,21])for(const side of [-1,1]){
  const f=state(age,side,duration),r=beginCornerInterruption(null,f,100,1);
  assert.ok(r.duration<=duration);let y=r.height;
  for(let i=0;i<=200;i++){
   const t=100+r.duration*i/200,next=cornerInterruptionHeight(r,t,-.04);
   assert.ok(next<=y+1e-12&&next>=-.04-1e-12);y=next;
   assert.ok(cornerDismountPlant(r,t,r.lead)>=cornerDismountPlant(r,t,-r.lead));
  }
  assert.ok(Math.abs(y+.04)<1e-12);assert.equal(cornerDismountActive(r,f,100+r.duration),false);
  assert.equal(beginCornerInterruption(null,f,100+r.duration,1),null);
 }
});
test('no invented interruption, stale reaction, unrelated prior state or overlapping solver ownership',()=>{
 const f=state(20),r=beginCornerInterruption(null,f,100,1);
 for(const patch of [{mode:'down'},{mode:'ready'},{mode:'attack'},{mode:'thrown'},{wire:{}},{guard:true},{outside:true},{eliminated:true},{reaction:{t:99}},{actionStartedAt:99},{actionInstance:9}]){
  const g={...f,...patch};assert.equal(beginCornerInterruption(null,g,100,1),null);assert.equal(cornerDismountActive(r,g,100),false);
 }
 assert.equal(beginCornerInterruption(null,{...f,actionTransitions:[{mode:'ready',instance:7,tick:80},f.actionTransitions[1]]},100,1),null);
 assert.equal(beginCornerInterruption(null,{...f,actionTransitions:[]},100,1),null);
 assert.equal(beginCornerInterruption(null,f,99,1),null);
 assert.equal(beginCornerInterruption(null,state(0),100,1),null);
});

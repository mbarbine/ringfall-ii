// tests/interception.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {relativeMovement,rushInterception,allowRushInterception} from '../src/interception.js';
import {simpleCombatInput,simpleCombatControlAdvice} from '../src/simple-combat-input.js';
import {rushBook,rushRoute} from '../src/breakneck.js';
const m={version:39,tick:100,phase:'live',options:{mode:'singles'},objects:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,outside:false,stamina:100,hype:0,age:8,runTicks:12,vx:4,vz:0,speed:4};
const p={slot:1,mode:'ready',x:1.3,z:0,outside:false,vx:0,vz:0};
const v={ring:true,x:5.75,z:4.25};
const edge=Object.freeze({act:'kick',x:1,z:0,run:true,pressId:19});
const send=(a,b,raw=edge)=>simpleCombatInput(m,a,b,raw,v,rushRoute);

test('relative motion distinguishes mutual closing, retreat and transverse travel',()=>{
  assert.deepEqual(relativeMovement(f,{...p,vx:-2,vz:3}),{gap:1.3,closing:6,targetClosing:2,lateral:3});
  assert.equal(relativeMovement(f,{...p,vx:5}).closing,-1);
  assert.equal(relativeMovement(f,{...p,vx:undefined}),null);
});
test('fixed-line interception gates only assisted attacks, with no homing or rewritten direction',()=>{
  const still=rushInterception(f,p,'stampede_kick',v);
  assert.equal(still.status,'plausible');assert.equal(still.contactTick,14);
  for(const b of [{...p,vx:5},{...p,vz:5},{...p,vx:-6}]){
    assert.equal(rushInterception(f,b,'stampede_kick',v).status,'unlikely');
    assert.equal(send(f,b),edge);
    const direct={...edge,act:'kung'};assert.equal(send(f,b,direct),direct);
    assert.equal(simpleCombatControlAdvice(m,f,b,edge,v,undefined,undefined,rushRoute)?.kick,undefined);
  }
  assert.equal(send(f,p).act,'kung');
  assert.equal(send(f,p).pressId,edge.pressId);
});
test('a closing opponent allows earlier commitment only inside the original travel budget',()=>{
  const distant={...p,x:2.4,vx:-3};
  const forecast=rushInterception(f,distant,'stampede_kick',v);
  assert.equal(forecast.status,'plausible');assert.ok(forecast.targetClosing>0);
  assert.equal(send(f,distant).act,'kung');
  for(const b of [{...distant,vx:0},{...distant,vx:3},{...distant,x:2.61},{...distant,vx:undefined}])assert.equal(send(f,b),edge);
});
test('untrusted motion, wall crossing and non-ready targets do not produce confident extrapolation',()=>{
  for(const b of [{...p,vx:NaN},{...p,vx:8},{...p,mode:'stun'},{...p,wire:{}},{...p,outside:true}])assert.equal(rushInterception(f,b,'stampede_kick',v),null);
  assert.equal(rushInterception({...f,x:4}, {...p,x:5.5,vx:4},'stampede_kick',v),null);
  assert.equal(allowRushInterception(f,{...p,vx:undefined},'stampede_kick',v,1.3,.85),true);
});
test('every authored rush profile remains deterministic under mirrored and rotated trajectories',()=>{
  let count=0;
  for(const id of Object.keys(rushBook))for(const gap of [.7,1.3,2.1,2.4,2.6])for(const radial of [-5,-2,0,2,5])for(const side of [-4,0,4]){
    const a=Object.freeze({...f}),b=Object.freeze({...p,x:gap,vx:radial,vz:side});
    const e=rushInterception(a,b,id);
    const mirror=rushInterception({...a,x:-a.x,z:-a.z},{...b,x:-b.x,z:-b.z,vx:-radial,vz:-side},id);
    const rotate=rushInterception({...a,x:0,z:0},{...b,x:0,z:gap,vx:-side,vz:radial},id);
    assert.deepEqual(e,mirror);assert.deepEqual(e,rotate);
    assert.deepEqual(e,rushInterception(a,b,id));
    assert.ok(Number.isFinite(e.bestGap)&&Number.isFinite(e.bestLateral));
    assert.ok(['plausible','uncertain','unlikely'].includes(e.status));count++;
  }
  assert.equal(count,1500);
});

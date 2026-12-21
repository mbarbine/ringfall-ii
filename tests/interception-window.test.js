// tests/interception-window.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {rushInterception,allowRushInterception} from '../src/interception.js';
import {simpleCombatInput,simpleCombatControlAdvice} from '../src/simple-combat-input.js';
import {rushBook,rushRoute} from '../src/breakneck.js';
const m={version:39,tick:100,phase:'live',options:{mode:'singles'},objects:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,outside:false,stamina:100,hype:0,age:8,runTicks:12,vx:4,vz:0,speed:4};
const p={slot:1,mode:'ready',x:2.4,z:0,outside:false,vx:0,vz:0};
const v={ring:true,x:5.75,z:4.25};
const edge=Object.freeze({act:'kick',x:1,z:0,run:true,pressId:20});
const send=(a,b,raw=edge)=>simpleCombatInput(m,a,b,raw,v,rushRoute);

test('earlier commitment rejects a one-tick interception without suppressing the ordinary strike',()=>{
  const narrow={...p,vx:-3.6};
  const estimate=rushInterception(f,narrow,'stampede_kick',v);
  assert.equal(estimate.contactTicks,1);
  assert.equal(estimate.firstContactTick,14);assert.equal(estimate.lastContactTick,14);
  assert.equal(send(f,narrow),edge);
  const broad={...p,vx:-3};
  assert.ok(rushInterception(f,broad,'stampede_kick',v).contactTicks>=2);
  assert.equal(send(f,broad).act,'kung');
  const explicit={...edge,act:'kung'};assert.equal(send(f,narrow,explicit),explicit);
  assert.deepEqual(simpleCombatControlAdvice(m,f,narrow,edge,v,undefined,undefined,rushRoute),{punch:rushBook.ridge_high_punch[0]});
});
test('long stationary recovery offers an earlier intercept without changing the original attack',()=>{
  for(const mode of ['stun','taunt']){
    const target={...p,mode,duration:40,age:10};
    const estimate=rushInterception(f,target,'stampede_kick',v);
    assert.equal(estimate.recoveryTicks,30);assert.equal(estimate.contactTicks,5);
    assert.equal(send(f,target).act,'kung');assert.equal(send(f,target).pressId,edge.pressId);
    assert.equal(simpleCombatControlAdvice(m,f,target,edge,v,undefined,undefined,rushRoute).kick,rushBook.stampede_kick[0]);
    for(const b of [{...target,age:22},{...target,vx:.3},{...target,bait:{}},{...target,wake:{}},{...target,returning:true},{...target,guard:true},{...target,whip:{}},{...target,launch:{}},{...target,spillLanding:{}}]){
      assert.equal(rushInterception(f,b,'stampede_kick',v),null);
      assert.equal(send(f,b),edge);
    }
    assert.equal(send(f,{...target,x:2.6}),edge,'recovery cannot grant extra reach');
  }
});
test('all authored rushes use their own recovery deadlines, in both directions',()=>{
  let count=0;
  for(const [id,row] of Object.entries(rushBook))for(const mode of ['stun','taunt'])for(const sign of [-1,1])for(const extra of [-1,0,1,10])for(const gap of [1.3,2.2,2.6]){
    const wind=row[2],duration=wind+6+extra;
    const a=Object.freeze({...f,angle:sign*Math.PI/2,vx:sign*4});
    const b=Object.freeze({...p,mode,x:sign*gap,duration,age:0});
    const estimate=rushInterception(a,b,id,v);
    if(extra<0){assert.equal(estimate,null);if(gap>2.1)assert.equal(allowRushInterception(a,b,id,v,gap,.85),false);}
    else{
      assert.equal(estimate.recoveryTicks,duration);
      assert.equal(estimate.contactTick,wind);
      assert.ok([0,5].includes(estimate.contactTicks));
      if(estimate.contactTicks===5){assert.equal(estimate.firstContactTick,wind);assert.equal(estimate.lastContactTick,wind+4);}
      if(gap>2.1)assert.equal(allowRushInterception(a,b,id,v,gap,.85),estimate.contactTicks>=2);
    }
    count++;
  }
  assert.equal(count,960);
});

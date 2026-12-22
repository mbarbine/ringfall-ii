// tests/rigid-ragdoll.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {rigidLink,integrateBody} from '../src/rigid-solver.js';
import {fitBodies} from '../src/rigid-ragdoll.js';
import {impactSurface} from '../src/material-impact.js';
import {poseCard} from '../src/ensemble.js';
import {freePolicy} from '../src/support-map.js';
import {physicsTake} from '../tools/physics-sequence.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';

const material=impactSurface('canvas');
const at=(x,y=1,z=0)=>new Vector3(x,y,z);
const limb=()=>rigidLink('arm',at(0),at(.3),.08,10);

test('rotating links conserve the joint, hit the floor and settle under gravity',()=>{
  const a=limb(),b=rigidLink('hand',at(.3),at(.6),.065,8,a,{cone:.54,min:-.2,max:.2});
  a.spin.z=5;b.velocity.y=1;
  const options={material,drive:0};
  integrateBody([a,b],.15,options);
  assert.ok(a.center.y<1&&b.center.y>1&&a.q.angleTo(b.q)>.15);
  const {contacts}=integrateBody([a,b],.74,options);
  assert.ok(contacts>0&&a.center.y<.14);
  assert.ok(b.origin.clone().applyQuaternion(b.q).add(b.center)
    .distanceTo(b.arm.clone().applyQuaternion(a.q).add(a.center))<.002);
  assert.ok(a.q.angleTo(b.q)<.58);
  for(const body of [a,b]){
    const y=body.axis.clone().applyQuaternion(body.q).y;
    assert.ok(body.center.y-Math.abs(y)*body.half>=body.radius-.002);
    assert.ok(Math.abs(body.q.length()-1)<1e-8);
  }
});
test('independent non-adjacent capsules separate and friction dissipates sliding',()=>{
  const a=limb(),b=rigidLink('other',at(.15,.95,-.12),at(.15,.95,.12),.06,7);
  const {self}=integrateBody([a,b],1/120,{gravity:0,material,drive:0});
  assert.ok(self>0&&a.center.y-b.center.y>.13);
  const foot=limb();foot.center.y=.081;foot.velocity.set(2,-2,0);
  integrateBody([foot],1/60,{material,drive:0});
  assert.ok(foot.velocity.x<1.7);
});
test('a fractional seek reproduces the same rigid solution',()=>{
  function run(){
    const a=limb();a.spin.x=4;a.spin.z=7;
    integrateBody([a],.12345,{material});return a;
  }
  assert.deepEqual(run(),run());
});
for(const slot of [0,1])test('fitted release, impact, ground, recovery and replay hand-off · '+slot,async()=>{
  const {s}=physicsTake('slam',slot),ids=s.m.options.ids,t=s.m.events.find(e=>e.type==='throw').t;
  await preload(ids);
  const actors=ids.map(fittedActor),receiver=actors[1-slot];receiver.qualification={};
  try{
    const frames=[t-8,t,t+5,t+16,t+35,t+68];
    for(const tick of frames){
      const m=s.frames[tick-1],before=structuredClone(m);
      poseCard(actors,m);
      const r=receiver.qualification.rigid;
      if(tick===t||tick===t+68)assert.ok(!r);
      else{
        assert.equal(r.bodies,16);
        assert.equal(r.air,tick<t);
        if(tick>=t+16)assert.ok(r.contacts>0);
      }
      const bodies=fitBodies(receiver);
      assert.ok(Math.abs(bodies.reduce((sum,b)=>sum+b.mass,0)-receiver.mass)<1e-5);
      for(const b of bodies){
        assert.ok(b.center.toArray().every(Number.isFinite)&&b.axis.length()>.99,b.key);
        if(tick>t&&r)assert.ok(b.center.y-Math.abs(b.axis.y)*b.half>=b.radius-.001,b.key);
      }
      assert.deepEqual(m,before);
    }
    const frame=s.frames[t+13];
    poseCard(actors,frame,true,true);
    assert.equal(receiver.qualification.rigid,undefined);
    poseCard(actors,{...frame,options:{...frame.options,traversal:freePolicy}});
    assert.equal(receiver.qualification.rigid,undefined);
    for(const actor of actors)actor.lightRig=true;
    poseCard(actors,frame);
    assert.equal(receiver.qualification.rigid.bodies,16);
  }finally{actors.forEach(a=>a.release());}
});

test('all roster rigs fit sixteen dynamic bodies and recover from throw contact',async()=>{
  const {roster}=await import('../src/league.js');
  const {slamTake}=await import('../tools/climb-sequence.mjs');
  const {physics}=await import('../tools/physics-sequence.mjs');
  for(const {id} of roster){
    const ids=[id==='chad'?'dale':'chad',id];
    const s=slamTake(0,{2:'slam'},{...physics,ids});
    const hit=s.m.events.find(e=>e.type==='throw');
    assert.ok(hit,id);
    await preload(ids);
    const actors=ids.map(fittedActor);
    actors[1].qualification={};
    try{
      for(const age of [4,14,32]){
        const m=s.frames[hit.t+age-1];
        poseCard(actors,m);
        const a=actors[1];
        assert.equal(a.qualification.rigid?.bodies,16,id);
        for(const link of fitBodies(a)){
          const floor=link.center.y-Math.abs(link.axis.y)*link.half-link.radius;
          assert.ok(floor>=-.001&&link.axis.length()>.99,id+' '+link.key+' '+floor);
        }
      }
    }finally{actors.forEach(a=>a.release());}
  }
});

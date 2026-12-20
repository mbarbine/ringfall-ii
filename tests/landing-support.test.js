// tests/landing-support.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {landingSupport} from '../src/landing-support.js';
import {runningSupport,keepStrikeSupport} from '../src/strike-handoff.js';
import {seedSupportFoot} from '../src/support-handoff.js';
const fighter={mode:'ready',angle:0,landingMotion:{t:100,load:.8,traction:1,vx:0,vz:5}};
test('both landing boots acquire support, then lead and trail resume gait in sequence',()=>{
 for(const lead of [-1,1])for(const traction of [.74,1,1.16])for(let i=0;i<360;i++){
  const a=i*Math.PI/180,f={...fighter,angle:a,landingMotion:{...fighter.landingMotion,traction,vx:5*Math.sin(a),vz:5*Math.cos(a)}};
  let prior=[0,0];
  for(let n=0;n<120;n++){
   const t=100+n/10,front=landingSupport(f,t,lead,lead),rear=landingSupport(f,t,-lead,lead);
   assert.ok(front.gait>=rear.gait-1e-12);assert.ok(front.gait>=prior[0]&&rear.gait>=prior[1]);
   assert.ok(Math.hypot(front.x,front.z)<=.26);assert.ok(Math.hypot(rear.x,rear.z)<=.26);
   if(n===0){assert.equal(front.gait,0);assert.equal(rear.gait,0);assert.ok(front.x*Math.sin(a)+front.z*Math.cos(a)>0);}
   prior=[front.gait,rear.gait];
  }
  assert.ok(prior[0]>.999&&prior[1]>.999);assert.equal(landingSupport(f,112,lead,lead),null);
 }
});
test('landing support is deterministic, finite and relinquishes ownership on interruption',()=>{
 const expected=landingSupport(fighter,104,1,1);
 landingSupport(fighter,110,1,1);assert.deepEqual(landingSupport(fighter,104,1,1),expected);
 for(const patch of [{mode:'attack'},{mode:'stun'},{launch:true},{exploring:true},{salute:true},{angle:NaN},{landingMotion:null}])assert.equal(landingSupport({...fighter,...patch},104,1,1),null);
 for(const t of [99,112,NaN])assert.equal(landingSupport(fighter,t,1,1),null);
 const stationary={...fighter,landingMotion:{t:100,load:.8,traction:1}};
 assert.equal(landingSupport(stationary,100,1,1).z,0);
});
const vector=(x,y,z)=>({x,y,z,copy(p){Object.assign(this,{x:p.x,y:p.y,z:p.z});return this;}});
const ideal=vector(0,.1,0),foot=()=>({leg:{tipPosition:vector(.3,.15,.2)},anchor:vector(0,0,0),takeoff:vector(0,0,0),placed:vector(0,0,0)});
const previous={mode:'ready',tick:20,actionInstance:3,target:null,outside:false,grounded:true,runningSupport:true};
const next={mode:'attack',target:1,actionInstance:4,outside:false};
const context={rules:39,newStep:true,discontinuity:false,previous,next,tick:21,solvedTick:20};
test('only a fresh valid running support sample can carry into a standing attack',()=>{
 const ready={mode:'ready',speed:4,gaitPhase:.5};assert.ok(runningSupport(ready,20));
 for(const patch of [{speed:2},{guard:true},{launch:true},{landingMotion:{}},{kineticBrake:{}},{reaction:{t:19}},{mode:'jump'},{gaitPhase:NaN}])assert.equal(runningSupport({...ready,...patch},20),false);
 assert.ok(keepStrikeSupport(previous,next,21,true));assert.equal(keepStrikeSupport(previous,next,25,true),false);
 assert.equal(keepStrikeSupport(previous,{...next,outside:true},21,true),false);assert.equal(keepStrikeSupport(previous,next,21,false),false);
 const f=foot();assert.ok(seedSupportFoot(f,ideal,context));assert.equal(f.placed.x,.3);
 for(const patch of [{solvedTick:19},{tick:25},{rules:38},{discontinuity:true},{next:{...next,mode:'jump'}},{next:{...next,outside:true}}])assert.equal(seedSupportFoot(foot(),ideal,{...context,...patch}),false);
 const distant=foot();distant.leg.tipPosition.x=1.2;assert.equal(seedSupportFoot(distant,ideal,context),false);assert.equal(distant.placed.x,0);
});

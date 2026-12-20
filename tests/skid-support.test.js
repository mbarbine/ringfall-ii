// tests/skid-support.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {skiddingSupport,keepStrikeSupport} from '../src/strike-handoff.js';
import {seedSupportFoot} from '../src/support-handoff.js';
import {createFootSlideAudit} from '../src/foot-slide-audit.js';
const ready={mode:'ready',kineticBrake:{t:10},speed:2};
const previous={mode:'ready',tick:20,actionInstance:3,target:null,outside:false,grounded:true,skidSupport:true};
const next={mode:'attack',target:1,actionInstance:4,outside:false};
const vector=(x,y,z)=>({x,y,z,copy(p){Object.assign(this,{x:p.x,y:p.y,z:p.z});return this;}});
const ideal=vector(0,.1,0),foot=x=>({leg:{tipPosition:vector(x,.1,0)},anchor:vector(0,0,0),takeoff:vector(0,0,0),placed:vector(0,0,0)});
const context={rules:39,newStep:true,discontinuity:false,previous,next,tick:21,solvedTick:20};
test('only an actual braking pose may seed a nearby standing strike',()=>{
 assert.equal(skiddingSupport(ready,{weight:.5}),true);
 for(const patch of [{guard:true},{launch:true},{exploring:true},{salute:true},{landingMotion:{}},{mode:'jump'},{kineticBrake:null}])assert.equal(skiddingSupport({...ready,...patch},{weight:.5}),false);
 for(const pose of [null,{weight:NaN},{weight:.149}])assert.equal(skiddingSupport(ready,pose),false);
 assert.ok(keepStrikeSupport(previous,next,21,true));assert.equal(keepStrikeSupport(previous,next,25,true),false);
 for(let i=0;i<=1000;i++){const f=foot(i/1000);assert.equal(seedSupportFoot(f,ideal,context),i<=450);}
 for(const patch of [{solvedTick:19},{discontinuity:true},{next:{...next,outside:true}},{next:{...next,mode:'throw'}},{rules:38}])assert.equal(seedSupportFoot(foot(.2),ideal,{...context,...patch}),false);
});
const player=(phase,x=0,patch={})=>({slot:0,id:'a',instance:1,mode:'ready',outside:false,x:0,z:0,angle:0,speed:3,vx:0,vz:3,bones:{leftFoot:[x,.1,0]},fit:{gaitSupport:[{side:-1,phase,goal:[0,.1,0]}]},...patch});
test('planted foot remains quiet, sliding warns once, target residual measures final bone',()=>{
 const a=createFootSlideAudit();
 for(let i=0;i<10;i++)assert.deepEqual(a.sample(i, [player(i*.04)]),[]);
 assert.equal(a.report().comparisons,9);assert.equal(a.report().peakSlide,0);
 const alerts=[];for(let i=10;i<18;i++)alerts.push(...a.sample(i,[player(i*.04,(i-10)*.04)]));
 assert.equal(alerts.length,1);assert.equal(alerts[0].code,'suspected-support-foot-slide');assert.ok(a.report().peakSlide>.2);assert.ok(a.report().peakTargetError>.2);
 a.reset();assert.equal(a.report().comparisons,0);
});
test('new steps, turns, seek gaps, action transitions and absent support reset the measurement',()=>{
 const a=createFootSlideAudit();
 for(const patch of [{instance:2},{angle:.3},{vx:3,vz:0},{outside:true},{mode:'attack'},{fit:{}}]){
  a.reset();a.sample(1,[player(.4)]);assert.deepEqual(a.sample(2,[player(.45,.4,patch)]),[]);assert.equal(a.report().comparisons,0);
 }
 a.reset();a.sample(1,[player(.4)]);assert.deepEqual(a.sample(2,[player(.03,.4)]),[]);assert.deepEqual(a.sample(8,[player(.2,.8)]),[]);assert.equal(a.report().warnings,0);
});

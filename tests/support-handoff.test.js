// tests/support-handoff.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedSupportFoot} from '../src/support-handoff.js';
const vector=(x,y,z)=>({x,y,z,copy(p){this.x=p.x;this.y=p.y;this.z=p.z;return this;}});
const point=v=>[v.x,v.y,v.z];
const ideal=vector(.2,.12,.1);
const makeFoot=()=>({leg:{tipPosition:vector(.65,.44,-.2)},anchor:vector(0,0,0),takeoff:vector(0,0,0),placed:vector(0,0,0)});
const previous={tick:20,actionInstance:7,target:1,outside:false,grounded:true};
const next={actionInstance:8,target:1,outside:false};
const options={rules:39,newStep:true,discontinuity:false,previous,next,tick:21,solvedTick:20};
test('a recovered kicking boot begins its support step at the actual solved tip',()=>{
 for(const dt of [.25,1,2,4]){
  const foot=makeFoot();
  assert.equal(seedSupportFoot(foot,ideal,{...options,tick:20+dt}),true);
  for(const key of ['anchor','takeoff','placed'])assert.deepEqual(point(foot[key]),point(foot.leg.tipPosition));
  foot.leg.tipPosition.x=9;
  assert.equal(foot.placed.x,.65);
 }
});
test('seeks, stale poses, surface and target changes, same instance and historical rules reset support',()=>{
 for(const patch of [{rules:38},{newStep:false},{discontinuity:true},{previous:null},{previous:{...previous,grounded:false}},{next:{...next,target:0}},{next:{...next,outside:true}},{next:{...next,actionInstance:7}},{next:{...next,actionInstance:NaN}},{tick:20},{tick:19},{tick:24.01},{tick:NaN},{solvedTick:19}]){
  const foot=makeFoot();
  assert.equal(seedSupportFoot(foot,ideal,{...options,...patch}),false);
  for(const key of ['anchor','takeoff','placed'])assert.deepEqual(point(foot[key]),point(ideal));
 }
});
test('absent or invalid final contact samples cannot contaminate the next pose',()=>{
 for(const tip of [undefined,vector(NaN,0,0),vector(0,Infinity,0),vector(0,0,NaN)]){
  const foot=makeFoot();foot.leg.tipPosition=tip;
  assert.equal(seedSupportFoot(foot,ideal,options),false);
  assert.deepEqual(point(foot.placed),point(ideal));
 }
});

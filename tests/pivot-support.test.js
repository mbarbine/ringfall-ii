// tests/pivot-support.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {updatePivot,pivotPose,pivotFootTarget} from '../src/pivot-support.js';
const previous={mode:'ready',grounded:true,pivotEligible:true,tick:20,actionInstance:2,outside:false,x:0,z:0,angle:0,vx:0,vz:4};
const f={mode:'ready',actionInstance:2,outside:false,x:0,z:.05,angle:0,vx:0,vz:3.5,speed:3.5,gaitPhase:.2};
const feet=[{side:-1,phase:.1,leg:{tipPosition:{x:-.2,y:.1,z:.1}}},{side:1,phase:.6,leg:{tipPosition:{x:.2,y:.1,z:.1}}}];
const make=(patch={},old=previous,solved=20,list=feet)=>updatePivot(null,old,{...f,...patch},21,solved,list,.55);
test('a real braking or directional change picks only a recent supporting boot',()=>{
 const r=make();assert.ok(r);assert.equal(r.side,-1);assert.equal(r.braking,1);assert.deepEqual(r.anchor,[-.2,.1,.1]);
 assert.equal(make({vz:4,speed:4}),null);assert.ok(make({vx:.8,vz:4,speed:4.1}));
 for(const patch of [{mode:'attack'},{guard:true},{launch:true},{exploring:true},{salute:true},{landingMotion:{}},{kineticBrake:{}},{reaction:{t:20}},{outside:true},{actionInstance:3},{x:1},{vx:NaN}])assert.equal(make(patch),null);
 assert.equal(make({},previous,19),null);assert.equal(make({},previous,20,[]),null);
 assert.equal(make({}, {...previous,vz:1}),null);
 assert.equal(make({}, {...previous,pivotEligible:false}),null);assert.equal(make({}, {...previous,x:NaN}),null);
 assert.equal(updatePivot(r,previous,f,21,20,feet,.55),r);
 assert.equal(updatePivot(r,{...previous,tick:29},f,30,29,feet,.55),null);
});
test('bounded pivot envelope and boot correction remain finite across mirrored headings',()=>{
 for(let i=0;i<360;i++)for(const side of [-1,1]){
  const angle=i*Math.PI/180,rot=(x,z)=>({x:x*Math.cos(angle)+z*Math.sin(angle),y:.1,z:-x*Math.sin(angle)+z*Math.cos(angle)});
  const old={...previous,angle,vx:4*Math.sin(angle),vz:4*Math.cos(angle)};
  const now={...f,angle,vx:3.5*Math.sin(angle),vz:3.5*Math.cos(angle)};
  const r=updatePivot(null,old,now,21,20,[{side,phase:.1,leg:{tipPosition:rot(side*.2,.1)}}],.55);
  assert.ok(r);
  const goal=rot(side*.2,.4);
  for(let j=0;j<80;j++){
   const time=21+j/10,pose=pivotPose(r,time),t=pivotFootTarget(r,time,side,.2,.55,goal);
   assert.ok(pose&&pose.weight>=0&&pose.weight<=1&&Math.abs(pose.roll)<=.12&&pose.drop<=.055);
   assert.ok(t&&Math.hypot(t.x-goal.x,t.y-goal.y,t.z-goal.z)<=.2+1e-12);
  }
  assert.equal(pivotPose(r,29),null);
 }
});
test('support releases on step wrap, swing, out of reach or expired window',()=>{
 const r=make(),goal={x:-.2,y:.1,z:.3};
 assert.ok(pivotFootTarget(r,22,-1,.2,.55,goal));
 assert.equal(pivotFootTarget(r,22,1,.2,.55,goal),null);
 assert.equal(pivotFootTarget(r,22,-1,.05,.55,goal),null);
 assert.equal(pivotFootTarget(r,22,-1,.55,.55,goal),null);
 assert.equal(pivotFootTarget(r,22,-1,.2,.55,{...goal,z:1}),null);
 assert.equal(pivotFootTarget(r,29,-1,.2,.55,goal),null);
 const full=pivotFootTarget(r,22,-1,.2,.55,goal),release=pivotFootTarget(r,22,-1,.54,.55,goal);
 assert.ok(release.weight<full.weight);
});

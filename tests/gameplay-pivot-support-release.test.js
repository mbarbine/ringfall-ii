// tests/gameplay-pivot-support-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {pivotFootTarget,updatePivot} from '../src/pivot-support.js';
const prev={mode:'ready',grounded:true,pivotEligible:true,tick:20,actionInstance:2,outside:false,x:0,z:0,angle:0,vx:0,vz:4};
const fighter={mode:'ready',actionInstance:2,outside:false,x:0,z:.05,angle:0,vx:0,vz:3.5,speed:3.5,gaitPhase:.2};
function plant(side){
 const result=updatePivot(null,prev,fighter,21,20,[{side,phase:.1,leg:{tipPosition:{x:0,y:0,z:0}}}],.55);
 assert.ok(result);return result;
}
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function sample(record,distance,angle,tick=22,phase=.2){
 const goal={x:Math.sin(angle)*distance,y:0,z:Math.cos(angle)*distance};
 return {goal,point:pivotFootTarget(record,tick,record.side,phase,.55,goal)??goal};
}

test('nearby support retains the authored correction; the reach cap still releases',()=>{
 for(const side of [-1,1]){
  const record=plant(side);
  for(let i=0;i<=300;i++){
   const d=i/1000,{goal,point}=sample(record,d,0);
   assert.ok(Math.abs(delta(goal,point)-Math.min(d,.20))<1e-12);
  }
  for(const d of [.451,.6,1]){
   const goal={x:0,y:0,z:d};
   assert.equal(pivotFootTarget(record,22,side,.2,.55,goal),null);
  }
 }
});

test('a moving target cannot jump when leaving a planted boot reach envelope',()=>{
 for(const side of [-1,1])for(let h=0;h<360;h+=15){
  const record=plant(side),angle=h*Math.PI/180;
  let last=sample(record,.299,angle).point;
  for(let i=300;i<=500;i++){
   const {goal,point}=sample(record,i/1000,angle);
   assert.ok(delta(point,last)<=.0031,`discontinuous support at ${i}mm`);
   assert.ok(delta(point,goal)<=.2+1e-12);
   last=point;
  }
 }
});

test('support release tapers to zero without changing nearby, expired or swing ownership',()=>{
 for(const side of [-1,1]){
  const record=plant(side);
  let previous=.20;
  for(let i=300;i<=450;i++){
   const {point,goal}=sample(record,i/1000,0),correction=delta(point,goal);
   assert.ok(correction<=previous+1e-12);previous=correction;
  }
  assert.ok(previous<1e-12);
  const {goal,point}=sample(record,.44999,0);
  assert.ok(delta(goal,point)<1e-8);
  assert.equal(pivotFootTarget(record,22,side,.55,.55,goal),null);
  assert.equal(pivotFootTarget(record,29,side,.2,.55,goal),null);
  assert.equal(pivotFootTarget(record,22,-side,.2,.55,goal),null);
 }
});

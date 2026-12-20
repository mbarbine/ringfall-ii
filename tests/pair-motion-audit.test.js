// tests/pair-motion-audit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedPalmCorrection,createPairMotionAudit} from '../src/pair-motion-audit.js';
const match=(tick,angle,patch={})=>({version:39,phase:'live',tick,players:[{slot:0,target:1,mode:'grip',age:tick,actionInstance:1,x:0,z:0,...patch},{slot:1,target:0,mode:'held',actionInstance:2,x:Math.sin(angle),z:Math.cos(angle)}]});
test('palm correction never exceeds nine centimetres and preserves small adjustments',()=>{
 for(let i=1;i<=1000;i++)for(const weight of [.1,.5,1,2]){
  const d=i/1000,g=boundedPalmCorrection(d,weight);
  assert.ok(g>=0&&g<=1&&d*g<=.09+1e-12);
  if(d*weight<=.09&&weight<=1)assert.equal(g,weight);
 }
 for(const d of [0,-1,NaN,Infinity])assert.equal(boundedPalmCorrection(d,1),0);
});
test('legitimate rear switch and bounded haul are not flagged, orbit triggers once',()=>{
 const a=createPairMotionAudit();
 for(let t=0;t<=19;t++)assert.deepEqual(a.sample(match(t,t*Math.PI/19,{rear:true})),[]);
 for(let t=20;t<=60;t++)assert.deepEqual(a.sample(match(t,Math.PI+(t-20)*.04,{rear:true})),[]);
 assert.equal(a.report().alerts,0);a.reset();
 const found=[];for(let t=0;t<100;t++){found.push(...a.sample(match(t,t*.05)));found.push(...a.sample(match(t,t*.05)));}
 assert.equal(found.length,1);assert.equal(found[0].code,'excessive-pair-rotation');assert.ok(a.report().maxTravel>4);
});
test('reversals trigger independently of net turn; new instance and sampling gap reset tracks',()=>{
 const a=createPairMotionAudit(),found=[];
 for(let t=0;t<14;t++)found.push(...a.sample(match(t,t%2?.19:0)));
 assert.equal(found.length,1);assert.ok(found[0].reversals>=5);assert.ok(Math.abs(found[0].net)<.2);
 a.reset();for(let t=0;t<20;t++)a.sample(match(t,t*.09));
 assert.deepEqual(a.sample(match(20,-2,{actionInstance:3})),[]);
 assert.deepEqual(a.sample(match(40,2,{actionInstance:3})),[]);
 assert.equal(a.report().alerts,0);
});

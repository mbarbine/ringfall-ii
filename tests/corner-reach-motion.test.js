// tests/corner-reach-motion.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {beginPerchReach} from '../src/perch-reach.js';
import {perchReachWeight,cornerReachPhase,cornerReachAssignment} from '../src/corner-reach-motion.js';
function fixture(slot=0){
 const f={slot,target:1-slot,mode:'attack',action:'grapple_miss',actionInstance:5,actionStartedAt:100,age:0,x:0,z:0,outside:false};
 const p={slot:1-slot,mode:'perched',actionInstance:9,x:1,z:0,outside:false};
 f.perchReach=beginPerchReach(f,p);return {f,p};
}
test('each valid approach ramps monotonically without manufacturing a confirmed contact',()=>{
 for(const slot of [0,1]){
  const {f,p}=fixture(slot);let previous=0;
  for(let i=0;i<=180;i++){
   f.age=i/10;const w=perchReachWeight(f,p);assert.ok(w>=previous&&w<=1);previous=w;
   assert.deepEqual(cornerReachPhase(f,p,[],100+f.age),w?{stage:'reach',weight:w}:null);
  }
  assert.equal(previous,1);assert.equal(perchReachWeight({...f,age:19},p),0);
  for(const patch of [{mode:'ready'},{mode:'attack'},{actionInstance:10},{x:1.41},{outside:true},{eliminated:true}])assert.equal(cornerReachPhase(f,{...p,...patch},[],118),null);
 }
});
test('release is keyed only to the recorded current takedown, and fades without reattachment',()=>{
 for(const slot of [0,1]){
  const {f,p}=fixture(slot);delete f.perchReach;Object.assign(p,{mode:'down',actionStartedAt:118,cornerLanding:{}});
  const e={type:'perch-takedown',slot,target:p.slot,t:118,contact:{kind:'takedown',outcome:'takedown'}};
  let previous=1;
  for(let i=0;i<=60;i++){
   const age=i/10;f.age=18+age;const q=cornerReachPhase(f,p,[e],118+age);const w=q?.weight??0;
   assert.ok(w<=previous+1e-12&&w>=0);if(q)assert.equal(q.stage,'release');previous=w;
  }
  assert.equal(previous,0);f.age=18;
  assert.equal(cornerReachPhase(f,p,[],118),null);
  for(const patch of [{t:117},{slot:p.slot},{target:f.slot},{type:'miss'},{contact:{kind:'takedown',outcome:'miss'}}])assert.equal(cornerReachPhase(f,p,[{...e,...patch}],118),null);
  assert.equal(cornerReachPhase(f,{...p,actionStartedAt:119},[e],118),null);
  assert.equal(cornerReachPhase(f,{...p,cornerLanding:null},[e],118),null);
  assert.equal(cornerReachPhase(f,p,[e],117),null);
 }
});
test('distinct hip targets remain optimal under rotation, mirroring and arbitrary seat ordering',()=>{
 const point=(x,z)=>({x,y:1,z});
 for(let i=0;i<360;i++){
  const a=i*Math.PI/180,rot=p=>point(p.x*Math.cos(a)-p.z*Math.sin(a),p.x*Math.sin(a)+p.z*Math.cos(a));
  const [l,r,h1,h2]=[point(-.3,0),point(.3,0),point(-.2,.6),point(.2,.6)].map(rot);
  assert.deepEqual(cornerReachAssignment(l,r,h1,h2),[0,1]);assert.deepEqual(cornerReachAssignment(l,r,h2,h1),[1,0]);
 }
 assert.equal(cornerReachAssignment(null,point(0,0),point(0,1),point(0,2)),null);
});

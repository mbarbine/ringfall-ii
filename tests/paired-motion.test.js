// tests/paired-motion.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {cornerClimb,supportAdjustment} from "../src/paired-motion.js";
test("corner climb progresses through distinct planted phases and balances at the top",()=>{
 let y=-1;
 for(let i=0;i<=200;i++){
  const a=cornerClimb(i/10),b=cornerClimb(i/10,-1);
  assert.ok(Object.values(a).every(Number.isFinite));
  assert.ok(a.height>=y&&a.height<=1.12);y=a.height;
  assert.equal(a.roll,-b.roll||0);
  assert.deepEqual(a,cornerClimb(i/10));
 }
 assert.ok(cornerClimb(8).leadKnee>cornerClimb(8).trailKnee);
 assert.equal(cornerClimb(20).reach,0);assert.deepEqual(cornerClimb(20),cornerClimb(200));
 assert.equal(cornerClimb(20).height,1.12);
});
test("two-hand correction remains bounded and converges for compatible supports",()=>{
 let contacts=[{x:.8,y:.1,z:0,reach:.65},{x:.76,y:-.1,z:0,reach:.65}],budget=.34;
 let previous=Infinity;
 for(let i=0;i<6;i++){
  const a=supportAdjustment(contacts,1,budget),d=Math.hypot(a.x,a.y,a.z);
  assert.ok(d<=Math.min(.14,budget)+1e-9);assert.ok(a.residual<=previous+1e-9);
  previous=a.residual;budget-=d;
  contacts=contacts.map(c=>({...c,x:c.x+a.x,y:c.y+a.y,z:c.z+a.z}));
 }
 assert.ok(supportAdjustment(contacts,0,0).residual<.02);
});
test("opposed or invalid contacts never produce unbounded corrections",()=>{
 const a=supportAdjustment([{x:2,y:0,z:0,reach:.6},{x:-2,y:0,z:0,reach:.6},{x:NaN,y:0,z:0,reach:1}],1,.05);
 assert.ok(Object.values(a).every(Number.isFinite));assert.equal(a.x,0);assert.equal(a.residual,1.4);
 assert.equal(supportAdjustment([{x:2,y:0,z:0,reach:.6}],1,.02).x,-.02);
});

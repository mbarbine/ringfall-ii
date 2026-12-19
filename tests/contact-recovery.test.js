// tests/contact-recovery.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {recoveryStep,protectiveTarget} from "../src/contact-recovery.js";
test("head, body and leg recovery have bounded deterministic stepping at all severities",()=>{
 for(const zone of ["head","body","leg"])for(const mode of ["check","stagger","reel"])for(const side of [-1,1]){
  const hit={zone,mode,side,angle:.6,impulse:1.6,duration:21};
  for(let i=0;i<=84;i++){
   const age=i/4,a=recoveryStep(hit,age,side,1,-.3);
   assert.deepEqual(a,recoveryStep(hit,age,side,1,-.3));
   assert.ok(Object.values(a).every(Number.isFinite));
   assert.ok(Math.hypot(a.x,a.z)<.4&&a.y>=0&&a.y<.22&&a.protect<=1.25);
   if(age===0||age===21)assert.ok(Object.values(a).every(v=>v===0));
  }
 }
});
test("leg impact withdraws the hit foot and heavy stagger plants the second boot later",()=>{
 const hit={zone:"leg",mode:"reel",side:1,angle:0,impulse:1,duration:20};
 assert.ok(recoveryStep(hit,5,1,1,0).y>recoveryStep(hit,5,-1,1,0).y);
 assert.ok(recoveryStep(hit,11,-1,1,0).y>0);
 assert.equal(recoveryStep({...hit,mode:"fall"},5,1,1,0).y,0);
 assert.equal(recoveryStep(hit,5,1,1,NaN).y,0);
});
test("protective poses keep hands on their own side and vary with the injured region",()=>{
 assert.equal(protectiveTarget({zone:"head",side:1},1,1).bone,"head");
 assert.equal(protectiveTarget({zone:"body",side:1},1,1).bone,"chest");
 assert.equal(protectiveTarget({zone:"leg",side:1},-1,1).bone,"head");
 assert.ok(protectiveTarget({zone:"body",side:1},1,1).x>0);
 assert.ok(protectiveTarget({zone:"body",side:1},-1,1).x<0);
 assert.equal(protectiveTarget({zone:"head"},1,0),null);
});

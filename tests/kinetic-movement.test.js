// tests/kinetic-movement.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {movementDefaults,normalizeMovementTuning,brakeVelocity,beginSkid,releaseSkid,skidPose,skidBoot,jumpTakeoff,kineticJumpPose} from '../src/kinetic-movement.js';
test('profile is opt-in, versioned, bounded and independent of mutable caller settings',()=>{
 assert.equal(normalizeMovementTuning(undefined),null);assert.equal(normalizeMovementTuning({version:2}),null);
 assert.deepEqual(normalizeMovementTuning({version:1}),movementDefaults);
 const raw={version:1,walkSpeed:100,runSpeed:0,stoppingDistance:NaN,jumpHeight:-2,jumpBoost:Infinity};
 assert.deepEqual(normalizeMovementTuning(raw),{version:1,walkSpeed:3.6,runSpeed:4,stoppingDistance:.45,jumpHeight:.35,jumpBoost:.40});
 raw.walkSpeed=2;assert.equal(movementDefaults.walkSpeed,3.08);
});
test('braking is monotonic, rotationally invariant, with configurable stopping distance',()=>{
 for(const d of [.15,.3,.45,.6,.9])for(const angle of Array.from({length:32},(_,i)=>i*Math.PI/16)){
  let vx=5*Math.cos(angle),vz=5*Math.sin(angle),prior=5,travel=0;
  for(let i=0;i<60;i++){
   ({vx,vz}=brakeVelocity(vx,vz,d));const speed=Math.hypot(vx,vz);travel+=speed/60;
   assert.ok(speed<=prior+1e-12);assert.ok(Math.abs(vx*Math.sin(angle)-vz*Math.cos(angle))<1e-12);prior=speed;
  }
  assert.equal(prior,0);assert.ok(Math.abs(travel-d)<.008,`${travel} vs ${d}`);
 }
 assert.deepEqual(brakeVelocity(NaN,0,.45),{vx:0,vz:0});
});
test('skid pose is bounded, mirrored, progressively released and excluded from other actions',()=>{
 for(const angle of [0,.6,1.8,Math.PI])for(const side of [-1,1]){
  const x=Math.sin(angle)*5,z=Math.cos(angle)*5,record=beginSkid(null,x,z,100);
  const f={mode:'ready',angle,speed:4,kineticBrake:record};const p=skidPose(f,104);
  assert.ok(p.weight>0&&p.weight<=1&&p.pitch<0&&p.drop<=.085);
  const boot=skidBoot(p,side,side);assert.ok(boot.x*p.x+boot.z*p.z>0);
  assert.equal(beginSkid(record,x,z,104),record);
  const release=releaseSkid(record,4,104);assert.equal(skidPose({...f,kineticBrake:release},104).weight,p.weight);
  assert.equal(skidPose({...f,kineticBrake:release},108),null);
  assert.equal(skidPose({...f,mode:'attack'},104),null);assert.equal(skidPose({...f,guard:true},104),null);
  assert.equal(skidPose({...f,speed:0},104),null);assert.equal(releaseSkid(release,4,108),null);
 }
});
test('takeoff height follows measured speed and every jump retains bounded landing endpoints',()=>{
 const p=movementDefaults;let previous=0;
 for(let i=0;i<=100;i++){
  const r=jumpTakeoff(p,p.runSpeed*i/100);assert.ok(r.height>=previous&&r.height<=p.jumpHeight+p.jumpBoost);previous=r.height;
  for(let j=0;j<=100;j++){const pose=kineticJumpPose(r,j/100);assert.ok(Object.values(pose).every(Number.isFinite));assert.ok(pose.height>=0&&pose.height<=r.height);}
  assert.equal(kineticJumpPose(r,0).height,0);assert.equal(kineticJumpPose(r,.5).height,r.height);assert.equal(kineticJumpPose(r,1).height,0);
 }
 assert.equal(jumpTakeoff(p,0).height,p.jumpHeight);assert.equal(jumpTakeoff(p,50).height,p.jumpHeight+p.jumpBoost);
 assert.equal(jumpTakeoff({...p,jumpBoost:0},5).height,p.jumpHeight);assert.equal(jumpTakeoff(p,NaN).height,p.jumpHeight);
 assert.equal(kineticJumpPose(null,.5),null);
});

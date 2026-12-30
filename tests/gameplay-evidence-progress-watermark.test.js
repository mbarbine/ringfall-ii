// tests/gameplay-evidence-progress-watermark.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayEvidence} from '../src/gameplay-evidence.js';

// Staged authority and rig samples, not a running simulation or GPU capture.
const bones=['pelvis','abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
function setup(count=2){
 const evidence=createGameplayEvidence(16);
 const players=Array.from({length:count},(_,slot)=>({slot,id:'fixture-'+slot,mode:'ready',
  actionInstance:1,age:0,x:slot,z:0,angle:0,speed:0,vx:0,vz:0,hp:100,stamina:100}));
 const actors=players.map(()=>({bones:Object.fromEntries(bones.map(n=>[n,{matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}]))}));
 const m={version:39,tick:0,phase:'live',players,events:[]};
 const frame=(tick,at,poseTick=tick)=>{m.tick=tick;evidence.frame(m,{...m,tick:poseTick},actors,at,1);};
 return {evidence,m,frame,report:()=>evidence.report(true)};
}
for(const count of [2,4])test(`${count} seats: regressed and recovered-to-old ticks cannot hide a five-second stall`,()=>{
 const {frame,report}=setup(count);
 frame(90,0);
 for(let i=1;i<=320;i++)frame(i%2?89:90,i*16);
 assert.equal(report().totalFrames,321);
 assert.equal(report().maxFrameGapMs,16);
 assert.equal(report().maxClockStallMs,5120);
 assert.ok(report().invalid>0);
 assert.equal(report().latest.tick,90);
 frame(91,5136);frame(91,5152);
 assert.equal(report().maxClockStallMs,5120);
});
test('regression to zero after admission is not a fresh idle opening',()=>{
 const {frame,report}=setup();frame(12,100);frame(0,116);frame(0,5116);
 assert.equal(report().maxClockStallMs,5016);
 assert.equal(report().latest.tick,0);
});
test('fractional, negative and unsafe authority ticks cannot advance the watermark',()=>{
 const {frame,report}=setup();frame(10,0);
 for(const [i,tick] of [-1,10.5,Number.MAX_SAFE_INTEGER+1].entries())frame(tick,(i+1)*16);
 assert.equal(report().totalFrames,1);
 assert.equal(report().invalid,3);
 frame(10,5100);assert.equal(report().maxClockStallMs,5100);
});
test('real forward progress, fractional render interpolation and ordinary frozen-tick sampling remain distinct',()=>{
 const {frame,report}=setup();frame(1,0,.75);frame(2,16,1.25);frame(3,32,2.75);frame(3,532,2.9);
 assert.equal(report().maxClockStallMs,500);assert.equal(report().invalid,0);
 frame(4,548,3.75);frame(4,564,3.9);
 assert.equal(report().maxClockStallMs,500);assert.equal(report().totalFrames,6);
});
test('intentional tick-zero opening and reset start separate observation histories',()=>{
 const {frame,report,evidence}=setup();frame(0,0);frame(0,5000);assert.equal(report().maxClockStallMs,0);
 frame(1,5016);frame(1,5032);assert.equal(report().maxClockStallMs,16);
 evidence.reset();frame(0,10000);frame(0,20000);frame(1,20016);
 assert.equal(report().maxClockStallMs,0);assert.equal(report().invalid,0);
});
test('reversed wall-clock frames cannot update the progress watermark',()=>{
 const {frame,report}=setup();frame(10,100);frame(11,99);frame(10,5100);
 assert.equal(report().maxClockStallMs,5000);assert.equal(report().totalFrames,2);assert.equal(report().invalid,1);
});

// tests/motion-continuity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {jumpFlightStart} from '../src/motion-continuity.js';
import {createPoseMotionAudit} from '../src/pose-motion-audit.js';
test('tuned jump to attack starts at the exact jump envelope across all phases and apexes',()=>{
 for(let h=35;h<=145;h++)for(let age=0;age<=34;age++){
  const f={mode:'jump',age,duration:34,jumpMotion:{height:h/100}};
  const u=age/34;
  assert.equal(jumpFlightStart(f),h/100*4*u*(1-u));
 }
 for(let age=0;age<=34;age++)assert.equal(jumpFlightStart({mode:'jump',age}),.72*Math.sin(Math.PI*age/34));
 assert.equal(jumpFlightStart({mode:'ready',age:20,jumpMotion:{height:1}}),0);
 const maxConfigured=.9+.55;
 assert.equal(jumpFlightStart({mode:'jump',age:17,duration:34,jumpMotion:{height:maxConfigured}}),maxConfigured);
 assert.equal(jumpFlightStart({mode:'jump',age:17,duration:34,jumpMotion:{height:9}}),.72);
});
const pose=(age,root=0,hand=0,instance=1)=>({slot:0,mode:'attack',move:'jab',instance,age,bones:Object.fromEntries(['pelvis','abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'].map((n,i)=>[n,[root+(n==='leftHand'?hand:0),1+i*.1,0]]))});
test('root translation and duplicate renders cannot inflate relative joint speed; frozen local pose is detected once',()=>{
 const a=createPoseMotionAudit(),alerts=[];
 for(let i=0;i<25;i++){alerts.push(...a.sample(i,[pose(i,i*.1)]));alerts.push(...a.sample(i,[pose(i,i*.1)]));}
 assert.equal(alerts.length,1);assert.equal(alerts[0].code,'suspected-frozen-pose');assert.ok(a.report().peakRelativeSpeed<1e-10);assert.equal(a.report().samples,24);
});
test('joint velocity alerts are per action; gaps and new instances are not compared',()=>{
 const a=createPoseMotionAudit();a.sample(0,[pose(0)]);
 assert.equal(a.sample(1,[pose(1,0,.4)])[0].code,'high-relative-joint-speed');
 assert.deepEqual(a.sample(2,[pose(2,0,0)]),[]);
 assert.deepEqual(a.sample(3,[pose(0,0,3,2)]),[]);
 assert.deepEqual(a.sample(20,[pose(17,0,0,2)]),[]);
 assert.equal(a.report().fast,1);a.reset();assert.equal(a.report().samples,0);
});

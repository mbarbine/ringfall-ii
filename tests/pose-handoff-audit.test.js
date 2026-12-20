// tests/pose-handoff-audit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPoseHandoffAudit} from '../src/pose-handoff-audit.js';
const names=['pelvis','abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
function pose(instance,angle=0,x=0,z=0,hand=0,height=1,patch={}){
 const bones=Object.fromEntries(names.map((n,i)=>{const lx=i*.04+(n==='leftHand'?hand:0),lz=i*.02;return [n,[x+lx*Math.cos(angle)+lz*Math.sin(angle),height+i*.1,z-lx*Math.sin(angle)+lz*Math.cos(angle)]];}));
 return {slot:0,id:'chad',instance,mode:instance===1?'jump':'attack',move:instance===1?null:'meteor_high_punch',age:instance===1?12:0,angle,x,z,bones,...patch};
}
test('rigid yaw and root travel across a jump-to-attack handoff do not look like a limb snap',()=>{
 for(let i=0;i<360;i++){
  const a=createPoseHandoffAudit(),angle=i*Math.PI/180;
  assert.deepEqual(a.sample(10,[pose(1,angle)]),[]);
  assert.deepEqual(a.sample(11,[pose(2,angle+Math.PI,.2,.1)]),[]);
  const r=a.report();assert.equal(r.comparisons,1);assert.ok(r.peakLocalSpeed<1e-10);assert.equal(r.warnings,0);
 }
});
test('true local hand and vertical snaps across action changes are separately reported',()=>{
 const a=createPoseHandoffAudit();a.sample(10,[pose(1)]);
 const warning=a.sample(11,[pose(2,.4,.1,0,.4,1.3)])[0];
 assert.equal(warning.code,'suspected-pose-handoff-snap');assert.equal(warning.bone,'leftHand');assert.equal(warning.from.mode,'jump');assert.equal(warning.to.move,'meteor_high_punch');
 assert.ok(Math.abs(warning.localMetersPerSecond-24)<1e-10);assert.ok(Math.abs(warning.verticalMetersPerSecond-18)<1e-10);
 assert.deepEqual(a.sample(11,[pose(2)]),[]);assert.deepEqual(a.sample(12,[pose(2)]),[]);assert.equal(a.report().warnings,1);
});
test('seeks, large gaps, surface changes, model replacements and invalid samples are not compared',()=>{
 for(const [t,patch] of [[5,{}],[14,{}],[11,{outside:true}],[11,{id:'dale'}],[11,{x:2}],[11,{eliminated:true}],[11,{angle:NaN}]]){
  const a=createPoseHandoffAudit();a.sample(10,[pose(1)]);assert.deepEqual(a.sample(t,[pose(2,0,0,0,1,1,patch)]),[]);assert.equal(a.report().comparisons,0);
 }
 const a=createPoseHandoffAudit();a.sample(10,[pose(1)]);a.sample(11,[pose(2)]);assert.equal(a.report().comparisons,1);a.reset();assert.equal(a.report().comparisons,0);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Bone,BufferGeometry,Float32BufferAttribute,Group,Mesh} from 'three';
import {createMatch} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {fittedActor} from '../tools/grip-continuity.mjs';
import {sceneryCard} from '../tools/renaissance/scenery-approach.mjs';
import {measureScenery} from '../tools/renaissance/scenery-drive.mjs';
import {limits,swingPath,withSwing} from '../tools/renaissance/scenery-swing-rig.mjs';
import {allSurfaces,bootBounds,sweep} from '../tools/renaissance/scenery-swing-mesh.mjs';
import {measureSwing,swingSchedule} from '../tools/renaissance/scenery-swing.mjs';
import {swingRow,swingSummary} from '../tools/renaissance/scenery-swing-job.mjs';

test('swing planner anticipates a short obstacle and preserves the strike and landing',()=>{
  const rows=[0,0,0,.081,0,0,0].map((minimumM,i)=>({tick:80+i,movable:i>1&&i<5,minimumM,ankleM:[0,.4,.1]}));
  const path=swingPath(rows);
  assert.deepEqual(path,swingPath(rows));
  assert.deepEqual(path.slice(0,2),[0,0]);
  assert.deepEqual(path.slice(-2),[0,0]);
  assert.ok(path[2]>0&&path[3]>=.081&&path[4]>0);
  assert.ok(path.every((d,i)=>Math.abs(d-(path[i-1]??0))<=limits.stepM&&
    Math.abs(d-2*(path[i-1]??0)+(path[i-2]??0))<=limits.accelerationM));
  const edit=(index,patch)=>rows.map((r,i)=>i===index?{...r,...patch}:r);
  assert.equal(swingPath(edit(4,{movable:false})),null);
  assert.equal(swingPath(edit(3,{movable:false})),null);
  assert.equal(swingPath(edit(3,{ankleM:[-1,.4,.1]})),null);
  assert.equal(swingPath(edit(3,{minimumM:.15})),null);
  assert.throws(()=>swingPath(edit(3,{tick:82})),/Invalid swing/);
  assert.throws(()=>swingPath(edit(1,{minimumM:NaN})),/Invalid swing/);
});

test('swept boot bounds keep local vertex correspondence across changing facial geometry',()=>{
  const rig=new Group(),geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([0,0,0,0,1,0,0,0,1],3));
  const teeth=new Mesh(geometry),fixture=new Mesh(geometry,teeth.material);
  rig.add(teeth);
  fixture.position.x=.03;
  const article=allSurfaces(fixture);
  try{
    for(const name of ['leftFoot','rightFoot']){
      const bone=new Bone();bone.name=name;
      bone.add(new Mesh(geometry,teeth.material));rig.add(bone);
    }
    const a={body:allSurfaces(rig),article};
    assert.equal(bootBounds(a.body,article).planeM,.03);
    teeth.visible=false;
    rig.children[1].position.x=.012;
    const b={body:allSurfaces(rig),article};
    assert.notEqual(a.body.topology,b.body.topology);
    const metrics=sweep(a,b);
    assert.ok(Math.abs(metrics.clearanceM-.018)<1e-10);
    assert.ok(Math.abs(metrics.peakVertexMps-.72)<1e-10);
    rig.children[1].position.x=.031;
    const c={body:allSurfaces(rig),article};
    assert.ok(sweep(b,c).clearanceM<0);
    rig.children[1].remove(...rig.children[1].children);
    const missing=allSurfaces(rig);
    assert.throws(()=>sweep(a,{body:missing,article}),/topology/);
    assert.throws(()=>bootBounds(missing,article),/Incomplete/);
  }finally{geometry.dispose();teeth.material.dispose();}
});

test('the swing study keeps exactly six existing road-case approaches in both seats',()=>{
  assert.equal(swingSchedule.length,12);
  for(let i=0;i<12;i+=2){
    const r=swingSchedule[i];
    assert.match(r.preset,/^env_case_(slam|leap)-left-(angle|face|edge)$/);
    assert.equal(r.seat,0);
    assert.deepEqual(swingSchedule[i+1],{...r,seat:1});
  }
  assert.throws(()=>swingSummary({},[]),/Incomplete/);
  assert.throws(()=>swingSummary({},swingSchedule),/Incomplete/);
});

test('an interrupted probe restores the full actor, including the bound boot and opposite leg',()=>{
  const card=sceneryCard('env_case_slam',0),actors=card.opts.ids.map(fittedActor);
  try{
    poseCard(actors,createMatch(card.opts));
    const a=actors[1],read=()=>JSON.stringify(Object.values(a.bones).map(b=>[b.quaternion,b.matrixWorld.elements]));
    a.root.updateMatrixWorld(true);
    const before=read();
    assert.throws(()=>withSwing(a,.01,()=>{
      assert.notEqual(read(),before);
      throw Error('interrupted');
    }),/interrupted/);
    assert.equal(read(),before);
    assert.throws(()=>withSwing(a,limits.displacementM+.001,()=>{}),/budget/);
  }finally{for(const actor of actors)actor.release();}
});

async function caseStudy(t,preset,seat){
  const item=swingSchedule.find(r=>r.preset===preset&&r.seat===seat);
  const sample=measureScenery(sceneryCard(item.id,seat),preset);
  const before=JSON.stringify(sample);
  const fit=JSON.parse(JSON.stringify(await measureSwing(sample)));
  assert.equal(JSON.stringify(sample),before);
  const row=swingRow(item,sample,fit);
  t.diagnostic(JSON.stringify(row));
  assert.equal(row.status,'held');
  assert.ok(row.remaining.includes('posterior-gap'));
  assert.equal(fit.source.authority,sample.clean.replay);
  assert.equal(fit.guard.authority,sample.reply.replay);
  assert.equal(fit.guard.contact.outcome,'block');
  assert.ok(Buffer.byteLength(JSON.stringify({sample,fit}))<1024*1024);
  return {row,item,sample,fit};
}

for(const seat of [0,1])test('left-face road-case slam clears only the boot for seat '+seat,async t=>{
  const {row,item,sample,fit}=await caseStudy(t,'env_case_slam-left-face',seat);
  assert.equal(row.swing,'cleared');
  assert.ok(row.beforeM>.1&&row.beforeCuts>0&&row.afterCuts===0);
  assert.ok(row.marginM>=limits.clearanceM&&row.offsetM<=limits.displacementM);
  assert.ok(row.bootCatches.length&&fit.inherited.issues.includes('boot-catch'));
  assert.ok(!row.remaining.includes('boot-catch'));
  const moved=f=>f.frames.find(r=>r.deltaM>0);
  assert.ok(moved(fit));
  for(const f of fit.frames){
    assert.equal(f.check.fixture.after,0);
    assert.equal(f.check.pair.added,0);
    assert.equal(f.check.limb.added,0);
    assert.ok(f.check.supportM<=.002&&f.after.planeM>=limits.clearanceM);
    if(!f.phase.movable||f.tick<=row.hit||f.tick>=row.at){
      assert.equal(f.deltaM,0);assert.equal(f.pose,f.reference);
    }
    if(f.tick===row.at){
      assert.equal(f.body.back.gapM,row.beforeM);
      assert.ok(['pelvis','abdomen','chest'].includes(f.body.back.joint));
    }
  }
  if(seat)return;
  for(const mutate of [
    r=>r.status='candidate',r=>r.origin='stale',r=>r.source.contact.tick++,
    r=>r.guard.contact.outcome='hit',r=>r.inherited.bootCatches=[],
    r=>r.inherited.bootCatches[0]++,r=>r.baseline.pop(),
    r=>r.remaining=r.remaining.filter(x=>x!=='posterior-gap'),
    r=>moved(r).check.fixture.after++,r=>moved(r).check.pair.added++,
    r=>moved(r).check.limb.added++,r=>moved(r).after.planeM=0,
    r=>moved(r).check.supportM=.02,r=>moved(r).check.nearby=null,
    r=>moved(r).sweep.kneeStepM=.5,r=>moved(r).sweep.peakVertexMps=50,
    r=>moved(r).legs.goalM[0]+=.05,r=>r.frames.at(-1).deltaM=.01,
    r=>r.frames.find(f=>f.tick===row.at).body.back.joint='leftFoot',
    r=>r.meshes[moved(r).visible].receiver.pop(),r=>r.frames.shift()
  ]){
    const changed=structuredClone(fit);mutate(changed);
    assert.throws(()=>swingRow(item,sample,changed));
  }
});

test('left-edge leap preserves an inherited three-tick boot catch and the 4.5 mm body miss',async t=>{
  const {row,fit}=await caseStudy(t,'env_case_leap-left-edge',0);
  assert.equal(row.swing,'held');
  assert.deepEqual(row.bootCatches,[row.at-3,row.at-2,row.at-1]);
  assert.ok(row.beforeM>.004&&row.beforeM<.005);
  assert.ok(row.issues.includes('motion-budget')||row.issues.includes('locked-stance'));
  assert.ok(row.remaining.includes('boot-catch'));
  assert.ok(fit.window.some(r=>r.needM>r.budgetM));
  assert.ok(!fit.frames&&fit.reference.every(f=>f.deltaM===0&&f.reference===f.pose));
  assert.ok(fit.reference.some(f=>f.check.fixture.before>0));
  assert.equal(row.afterCuts,null);
});

test('an unaffected leap remains a control with its separate inherited intersection hold',async t=>{
  const {row,fit}=await caseStudy(t,'env_case_leap-left-face',1);
  assert.equal(row.swing,'control');
  assert.deepEqual(row.bootCatches,[]);
  assert.ok(row.remaining.includes('new-crossing'));
  assert.ok(!fit.frames&&fit.reference.every(f=>f.deltaM===0&&f.reference===f.pose));
  assert.equal(row.marginM,null);
});

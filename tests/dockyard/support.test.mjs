import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {preload,fittedActor} from '../../tools/grip-continuity.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {finish,bakeBase,fitTrack} from '../../tools/dockyard/native.js';
import {verifyPlayback} from '../../tools/dockyard/review.mjs';
import {supportPath,supportPlan,studySupport} from '../../tools/dockyard/support.mjs';

const sample=(x,cost=0,angle=0)=>({i:0,k:1,offset:new Vector3(x,0,0),cost,
  q:[new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle)]});

test('a connected support path can reject the cheapest isolated candidate',()=>{
  const nearest=sample(.025),far=sample(.105,.01),last=sample(.152);
  const layers=[[nearest,far],[last]];
  const before=JSON.stringify(layers);
  assert.deepEqual(supportPath(layers),[far,last]);
  assert.equal(JSON.stringify(layers),before);
  assert.equal(supportPath([[nearest],[last]]),null);
  assert.equal(supportPath([[nearest],[],[nearest]]),null);
  assert.equal(supportPath([[nearest],[sample(.025,0,.38)]]),null);
  assert.equal(supportPath([]),null);
});

test('handoff, non-unit rotation, displacement and nonfinite costs cannot hide in a path',()=>{
  for(const patch of [{k:0},{i:1},{cost:NaN},{cost:-1},{q:[new Quaternion(0,0,0,0)]},
    {q:[]},{offset:new Vector3(Infinity,0,0)},{offset:new Vector3(.251,0,0)}])
    assert.throws(()=>supportPath([[sample(.02)],[{...sample(.025),...patch}]]),/Invalid support/);
});

test('only one continuous two-hand interval on the original transfer may be studied',()=>{
  const frame=(tick,hands)=>({tick,local:[],geometry:[{hands},{hands:[]}]});
  const both=[-1,1].map(side=>({name:'carry',side}));
  const transfer={variant:'transfer',frames:[frame(0,both),frame(1,[]),frame(2,both)]};
  const ep={seat:0,frames:transfer.frames};
  assert.throws(()=>supportPlan(ep,{},transfer),/two-hand/);
  assert.throws(()=>supportPlan({...ep,reversal:true},{},transfer),/unmodified/);
  for(const variant of ['replacement-support','surface','guide'])
    assert.throws(()=>supportPlan(ep,{},{...transfer,variant}),/unmodified/);
  transfer.frames[1]=frame(1,both.slice(1));
  assert.throws(()=>supportPlan(ep,{},transfer),/two-hand/);
  transfer.frames[1]=frame(1,both);
  transfer.frames[1].geometry[1].hands=[{name:'sleeve',side:-1}];
  assert.throws(()=>supportPlan(ep,{},transfer),/two-hand/);
});

test('replacement support clears the loaded skin and charges the displaced original goals',async()=>{
  const ids=['chad','dale'];
  await preload(ids);
  const ep=simulate({ids,seat:0,approach:true}),actors=ids.map(fittedActor);
  const authority=()=>JSON.stringify(ep.frames.map(r=>[r.match,r.commands,r.events]));
  const start=authority();
  try{
    const base=finish(bakeBase(ep,actors)),track=finish(fitTrack(ep,base,null));
    const before=JSON.stringify(track.frames.map(r=>r.local));
    const {report,candidate}=studySupport(ep,base,track,null);
    assert.equal(track.variant,'transfer');
    assert.equal(candidate.variant,'replacement-support');
    assert.equal(report.applied,true);
    assert.equal(report.entryConnected,true);
    assert.equal(report.entryCandidates.length,8);
    assert.ok(report.entryCandidates.every(n=>n>=1&&n<=75));
    for(const c of report.changes.filter(r=>!r.loaded)){
      assert.ok(!c.palmHeld||c.originalPalmHeld);
      assert.ok(!c.wristHeld||c.originalWristHeld);
      assert.ok(c.handM||!c.originalHandM);
      assert.ok(c.armM||!c.originalArmM);
    }
    assert.equal(report.canPublish,false);assert.equal(report.trainingEligible,false);
    assert.equal(report.authoredGoalsPreserved,false);
    assert.deepEqual(report.problems,[]);
    assert.ok(report.original.volume.after.buried>0);
    assert.equal(report.candidate.volume.after.buried,0);
    assert.equal(report.candidate.volume.after.uncertain,0);
    assert.equal(report.candidate.afterIntersections,0);
    assert.ok(report.candidate.afterMaxM<.004);
    assert.ok(report.peakM<=.25&&report.peakStepM<=.06&&report.peakTurn<=.72);
    assert.ok(report.peakGoalM>.125);
    assert.ok(report.holds.includes('different support targets'));
    assert.ok(report.holds.includes('transition overlaps')&&report.unresolvedTransitions>0);
    const loaded=report.changes.filter(r=>r.loaded);
    assert.equal(loaded.length,2*(report.last-report.first+1));
    assert.ok(loaded.every(r=>r.armM>0&&r.handM>0&&!r.inside&&r.goalErrorM>0));
    assert.equal(verifyPlayback(ep,candidate).testedTicks,ep.frames.length);
    assert.equal(JSON.stringify(track.frames.map(r=>r.local)),before);
    assert.equal(authority(),start);
    assert.throws(()=>studySupport(ep,base,candidate,null),/unmodified/);
  }finally{actors.forEach(a=>a.release());}
});

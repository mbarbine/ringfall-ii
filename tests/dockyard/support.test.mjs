import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {preload,fittedActor} from '../../tools/grip-continuity.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {finish,bakeBase,fitTrack} from '../../tools/dockyard/native.js';
import {verifyPlayback} from '../../tools/dockyard/review.mjs';
import {connectedPath,measuredRamp,preferRamp} from '../../tools/dockyard/support-path.mjs';
import {supportPath,supportPlan,studySupport} from '../../tools/dockyard/support.mjs';

test('a clear link still has to reduce overlap without trading away intermediate poses',()=>{
  const route=(native,between,misses=0)=>({path:Array(10),misses,overlaps:{native,between}});
  const original=route(7,19);
  assert.equal(preferRamp(original,route(7,19)),false);
  assert.equal(preferRamp(original,route(2,19)),true);
  assert.equal(preferRamp(original,route(7,11)),true);
  assert.equal(preferRamp(original,route(2,20)),false);
  assert.equal(preferRamp(original,route(8,11)),false);
  assert.equal(preferRamp(original,route(0,0,1)),false);
  assert.equal(preferRamp(route(0,0,1),original),true);
  assert.equal(preferRamp(original,{path:null}),false);
  assert.throws(()=>preferRamp(original,{...original,path:Array(9)}),/timing/);
  assert.throws(()=>preferRamp(original,route(1,NaN)),/Incomplete/);
  assert.throws(()=>preferRamp(original,route(9,0)),/Incomplete/);
  assert.throws(()=>preferRamp(original,route(0,28)),/Incomplete/);
  assert.throws(()=>preferRamp(original,{...original,overlaps:null}),/Incomplete/);
});

const sample=(x,cost=0,angle=0)=>({i:0,k:1,offset:new Vector3(x,0,0),cost,
  q:[new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle)]});

test('a clean connection at native ticks can still improve between ticks',()=>{
  const a=sample(.01),b={...sample(.02),occupied:false},c={...sample(.03,.01),occupied:false};
  const d=sample(.015),e=sample(.025);
  const calls=[];
  const choice=measuredRamp([[a],[b,c],[{...d,occupied:false}],[e]],(p,q,t)=>{
    calls.push([p,q,t]);
    return p===b?2:0;
  });
  assert.deepEqual(choice.initialOverlaps,{native:0,between:2});
  assert.deepEqual(choice.overlaps,{native:0,between:0});
  assert.deepEqual(choice.linkOverlaps,[0,0,0]);
  assert.equal(choice.path[1],c);
  assert.equal(choice.misses,0);
  assert.equal(choice.attempts,2);
  assert.equal(choice.probes,5);
  assert.equal(calls.filter(([,q])=>q===e).length,1);
});

test('rejecting a new crossing never spends an inherited overlap as credit',()=>{
  const a=sample(.015),b={...sample(.017),occupied:true},c={...sample(.018,.01),occupied:false};
  const d=sample(.025),layers=[[a],[b,c],[d]];
  const blocked=measuredRamp(layers,(p,q)=>p===c?null:p===a&&q===b?1:0);
  assert.equal(blocked.path[1],b);
  assert.deepEqual(blocked.overlaps,{native:1,between:1});
  const trade=measuredRamp(layers,(p,q)=>q===c?2:p===b?1:0);
  assert.equal(trade.path[1],b);
  assert.deepEqual(trade.overlaps,{native:1,between:1});
  const better=measuredRamp(layers,p=>p===b?1:0);
  assert.equal(better.path[1],c);
  assert.deepEqual(better.overlaps,{native:0,between:0});
  const bounded=measuredRamp(layers,p=>p===b?1:0,1);
  assert.equal(bounded.path[1],b);
  assert.equal(bounded.attempts,1);
  assert.deepEqual(bounded.linkOverlaps,[0,1]);
  const held=measuredRamp(layers,()=>null);
  assert.equal(held.misses,2);
  assert.equal(held.overlaps,undefined);
  assert.throws(()=>measuredRamp([[a],[d],[b]],()=>0),/Missing native occupancy/);
  for(const missing of [-1,true,{},undefined,1.5,4,NaN])assert.throws(()=>measuredRamp(layers,()=>missing),/Missing link/);
});

test('a bad intermediate contact removes only that link and keeps the other endpoints',()=>{
  const a=sample(.03),b=sample(.032),c=sample(.034),d=sample(.033),alternate=sample(.04,.012);
  const probes=[];
  const result=connectedPath([[a],[b,alternate],[c],[d]],(from,to,j)=>{
    probes.push([from,to,j]);
    return !(from===a&&to===b);
  });
  assert.deepEqual(result.path,[a,alternate,c,d]);
  assert.equal(result.misses,0);
  assert.equal(result.attempts,2);
  assert.equal(probes.filter(([from,to])=>from===c&&to===d).length,1);
  assert.equal(result.probes,5);
});

test('identical endpoint objects at two times require two observations and a failed search stays visible',()=>{
  const a=sample(.01),b=sample(.02),other=sample(.015,.1);
  const rows=[[a],[b],[a],[b,other]];
  const measured=connectedPath(rows,(_from,to,t)=>!(t===2&&to===b));
  assert.equal(measured.misses,0);
  assert.equal(measured.path.at(-1),other);
  const held=connectedPath(rows,()=>false,1);
  assert.equal(held.misses,3);
  assert.equal(held.attempts,1);
  assert.equal(held.path.length,4);
  assert.deepEqual(connectedPath([[a],[],[b]],()=>true),{path:null,attempts:0,probes:0,misses:null});
  for(const limit of [NaN,1.2,0,65])assert.throws(()=>connectedPath(rows,()=>true,limit));
  assert.throws(()=>connectedPath(rows,()=>undefined),/Missing link/);
});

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
    const ramps=[report.entryLinks,...report.transitions];
    for(const r of ramps){
      assert.ok(r.overlaps.native<=r.initialOverlaps.native&&r.overlaps.between<=r.initialOverlaps.between);
      assert.equal(r.linkOverlaps.reduce((x,y)=>x+y,0),r.overlaps.between);
    }
    assert.equal(ramps.reduce((n,r)=>n+r.overlaps.between,0),report.sweep.transitionOverlaps);
    assert.equal(ramps.reduce((n,r)=>n+r.overlaps.native,0),report.unresolvedTransitions);
    assert.ok(ramps.some(r=>r.overlaps.between<r.initialOverlaps.between));
    assert.deepEqual(report.transitions.map(r=>[r.direction,r.side,r.connected]),[[-1,1,true],[1,-1,true],[1,1,true]]);
    assert.equal(report.sweep.loaded,36);
    assert.equal(report.sweep.transitions,144);
    assert.equal(report.sweep.loadedFailures,0);
    assert.equal(report.sweep.addedOverlaps,0);
    assert.equal(report.noNewSampledOverlap,true);
    assert.ok(report.sweep.minGapM>=.0006-1e-7&&report.sweep.maxGapM<=.004);
    assert.ok(report.sweep.minArmM>0&&report.sweep.minHandM>0);
    assert.ok(report.sweep.transitionOverlaps>0);
    assert.ok(report.holds.includes('between-tick transition overlaps'));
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
    const {targets}=report;
    assert.equal(targets.allowanceM,track.metrics.grip.peakGoalM+.001);
    assert.equal(targets.rows.length,2*(report.last-report.first+1));
    for(const {side,tick,goal,errorM,depthM,state} of targets.rows){
      const patch=track.frames[tick].players[ep.seat].grip.find(h=>h.name==='carry'&&h.side===side);
      assert.deepEqual(goal,patch.goal);
      assert.ok(Math.abs(errorM-patch.goalErrorM)<1e-7);
      assert.equal(depthM===null,['uncertain','boundary'].includes(state));
    }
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

test('a reversed size mismatch can clear both hands without exporting a new target',async()=>{
  const ids=['wrecking_ball','chad'];
  await preload(ids);
  const ep=simulate({ids,seat:1,approach:true}),actors=ids.map(fittedActor);
  try{
    const base=finish(bakeBase(ep,actors)),track=finish(fitTrack(ep,base,null));
    const before=JSON.stringify(track.frames.map(r=>r.local));
    const {report,candidate}=studySupport(ep,base,track,null);
    assert.ok(report.extended.includes(0));
    assert.ok(report.extended.includes(1));
    assert.deepEqual(report.paths,[true,true]);
    assert.equal(report.entryConnected,true);
    for(const t of report.transitions){
      assert.ok(t.overlaps);
      const {overlaps:a,initial:{overlaps:b}}=t;
      if(b)assert.ok(a.native<=b.native&&a.between<=b.between);
    }
    assert.equal(report.applied,true);
    assert.equal(report.candidate.pairs,14);
    assert.equal(report.candidate.afterIntersections,0);
    assert.equal(report.candidate.volume.after.buried,0);
    assert.equal(report.candidate.volume.after.uncertain,0);
    assert.equal(report.sweep.loaded,36);
    assert.equal(report.sweep.transitions,144);
    const retry=report.retried.find(row=>row.side===-1);
    assert.ok(retry?.improved);
    assert.ok(retry.previous>0 && retry.misses===0);
    assert.ok(retry.attempts>0 && retry.attempts<=64 && retry.probes>=6);
    assert.ok(retry.candidates.length===7 && retry.candidates.every(n=>n>0));
    assert.equal(report.sweep.loadedFailures,0);
    assert.equal(report.sweep.addedOverlaps,0);
    assert.ok(report.sweep.transitionOverlaps>0);
    assert.equal(report.noNewSampledOverlap,true);
    assert.equal(report.holds.includes('between-tick loaded contact'),report.sweep.loadedFailures>0);
    assert.equal(report.holds.includes('between-tick new transition overlap'),report.sweep.addedOverlaps>0);
    assert.ok(report.holds.includes('different support targets'));
    assert.equal(report.canPublish,false);assert.equal(report.trainingEligible,false);
    assert.equal(verifyPlayback(ep,candidate).testedTicks,ep.frames.length);
    assert.equal(JSON.stringify(track.frames.map(r=>r.local)),before);
  }finally{actors.forEach(a=>a.release());}
});

test('early entry competes on thirteen identical free frames and all quarter steps',async()=>{
  const ids=['chad','dale'];
  await preload(ids);
  const ep=simulate({ids,seat:0,approach:true}),actors=ids.map(fittedActor);
  const authority=()=>JSON.stringify(ep.frames.map(f=>[f.match,f.events,f.commands]));
  const tape=authority();
  try{
    const base=finish(bakeBase(ep,actors)),track=finish(fitTrack(ep,base,null));
    const before=JSON.stringify(track.frames.map(f=>f.local));
    assert.throws(()=>supportPlan(ep,base,track,{earlyEntry:'true'}),/entry choice/);
    const {report:r,candidate}=studySupport(ep,base,track,null,{earlyEntry:true});
    assert.equal(r.start,r.first-13);assert.equal(r.end,r.last+14);
    assert.equal(r.entryCandidates.length,8);
    assert.equal(r.sweep.loaded,36);
    assert.equal(r.sweep.loadedFailures,0);
    assert.equal(r.sweep.transitions,174);
    assert.equal(r.sweep.addedOverlaps,0);
    assert.equal(r.sweep.occupied.length,r.sweep.transitionOverlaps);
    assert.equal(r.applied,true);
    assert.equal(r.noNewSampledOverlap,true);
    const entries=[r.entryLinks,r.transitions.find(t=>t.direction<0)];
    for(const [k,{early,overlaps,linkOverlaps}] of entries.entries()){
      assert.equal(early.short,9);
      assert.equal(early.span,14);
      assert.equal(early.shortLinks.length,9);
      assert.deepEqual(early.beforeLinks.slice(0,9),early.shortLinks);
      assert.equal(early.beforeLinks.length,14);
      assert.equal(early.candidates.length,13);
      assert.ok(early.candidates.every(c=>c.total>0&&c.clear<=c.total));
      assert.ok(early.attempts>0&&early.attempts<=24);
      assert.equal(early.improved,true);
      assert.ok(overlaps.native<early.before.native&&overlaps.between<early.before.between);
      assert.ok(linkOverlaps.every((n,j)=>n<=early.beforeLinks[j]));
      const side=2*k-1;
      assert.equal(overlaps.between,r.sweep.occupied.filter(p=>p.side===side&&p.tick<r.first).length);
      assert.equal(overlaps.native,r.changes.filter(p=>p.side===side&&p.t<r.first&&
        (!p.armM||!p.handM||p.inside)).length);
    }
    assert.ok(r.sweep.occupied.length>0&&r.unresolvedTransitions>0);
    assert.ok(r.holds.includes('between-tick transition overlaps')&&r.holds.includes('transition overlaps'));
    assert.ok(r.holds.includes('different support targets'));
    assert.equal(r.canPublish,false);
    assert.equal(r.trainingEligible,false);
    assert.equal(verifyPlayback(ep,candidate).testedTicks,ep.frames.length);
    assert.equal(before,JSON.stringify(track.frames.map(f=>f.local)));
    assert.equal(authority(),tape);
  }finally{actors.forEach(a=>a.release());}
});

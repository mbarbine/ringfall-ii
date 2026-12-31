import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preload,fittedActor} from '../../tools/grip-continuity.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {finish,bakeBase,fitTrack} from '../../tools/dockyard/native.js';
import {approachTicks,solveApproach} from '../../tools/dockyard/arm-approach.mjs';
import {fitCoupled} from '../../tools/dockyard/coupled-grip.mjs';
import {studyEntry} from '../../tools/dockyard/tie-entry.mjs';
import {studyTie,tieWindow} from '../../tools/dockyard/tie-study.mjs';
import {verifyPlayback} from '../../tools/dockyard/review.mjs';
import {inspectInterval} from '../../tools/dockyard/interval.js';
import {hash} from '../../tools/dockyard/workspace.mjs';

test('four distinct tie roles must persist across one original transfer interval',()=>{
  const ids=['chad','dale'],base={actors:ids.map(id=>({id}))};
  function fixture(){
    const frames=[0,1,2,3].map(t=>({tick:t,match:{tick:t},local:ids.map(id=>({id})),
      geometry:[['collar','sleeve'],['shoulder','forearm']].map(names=>({
        hands:t===1||t===2?names.map((name,k)=>({name,side:k?1:-1})):[]
      }))}));
    return [{seat:0,frames:structuredClone(frames)},base,{variant:'transfer',frames}];
  }
  const w=tieWindow(...fixture());
  assert.throws(()=>solveApproach([]).next(),/Incomplete approach/);
  assert.throws(()=>fitCoupled({},w.links.slice(0,2),[],Array(18).fill(NaN)),/Invalid coupled/);
  assert.throws(()=>fitCoupled({},w.links.slice(1,3),[],Array(18).fill(0)),/Invalid coupled/);
  assert.equal(studyEntry(null,null,null,null,null,w).candidate,null);
  assert.throws(()=>studyTie(null,null,null,null,{entry:'yes'}),/entry choice/);
  assert.deepEqual([w.start,w.end,w.links.map(h=>[h.i,h.k])],[1,2,[[0,0],[1,1],[1,0],[0,1]]]);
  for(const mutate of [
    ep=>ep.reversal=true,ep=>ep.seat=1,ep=>ep.frames[2].geometry[1].hands.pop(),
    (ep,t)=>t.frames[1].geometry[0].hands[0].side=1,
    (ep,t)=>t.frames[2].geometry[1].hands[0].name='sleeve',
    (ep,t)=>t.frames[2].local[0].id='other',
    (ep,t)=>t.variant='experimental-tie',
    (ep,t)=>t.frames[2].geometry.forEach(g=>g.hands=[]),
    (ep,t)=>t.frames[0].geometry=t.frames[1].geometry
  ]){
    const args=fixture();
    mutate(args[0],args[2]);
    assert.throws(()=>tieWindow(...args),/tie|transfer/);
  }
});

for(const ids of [['chad','dale'],['wrecking_ball','chad'],['chelsea','wrecking_ball'],['dale','chelsea']])
for(const seat of [0,1])test('linked tie clears four sampled surfaces and preserves '+ids.join('/')+' seat '+seat,async()=>{
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    const ep=simulate({ids,seat,approach:true}),base=finish(bakeBase(ep,actors)),track=finish(fitTrack(ep,base,null));
    const source=()=>hash(JSON.stringify({authority:ep.frames.map(f=>[f.match,f.commands,f.events]),
      frames:track.frames.map(f=>[f.local,f.players.map(p=>p.grip),f.geometry])}));
    const initial=source(),snapshot=base.cache.save(),fits=actors.map(a=>a.qualification);
    const {candidate,report}=studyTie(ep,base,track,null,{entry:true});
    assert.deepEqual(base.cache.save(),snapshot);
    actors.forEach((a,i)=>assert.equal(a.qualification,fits[i]));
    assert.equal(report.canPublish,false);
    assert.equal(report.trainingEligible,false);
    assert.ok(report.holds.includes('experimental hand targets'));
    assert.ok(report.holds.includes('release unverified'));
    assert.equal(report.sampledClear,true);
    assert.equal(candidate.variant,'experimental-tie-entry');
    const {begin,before,after,trials,sampledClear}=report.entry;
    assert.equal(begin,report.start-approachTicks);
    assert.equal(sampledClear,true);
    assert.ok(before.samples.blocked>0);
    assert.equal(trials.at(-1).issue,null);
    assert.deepEqual(after.samples,{native:4*approachTicks,between:12*approachTicks,
      handCrossings:0,armCrossings:0,buried:0,uncertain:0,blocked:0});
    assert.ok(after.peakMoveM<=.25&&after.peakStepM<=.06&&after.peakStepRad<=.32&&after.peakTurnRad<=.72);
    assert.ok(after.peakWristStepM<before.peakWristStepM);
    assert.ok(after.minFlexRad>=.055-1e-6&&after.maxFlexRad<=2.70+1e-6);
    const {audit,start,end}=report;
    assert.deepEqual(audit.issues,[]);
    assert.ok(audit.minFlexRad>=.055-1e-6&&audit.maxFlexRad<=2.70+1e-6);
    for(const log of Object.values(report.routes))assert.equal(log.at(-1).blocked,null);
    assert.ok(audit.peakTravelM<=.125&&audit.peakTurnRad<=.54);
    assert.ok(audit.peakStepM<=.06&&audit.peakStepRad<=.32);
    assert.ok(audit.peakGoalErrorM>.04);
    for(const [part,count] of [[audit.native,4*(end-start+1)],[audit.between,12*(end-start)]]){
      assert.equal(part.before.samples,count);
      assert.ok(part.before.crossed>0);
      assert.equal(part.after.samples,count);
      assert.equal(part.after.clear,count);
      assert.deepEqual([part.after.crossed,part.after.enclosed,part.after.uncertain],[0,0,0]);
      assert.ok(part.after.minGapM>=.0006&&part.after.maxGapM<=.004);
      assert.ok(part.after.minHandM>=.0006&&part.after.minArmM>=.0006);
    }
    for(const [t,f] of candidate.frames.entries()){
      if(t<=begin||t>end){assert.deepEqual(f.local,track.frames[t].local);continue;}
      if(t<start){assert.ok(f.geometry.every(g=>!g.hands.length));continue;}
      for(const [i,p] of f.players.entries()){
        assert.deepEqual(p.grip.map(g=>g.goal),track.frames[t].players[i].grip.map(g=>g.goal));
        assert.ok(p.grip.every(g=>Number.isFinite(g.goalErrorM)&&g.residual>=g.originalResidual));
      }
    }
    for(const i of [0,1]){
      const sample=inspectInterval(ep,base,candidate.frames,end-1,3,i);
      assert.ok(sample.contacts.every(c=>c.state==='clear'));
    }
    assert.equal(verifyPlayback(ep,candidate).testedTicks,ep.frames.length);
    assert.equal(source(),initial);
  }finally{actors.forEach(a=>a.release());}
});

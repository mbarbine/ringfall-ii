import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {simulate} from '../../tools/dockyard/episode.js';
import {collect,validateEpisodes} from '../../tools/dockyard/dataset.mjs';
import {mediaTime,sampleReference,validatePacket} from '../../tools/dockyard/reference.js';
import {bakeFrame,rigCache,evaluate,links} from '../../tools/dockyard/fit.js';
import {fittedActor} from '../../tools/grip-continuity.mjs';

// A Git-verified source export can supply its exact detached commit. Normal
// checkouts retain the exporter’s original HEAD provenance requirement.
const revision=()=>{
  const supplied=process.env.FRWF_EVIDENCE_REVISION;
  if(supplied!==undefined){assert.match(supplied,/^[a-f0-9]{40}$/);return supplied;}
  return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
};

for(const seat of [0,1])for(const reversal of [false,true]){
  test('legal close start, both recoveries and deterministic replay '+seat+' / '+reversal,()=>{
    const ep=simulate({seat,reversal,approach:false});
    assert.deepEqual(ep,simulate({seat,reversal,approach:false}));
    assert.equal(ep.beat,reversal?10:71);
    assert.equal(ep.both,reversal?95:238+seat);
    assert.deepEqual(ep.frames.flatMap(r=>r.events.map(e=>e.type)),reversal?
      ['grip','reversal']:['grip','lift','throw']);
    const players=ep.frames.at(-1).match.players;
    assert.equal(players[seat].inputReceipts.at(-1).status,reversal?'canceled':'started');
    assert.equal(players[1-seat].hp<100,!reversal);
    assert.equal(ep.frames.at(-1).match.tick,ep.both+18);
  });
  test('full walk-in, original vs corrected GLBs '+seat+' / '+reversal,async()=>{
    const e=await collect({seat,reversal},revision());
    assert.equal(validateEpisodes([e]),1);
    assert.equal(e.beat,reversal?34:95);
    assert.equal(e.samples.filter(r=>r.events.some(x=>x.type==='throw')).length,reversal?0:1);
    const {engine,corrected}=e.quality;
    assert.ok(corrected.supported>0 && corrected.corrections>0);
    assert.ok(corrected.peakGapM<.001 && corrected.peakGapM<engine.peakGapM);
    for(const k of ['peakGripM','peakTravelM','penetrationM'])assert.ok(corrected[k]<=engine[k]+1e-6,k);
    assert.ok(corrected.handoff.peakLocalSpeed<=engine.handoff.peakLocalSpeed+1e-6);
    for(const r of e.samples)for(const p of r.participants){
      const c=r.corrected[p.slot];
      if(['thrown','down'].includes(p.mode))assert.deepEqual(c.bones,p.bones);
      for(const [u,v] of links){
        const length=b=>Math.hypot(...b[u].map((x,i)=>x-b[v][i]));
        assert.ok(Math.abs(length(c.bones)-length(p.bones))<1e-5);
      }
      for(const k of ['leftHand','rightHand','pelvis','head'])assert.deepEqual(c.bones[k],p.bones[k]);
    }
    if(!seat&&!reversal){
      assert.throws(()=>validateEpisodes([e,e]),/duplicate/);
      const bad=structuredClone(e);bad.samples[1].commands[0].x=0;
      assert.throws(()=>validateEpisodes([bad]),/lineage/);
      assert.throws(()=>validateEpisodes([{...e,training_eligible:true}]));
      const other=await collect({seat:1,reversal:true},revision());
      assert.throws(()=>validateEpisodes([e,{...other,split:'holdout'}]),/leakage/);
    }
  });
}

test('backward seek, arm guide, unknown side fallback, and unchanged authority',()=>{
  const ep=simulate(),actors=ep.options.ids.map(fittedActor),cache=rigCache(actors);
  try{
    const row=ep.frames[0],before=structuredClone(row);
    const original=bakeFrame(row,actors),snapshot=cache.save();
    for(const r of ep.frames.slice(1,29))bakeFrame(r,actors);
    cache.restore(snapshot);
    const b=original[0].bones;
    const guide={verifiedSides:true};
    for(const k of ['pelvis','head','leftHand'])guide[k]={x:200+b[k][0]*100,y:220-b[k][1]*100,kind:'manual'};
    guide.leftHand.x+=2;
    const p=evaluate(row,actors,'guided',[guide])[0];
    assert.equal(p.edits[0]?.basis,'inferred-2d-guide');
    assert.ok(p.edits[0].errorAfterPx<p.edits[0].errorBeforePx);
    cache.restore(snapshot);
    const q=evaluate(row,actors,'guided',[{...guide,verifiedSides:false}])[0];
    assert.deepEqual(q.bones,original[0].bones);
    assert.deepEqual(row,before);
  }finally{actors.forEach(a=>a.release());}
});

test('paired reference prevents cross-route, forged identity, unsupported source and expiry',()=>{
  const hash='4'.repeat(64),ep={beat:5,reversal:false,seat:0,hz:60};
  const actors=['A','B'].map(id=>({id,xyz:Array(15).fill([0,0,0]),points:Array(15).fill(null),
    fill:Array(15).fill('unknown')}));
  const p={schema:'frwf2.dockyard.reference.v1',source_sha256:hash,expires_at:'2099-01-01T00:00:00Z',
    event:'slam',seat:0,training_eligible:false,anchor:1,near:['unknown','unknown'],size:[640,480],
    rights_ref:'test',candidate_sha256:'b'.repeat(64),
    frames:[{index:0,synthetic:true,pts:null,time:null,source:null,actors},
      {index:1,synthetic:false,pts:12.4,time:2.4,source:48,actors}]};
  assert.equal(validatePacket(p,hash),p);
  assert.equal(mediaTime(5,ep,0,p),2.4);
  assert.equal(mediaTime(4,ep,0,p),null);
  assert.equal(mediaTime(6,ep,0,p),null);
  assert.equal(mediaTime(65,ep,2,null),3);
  assert.equal(sampleReference(p,{...ep,reversal:true},5),null);
  assert.equal(sampleReference(p,{...ep,seat:1},5),null);
  assert.throws(()=>validatePacket(p,hash,Date.parse(p.expires_at)));
  assert.throws(()=>validatePacket(p,'0'.repeat(64)));
  assert.throws(()=>validatePacket({...p,training_eligible:true},hash));
  const bad=structuredClone(p);bad.frames[1].actors=[...actors].reverse();
  assert.throws(()=>validatePacket(bad,hash));
});

import {validateIntake,reviewTime} from '../../tools/dockyard/reference.js';
test('an image bookmark follows VFR display time only, refusing a gap, invented pose or renewed scope',()=>{
  const hash='f'.repeat(64),now=100;
  const p={schema:'frwf2.dockyard.intake.v1',source_sha256:hash,mode:'image-only',expires_at:new Date(200).toISOString(),
    pose_frames:0,training_eligible:false,rig_binding:null,rights_verified:false,size:[320,180],
    windows:[{id:'early',start:1,marker:3,end:6,uncertainty:2}],pts_s:[4,4.02,4.04,4.1,4.66,4.7],
    flags:[{frame:4,reasons:['timestamp-gap']}]};
  assert.equal(validateIntake(p,hash,now),p);
  const cells=[null,[2,1],[1,1],[3,2],null,[2,1]];
  validateIntake({...p,cells},hash,now);
  for(const invalid of [cells.slice(1),cells.with(4,[1,1]),cells.with(1,[1,NaN])])
    assert.throws(()=>validateIntake({...p,cells:invalid},hash,now));
  assert.equal(reviewTime(p,0,-.02).frame,2);
  assert.equal(reviewTime(p,0,0).frame,3);
  assert.equal(reviewTime(p,0,.1),null);
  assert.equal(reviewTime(p,0,-.2),null);
  assert.equal(reviewTime(p,0,.56).frame,4);
  assert.equal(reviewTime(p,0,.8),null);
  assert.throws(()=>validateIntake(p,'d'.repeat(64),now));
  assert.throws(()=>validateIntake(p,hash,200));
  for(const bad of [{training_eligible:true},{rig_binding:{}},{pose_frames:1},{frames:[]},{native:{}},
    {rights_verified:true},{flags:[{frame:20}]},{pts_s:[4,4,5]},{windows:[{...p.windows[0],marker:4}]}])
    assert.throws(()=>validateIntake({...p,...bad},hash,now));
});

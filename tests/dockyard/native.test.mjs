import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,PerspectiveCamera} from 'three';
import {preload,fittedActor} from '../../tools/grip-continuity.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {bakeFrame,bakeReplay,dressPose,rigCache} from '../../tools/dockyard/fit.js';
import {bakeDonor,stuntPair,direction,chainCue,mapping,videoGuide} from '../../tools/dockyard/guide.js';
import {finish,bakeBase,fitTrack} from '../../tools/dockyard/native.js';
import {verifyPlayback} from '../../tools/dockyard/review.mjs';
import {compareMotion} from '../../tools/dockyard/quality.js';
import {cameraPath,overview} from '../../tools/dockyard/shots.js';
import {compareProjection,imageBearing} from '../../tools/dockyard/alignment.js';
import {hull,supportMargin,soleSeparation} from '../../tools/dockyard/geometry.js';
import {displayMatches,rasterMapping,validatePacket,referenceIndex} from '../../tools/dockyard/reference.js';

test('fitted footprint is a signed distance, including degenerate and outside support',()=>{
  const input=[[1,1],[0,0],[0,1],[.5,.5],[1,0],[0,0]],poly=hull(input);
  assert.deepEqual(poly,[[0,0],[1,0],[1,1],[0,1]]);
  assert.equal(supportMargin(poly,[.3,.7]),.3);
  assert.equal(supportMargin(poly,[2,2]),-Math.SQRT2);
  assert.equal(supportMargin(hull([[1,0],[1,2],[1,5]]),[1,1]),null);
  assert.equal(supportMargin([],[-1,0]),null);
});

test('sole clearance uses both sets of edge normals, including crossing, touch and missing footprints',()=>{
  const rect=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h]];
  const a=rect(0,0,1,1),b=rect(2,.4,1,1);
  assert.equal(soleSeparation(a,[]),null);
  assert.equal(soleSeparation(a,[a[0],a[0],a[1]]),null);
  assert.equal(soleSeparation(a,b),1);
  assert.equal(soleSeparation(b,a),1);
  assert.equal(soleSeparation(a,rect(1,.2,1,1)),0);
  assert.ok(soleSeparation(rect(0,.5,3,.2),rect(1,0,.1,2))<0);
  const corner=[[.9,1.2],[1.2,.9],[2,2]];
  assert.ok(soleSeparation(a,corner)>.07&&soleSeparation(corner,a)>.07);
});

test('anamorphic portrait is letterboxed with invertible evidence coordinates',()=>{
  const packet={size:[480,720],raster:{sample_aspect_ratio:'8:9',display_rotation_degrees:90}};
  assert.ok(displayMatches(packet,480,640));
  assert.ok(!displayMatches(packet,480,720));
  const map=rasterMapping(900,600,{videoWidth:480,videoHeight:640},packet);
  assert.equal(map.pixel(45,210),null);
  assert.deepEqual(map.pixel(map.x(240),map.y(360)),[240,360]);
});

const release=actors=>actors.forEach(a=>a.release());

test('chronological bake matches uninterrupted poseCard, including the turn beyond 90 degrees',()=>{
  const ep=simulate({seat:1}),a=ep.options.ids.map(fittedActor),b=ep.options.ids.map(fittedActor);
  try{
    for(const actor of a)actor.qualification={};
    finish(bakeReplay(ep,b,rigCache(b)));
    for(const row of ep.frames){
      const expected=bakeFrame(row,a);
      assert.deepEqual(row.players,expected,'tick '+row.match.tick);
    }
  }finally{release([...a,...b]);}
});

test('seeking restores facial performance, hair phase and fitted cloth from the original pair',()=>{
  const ep=simulate(),actors=ep.options.ids.map(fittedActor);
  const cache=rigCache(actors);
  const read=a=>{
    const {face}=a.surfaces[0],hair=a.hairMotion;
    const p=a.ringwear.cloth.geometry.attributes.position;
    return {mouth:face.mouth.value.toArray(),eyes:face.eyes.value.toArray(),teeth:face.teeth.visible,
      hair:hair.value.toArray(),clock:hair.clock.value,cloth:p.array.slice()};
  };
  try{
    const samples=new Map();
    for(const row of ep.frames.slice(0,125)){
      bakeFrame(row,actors);
      if([11,40,70,108].includes(row.match.tick))
        samples.set(row,{saved:cache.save(),expected:actors.map(read)});
    }
    for(const [row,{saved,expected}] of [...samples].reverse()){
      cache.restore(saved);
      dressPose(actors,row.match);
      assert.deepEqual(actors.map(read),expected,'appearance at '+row.match.tick);
      dressPose(actors,row.match,true);
      assert.ok(actors.every(a=>a.hairMotion.amplitude.value===0));
    }
  }finally{release(actors);}
});

test('source image influences a supported bearing. One locked projection is used for both variants',()=>{
  const axis=new Vector3(.3,.05,.1),start=axis.clone();
  const p=[{basis:'manual-2d',pixel:[45,35]},{basis:'manual-2d',pixel:[85,10]}];
  const radians=imageBearing(axis,...p,0);
  assert.ok(radians>0 && radians<=.23 && axis.y>start.y);
  assert.ok(Math.abs(axis.length()-start.length())<1e-10);
  assert.equal(imageBearing(axis,p[1],p[0],0),0);
  const players=[-1,1].map(x=>({bones:{head:[x,2,0],pelvis:[x,1,0],leftFoot:[x,0,0]}}));
  const points=players.map(({bones})=>Object.fromEntries(Object.entries(bones).map(([k,[x,y]])=>
    [k,{pixel:[200+40*x,100-40*y],basis:'test'}])));
  const bad=structuredClone(players);
  bad[1].bones.head[0]+=.1;
  const out=compareProjection({players},{points},bad,0);
  assert.equal(out.scalePxPerRigM,40);
  assert.ok(out.engineRmsPx<1e-9 && out.retargetRmsPx>1);
  assert.equal(compareProjection({players},{points:[points[0],{}]},bad,0),null);
});

test('evidence gaps, scene changes, unknown anatomy and degenerate directions fail closed',()=>{
  const a={from:{xyz:[0,0,0],basis:'A'},to:{xyz:[1,0,0],basis:'A'}};
  const b={from:a.from,to:{xyz:[.5,.5,0],basis:'B'}};
  const frames=[a,a,b,a].map((track,i)=>({points:[track],phase:i===2?'impact':'ready'}));
  const guide={kind:'scripted-donor',frames};
  assert.equal(direction(guide,1,0,'from','to').axis.y,0);
  frames[2].phase='ready';frames[2].segment=1;
  assert.equal(direction(guide,1,0,'from','to').axis.y,0);
  frames[1].points[0]={from:a.from};
  assert.equal(direction(guide,1,0,'from','to'),null);
  assert.equal(direction(guide,0,0,'from','from'),null);
  assert.throws(()=>mapping('unknown'));
  assert.equal(mapping('right')[5],'rightHand');
  assert.equal(mapping('left')[14],'rightFoot');
  assert.equal(videoGuide(simulate(),null),null);
});

test('a wrist dropout eases both links and never drives the elbow across the gap',()=>{
  const joint=(x,y,run=0)=>({xyz:[x,y,0],basis:'calibration-pixel',confidence:.97,run});
  const frames=Array.from({length:19},(_,t)=>({phase:'Recovery',points:[{
    shoulder:joint(0,0),elbow:joint(.31,0),
    ...([8,10].includes(t)?{}:{hand:joint(.36,.3,t>10?11:t>8?9:0)})}]}));
  const guide={kind:'compiled-video',frames,yaw:0};
  const sample=t=>chainCue(guide,t,0,'shoulder','elbow','hand');
  const full=sample(4).weight;
  assert.ok(full>.2&&sample(7).near.weight===full);
  assert.ok(0<sample(7).weight&&sample(7).weight<.2*full);
  assert.equal(sample(8),null);
  assert.ok(sample(9).weight<.03*full);
  assert.equal(sample(10),null);
  assert.equal(sample(11).weight,sample(7).weight);
  assert.equal(sample(14).weight,full);
  delete frames[14].points[0].shoulder;
  assert.equal(sample(14),null);
});

function fixture(ep){
  const names=mapping('left'),digest='b'.repeat(64),kind='manual_visible';
  const frames=Array.from({length:ep.both+1},(_,i)=>({
    index:i,source:i,pts:5+i/60,time:i/60,synthetic:false,segment:0,phase:'take',
    actors:['A','B'].map((id,r)=>({id,profile:ep.options.ids[r],depth:'normalized_authored_source_proxy',
      xyz:names.map((n,j)=>[.1*j,.1+r,0]),status:names.map(()=>kind),
      fill:names.map(()=>'observed_2d_with_authored_depth_and_rig_fit'),
      points:names.map((n,j)=>({kind:'manual',span:[i,i],duration_s:0,clip:'test',x:100+j*10,y:50+r*30}))}))
  }));
  const metrics={joint_jerk_rms_m_s3:12};
  return {schema:'frwf2.dockyard.reference.v1',rights_ref:'unit test',expires_at:'2099-01-01T00:00:00Z',
    source_sha256:digest,candidate_sha256:digest,job_fingerprint:digest,clip_id:'test',revision:'c'.repeat(40),
    training_eligible:false,seat:0,event:'slam',anchor:ep.beat,near:['left','right'],size:[320,180],
    frames,decoded_frames:frames.length,max_interpolation_s:.05,held_frames:[],
    quality:{status:'structural review only',clip:'test',frames:frames.length,rms_jerk_before:5,rms_jerk_after:3,
      source_window_metrics:{selected_supported:metrics,unsmoothed_fixed_supported:metrics}},
    native:{schema:'frwf2.dockyard.binding.v1',binding_sha256:digest,targets:ep.options.ids,approach:true,
      yawRadians:0,sourceKind:'synthetic',anchors:Object.fromEntries(ep.marks.map(m=>[m.label,m.tick]))}};
}

test('binding, support, exact PTS and posture are checked before transfer',()=>{
  const ep=simulate(),p=fixture(ep);
  validatePacket(p,p.source_sha256);
  const guide=videoGuide(ep,p);
  assert.equal(guide.frames[0].points[0].head.basis,'synthetic-projection');
  assert.equal(guide.frames[ep.beat].pts,5+ep.beat/60);
  assert.equal(guide.frames.at(-1),null);
  assert.equal(videoGuide({...ep,seat:1},p),null);
  assert.equal(videoGuide({...ep,reversal:true},p),null);
  assert.equal(videoGuide({...ep,approach:false},p),null);
  for(const breakIt of [
    q=>q.clip_id=q.quality.clip='G02',
    q=>q.training_eligible=true,
    q=>q.quality.rms_jerk_after=6,
    q=>q.quality.source_window_metrics.selected_supported={joint_jerk_rms_m_s3:13},
    q=>q.native.anchors.Lift=ep.beat,
    q=>q.near[0]='unknown',
    q=>q.frames[1].actors[0].status[5]='estimated_occluded',
    q=>q.frames[1].actors[0].points[2].duration_s=.1,
    q=>q.frames[1].actors[1].points[0].span[0]=0,
    q=>q.frames[2].time=1,
    q=>q.frames[1].synthetic=true,
    q=>q.frames[3].actors.reverse(),
    q=>q.frames[2].actors[1].xyz[0][0]=NaN
  ]){
    const bad=structuredClone(p);breakIt(bad);
    assert.throws(()=>validatePacket(bad,p.source_sha256),String(breakIt));
  }
  p.native.anchors['Both ready']=ep.beat+5;
  assert.throws(()=>referenceIndex(p,ep,0),/phase map/);
});

test('retiming cannot smooth across an occluded joint skipped between adjacent native ticks',()=>{
  const ep=simulate(),packet=fixture(ep);
  packet.native.anchors['Tie-up']=40;
  // 0 -> 0, 1 -> 2. The missing point at index 1 is never directly sampled.
  packet.native.anchors.Lift=60;
  packet.frames[1].actors[0].points[1]=null;
  packet.frames[1].actors[0].status[1]='estimated_occluded';
  packet.frames[0].actors[0].xyz[1]=[.1,.2,0];
  const guide=videoGuide(ep,packet);
  assert.equal(guide.frames[1].index,2);
  assert.ok(Math.abs(direction(guide,1,0,'pelvis','chest').axis.y)<1e-9);
  packet.expires_at='2000-01-01T00:00:00Z';
  assert.equal(videoGuide(ep,packet),null);
});

function checkLens(ep,track){
  for(const aspect of [.49,16/9]){
    const cam=new PerspectiveCamera(34,aspect,.01,100);
    const path=cameraPath(ep,aspect,34);
    for(const angle of [[.38,.22,1],[0,1,.005],[-.28,.19,-1]]){
      const dir=new Vector3(...angle).normalize();
      const {target,distance}=overview(ep,dir,aspect,cam.fov);
      cam.position.copy(target).addScaledVector(dir,distance);
      cam.lookAt(target);cam.updateMatrixWorld();
      for(const f of track.frames)for(const p of f.players)for(const xyz of Object.values(p.bones)){
        const v=new Vector3(...xyz).project(cam);
        assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,'fixed cut off body');
      }
    }
    assert.ok(path.some(r=>r.rate<1));
    for(const [t,{target,direction,distance}] of path.entries()){
      cam.position.copy(target).addScaledVector(direction,distance);
      cam.lookAt(target);cam.updateMatrixWorld();
      for(const p of track.frames[t].players)for(const xyz of Object.values(p.bones)){
        const v=new Vector3(...xyz).project(cam);
        assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,'framing at '+t);
      }
    }
  }
}

for(const ids of [['chelsea','wrecking_ball'],['dale','chelsea']])
  test('short stride and forward load stay supported on '+ids.join(' / '),async()=>{
    await preload(ids);
    const ep=simulate({ids,seat:0,approach:true}),actors=ids.map(fittedActor);
    try{
      const base=finish(bakeBase(ep,actors));
      const take=finish(fitTrack(ep,base,null)),{support,transfer}=take.metrics;
      assert.ok(ep.metrics.support.standingM.max>.006);
      assert.ok(support.standingM.max<=.006&&support.penetrationM<.001);
      assert.ok(support.gait.peakSlide<.001);
      assert.deepEqual(transfer.loadedTicks,ep.metrics.transfer.loadedTicks);
      assert.ok(transfer.loadedTicks.length>0);
      assert.ok(transfer.marginM.min>=.005);
      assert.deepEqual(take.comparison.holds,[]);
      assert.ok(take.comparison.unresolved.crossingPairs.collar>0);
      for(const t of transfer.loadedTicks){
        const boot=take.frames[t].geometry[0].boots;
        assert.ok(soleSeparation(boot[0].outline,boot[1].outline)>0);
      }
      verifyPlayback(ep,take);
    }finally{actors.forEach(a=>a.release());}
  });

for(const reversal of [false,true])test('fitted '+(reversal?'reversal':'slam')+' survives independent reverse playback',async()=>{
  await preload(stuntPair);
  const ep=simulate({reversal,seat:+reversal}),actors=ep.options.ids.map(fittedActor),donors=stuntPair.map(fittedActor);
  const input=ep.frames.map(r=>JSON.stringify([r.match,r.events,r.commands]));
  try{
    const guide=finish(bakeDonor(ep,donors)),base=finish(bakeBase(ep,actors));
    const raw=finish(fitTrack(ep,base,guide,{correct:false}));
    const track=finish(fitTrack(ep,base,guide));
    assert.equal(raw.variant,'guide');
    assert.equal(track.variant,'transfer');
    assert.equal(raw.frames.length,track.frames.length);
    assert.deepEqual(raw.frames.map(f=>f.index),track.frames.map(f=>f.index));
    assert.ok(raw.frames.every(f=>f.players.every(p=>p.edits.every(e=>Array.isArray(e.basis)))));
    assert.ok(track.metrics.handoffs.length>0);
    assert.ok(track.metrics.handoffs.every(h=>Number.isFinite(h.peakRig.rigMps)));
    assert.deepEqual(track.comparison.holds,[]);
    assert.ok(track.metrics.guideActorTicks>0);
    assert.equal(track.rigs[0].order.length,46);
    assert.notDeepEqual(track.rigs[0].lengths,track.rigs[1].lengths);
    assert.deepEqual(track.metrics.recovery.map(p=>p.ready),ep.ready);
    const {support,transfer}=track.metrics;
    assert.ok(support.penetrationM<.001 && support.standingM.max<.006);
    assert.ok(support.gait.peakSlide<.001 && support.gait.peakSlide<ep.metrics.support.gait.peakSlide);
    assert.ok(support.handHeightsM.min>-.001);
    assert.equal(transfer.forceN,null);
    assert.ok(transfer.bearingLead.samples>1);
    if(!reversal){
      assert.ok(support.flightM.max>.2 && transfer.riseM>.05);
      assert.ok(ep.metrics.transfer.marginM.max<0);
      assert.ok(transfer.marginM.min>.005);
      assert.deepEqual(transfer.unknownSupportTicks,[]);
      assert.deepEqual(transfer.outsideSupportTicks,[]);
      assert.equal(transfer.marginM.samples,transfer.loadedTicks.length);
      const rise=track.metrics.recovery[1];
      assert.ok(rise.lateBootSupport>=rise.riseStart && rise.riseStart>ep.beat);
      assert.ok(rise.riseNearestSoleM.max<.006);
      assert.deepEqual(rise.unbracedRiseTicks,[]);
      const b=rise.brace;
      assert.ok(b && b.ticks.length>=5 && b.ticks.at(-1)<rise.ready);
      assert.ok(b.ticks.every((n,k)=>n===b.ticks[0]+k));
      assert.ok(b.enginePalmFloorM.min>.02 && b.palmFloorM.max<.006 && b.palmFloorM.min>=0);
      assert.ok(b.peakDriftM<.003 && b.maxResidualM<.003 && b.bendRad.max<=1.6501);
      assert.equal(b.forceN,null);
      assert.equal(raw.metrics.recovery[1].brace,null);
      assert.ok(!track.comparison.holds.includes('brace'));
      assert.ok(ep.metrics.recovery[1].unbracedRiseTicks.length>0);
    }
    const {summary}=track.surfaces;
    const hold=summary[reversal?'waist':'carry'];
    assert.ok(hold.afterMaxM<.002);
    if(reversal)assert.ok(!hold.afterIntersections && hold.beforeIntersections>0);
    else assert.ok(hold.afterMaxM<.1*hold.beforeMaxM);
    for(const s of Object.values(summary))assert.deepEqual(s.newIntersectionTicks,[]);
    if(reversal){
      assert.throws(()=>finish(fitTrack(ep,base,guide,{surface:true})),/corrected Slam/);
      const stance=transfer.stance;
      assert.deepEqual(transfer.loadedTicks,ep.metrics.transfer.loadedTicks);
      assert.equal(transfer.loadedTicks.length,57);
      assert.equal(transfer.marginM.samples,57);
      assert.ok(transfer.marginM.min>.005);
      assert.ok(ep.metrics.transfer.outsideSupportTicks.length>0);
      assert.deepEqual(transfer.outsideSupportTicks,[]);
      assert.equal(stance.driftM.samples,57);
      assert.ok(stance.driftM.max<.003);
      assert.ok(ep.metrics.transfer.stance.driftM.max>.10);
      assert.ok(stance.opposedSeparationM.min>.01);
      assert.deepEqual(stance.opposedOverlapTicks,[]);
      assert.deepEqual(stance.partialTicks,[]);
      assert.deepEqual(stance.noOpposedSampleTicks,[]);
      for(const t of transfer.loadedTicks){
        const feet=track.frames[t].players[transfer.holder].edits.filter(e=>e.basis==='assumed-waist-support');
        assert.equal(feet.length,2);
      }
      for(const edit of [t=>t.loadedTicks.pop(),t=>t.marginM.min=-.1,t=>t.unknownSupportTicks.push(60),
        t=>t.stance.partialTicks.push(62),t=>t.stance.driftM.max=.012,t=>t.stance.opposedOverlapTicks.push(72),
        t=>t.stance.noOpposedSampleTicks.push(80)]){
        const failed=structuredClone(track.metrics);
        edit(failed.transfer);
        assert.ok(compareMotion(ep.metrics,failed).holds.some(m=>['bearing support','waist stance'].includes(m)));
      }
    }else{
      assert.ok(hold.afterIntersections>0,'Record the unresolved goal-locked crossings');
      assert.equal(hold.volume.before.samples,hold.pairs);
      assert.equal(hold.volume.after.samples,hold.pairs);
      assert.ok(hold.volume.before.buried>0&&hold.volume.before.missed>0);
      assert.ok(hold.volume.after.peakM>.01);
      assert.deepEqual(track.comparison.unresolved.interiorHands.carry,hold.volume.after);
      for(const row of track.surfaces.frames.flat()){
        for(const sample of [row.old,row.hit])for(const site of ['wrist','palm']){
          const landmark=sample.volume[site];
          assert.ok(Number.isFinite(landmark.winding)&&landmark.distanceM>=0);
        }
      }
      const pose=track.frames[65].local[0].bones;
      const locked=JSON.stringify(pose);
      const alternative=finish(fitTrack(ep,base,guide,{surface:true}));
      assert.equal(verifyPlayback(ep,alternative).testedTicks,ep.frames.length);
      const fit=alternative.comparison.surfaceFit;
      assert.ok(alternative.comparison.holds.includes('experimental wrist offsets'));
      assert.equal(fit.authoredGoalsPreserved,false);
      assert.ok(fit.maxWristM>.05&&fit.maxWristM<=.125);
      assert.ok(alternative.frames[38].players[0].grip.every(p=>p.bound&&p.residual>=p.originalResidual));
      for(const t of [38,65])for(const [i,p] of alternative.frames[t].players.entries()){
        for(const g of p.grip){
          const original=ep.frames[t].players[i].grip.find(old=>old.side===g.side);
          assert.equal(g.goal.length,3);
          assert.ok(Number.isFinite(g.goalErrorM));
          if(g.name==='carry')assert.equal(g.goalErrorM,g.residual);
          else{
            assert.deepEqual(g.goal,original.goal);
            assert.notEqual(g.goal,original.goal);
            assert.ok(g.goalErrorM<=g.residual+1e-6);
            assert.ok(Math.abs(original.goalErrorM-original.residual)<1e-6);
          }
        }
      }
      assert.equal(alternative.comparison.replacement_eligible,false);
      assert.equal(JSON.stringify(pose),locked);
      assert.deepEqual(alternative.frames[ep.beat].local,track.frames[ep.beat].local);
      for(const s of Object.values(alternative.surfaces.summary)){
        assert.equal(s.afterIntersections,0);
        assert.ok(s.afterMaxM<.003);
      }
      assert.throws(()=>finish(fitTrack(ep,base,guide,{correct:false,surface:true})),/corrected Slam/);
    }
    assert.deepEqual(ep.frames.map(r=>JSON.stringify([r.match,r.events,r.commands])),input);
    assert.equal(verifyPlayback(ep,track).testedTicks,ep.frames.length);
    checkLens(ep,track);
    const fail=structuredClone(track.metrics);
    fail.support.penetrationM=.01;
    fail.derivatives.body.rmsJerkMps3=ep.metrics.derivatives.body.rmsJerkMps3*2;
    assert.ok(compareMotion(ep.metrics,fail).holds.includes('floor'));
    assert.ok(compareMotion(ep.metrics,fail).holds.includes('body jerk'));
    const local=track.frames.at(-1).local[0];
    const q=local.bones[0];
    local.bones[0]=q.map(x=>-x);
    assert.throws(()=>verifyPlayback(ep,track),/quaternion/);
    local.bones[0]=q;
    const finger=track.rigs[0].order.findIndex(k=>k.startsWith('leftIndex'));
    local.bones[finger]=new Quaternion(...local.bones[finger]).multiply(
      new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.04)).toArray();
    assert.throws(()=>verifyPlayback(ep,track),/mismatch/);
  }finally{release([...actors,...donors]);}
});

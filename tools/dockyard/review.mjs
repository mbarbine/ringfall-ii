// Node half of pipeline.py. No media fetching, uploads or live game hooks.
import {createHash} from 'node:crypto';
import {REVISION,Quaternion,Vector3} from 'three';
import {buildFittedActor,exportFittedRig} from '../refinement-video/native-fit.mjs';
import {auditPair} from './bridge.mjs';
import {replayNativeTape} from '../refinement-video/runtime-adapter.mjs';
import {fittedActor} from '../grip-continuity.mjs';
import {simulate} from './episode.js';
import {episodeData,features,validateEpisodes} from './dataset.mjs';
import {bakeFrame,joints} from './fit.js';
import {bakeDonor,mapping,stuntPair,videoGuide} from './guide.js';
import {bindGeometry,describeRig,measurePose} from './geometry.js';
import {bakeBase,fitTrack,finish,applyPose} from './native.js';
import {validatePacket} from './reference.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function authorityProof(runtime,ep,hashes){
  const {telemetry,source}=runtime;
  const t=telemetry.createMatchTelemetry();
  for(const row of ep.frames.slice(1))telemetry.observeMatch(t,row.match);
  const record=telemetry.finishMatchRecord(t,ep.frames.at(-1).match,['proxy','proxy']);
  const run={tape:{schema:'frwf2.native-input-fixture.v1',revision:source.revision,timebase:60,
    options:ep.options,inputs:ep.frames.slice(1).map(r=>({tick:r.match.tick,commands:r.commands})),
    training_eligible:false},record,events:ep.frames.flatMap(r=>r.events),
    frames:hashes.map(state_sha256=>({state_sha256}))};
  return replayNativeTape(runtime,run);
}

// Reconstruct every tick in reverse on a different pair. Verify all 46
// locals, all body and digit world transforms, root/pivot and fitted skin.
export function verifyPlayback(ep,track){
  const actors=ep.options.ids.map(fittedActor);
  let maxWorldM=0,maxAngleRad=0,maxSkinM=0;
  const {rigs,frames}=track;
  try{
    if(frames.length!==ep.frames.length||rigs.length!==2)throw Error('Incomplete native playback');
    const probes=actors.map(bindGeometry);
    for(const [i,a] of actors.entries()){
      if(hash(describeRig(a,probes[i]))!==hash(rigs[i]))throw Error('Different fitted skeleton');
      a.qualification={};
    }
    bakeFrame(ep.frames[0],actors);
    for(let t=frames.length-1;t>=0;t--){
      const {tick,local,players,geometry,world}=frames[t];
      if(tick!==t||local.length!==2||players.length!==2)throw Error('Incomplete playback sample');
      for(const [i,a] of actors.entries()){
        const l=local[i],prev=frames[t-1]?.local[i];
        if(l.root.p.some((x,k)=>x!==ep.frames[t].players[i].root[k]))throw Error('Root translation changed');
        const qs=r=>[r.root.q,r.pivot.q,...r.bones];
        const prior=prev?qs(prev):null;
        for(const [k,q] of qs(l).entries()){
          if(q.length!==4||!q.every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>1e-6||
             prior&&new Quaternion(...q).dot(new Quaternion(...prior[k]))<-1e-9)
            throw Error('Invalid quaternion or sign discontinuity');
        }
        for(const [j,n] of [l.root,l.pivot].entries()){
          const expected=ep.frames[t].anchors[i][j];
          if(n.p.some((x,k)=>x!==expected[k])||new Quaternion(...n.q).angleTo(new Quaternion(...expected.slice(3)))>1e-6)
            throw Error('Presentation moved root or pivot');
        }
        applyPose(a,rigs[i],l);
        for(const [k,name] of rigs[i].order.entries()){
          const p=a.bones[name].getWorldPosition(new Vector3());
          const q=a.bones[name].getWorldQuaternion(new Quaternion());
          const expected=world[i][k];
          maxWorldM=Math.max(maxWorldM,p.distanceTo(new Vector3().fromArray(expected)));
          maxAngleRad=Math.max(maxAngleRad,q.angleTo(new Quaternion().fromArray(expected,3)));
        }
        for(const j of joints){
          const p=a.bones[j].getWorldPosition(new Vector3());
          const q=a.bones[j].getWorldQuaternion(new Quaternion());
          maxWorldM=Math.max(maxWorldM,p.distanceTo(new Vector3(...players[i].bones[j])));
          maxAngleRad=Math.max(maxAngleRad,q.angleTo(new Quaternion(...players[i].orientations[j])));
        }
      }
      const rebuilt=measurePose(actors,probes,ep.frames[t],players);
      for(const [i,g] of rebuilt.entries()){
        const recorded=geometry[i];
        if(recorded.hands.length!==g.hands.length)throw Error('Missing contact sample');
        const values=r=>[...r.boots.map(b=>b.y),r.supportArea.marginM??-10,...r.handFloor,...r.hands.map(h=>h.gap)];
        const expected=values(recorded);
        maxSkinM=Math.max(maxSkinM,...values(g).map((y,k)=>Math.abs(y-expected[k])));
      }
    }
    if(!(maxWorldM<1e-6&&maxAngleRad<1e-5&&maxSkinM<1e-5))
      throw Error('Cold seek mismatch '+JSON.stringify({maxWorldM,maxAngleRad,maxSkinM}));
    return {testedTicks:frames.length,direction:'reverse',maxWorldM,maxAngleRad,maxSkinM,
      scope:'Root, pivot, 46 local rotations and 46 world transforms per actor, CPU boots, support margin, hand floor and bearing gaps'};
  }finally{actors.forEach(a=>a.release());}
}

function sourceLedger(packet,guide,frames){
  const {frames:refs,...lineage}=guide;
  if(!packet)return {...lineage,measured3d:false,basis:'original roster, separate legal scripted replay'};
  const counts={manual2d:0,inferred2d:0,synthetic2d:0,missing:0};
  const distinct=new Set(),aligned=[];
  for(const [t,f] of frames.entries()){
    const ref=refs[t];
    if(ref)distinct.add(ref.index);
    if(f.projection)aligned.push(f.projection);
    for(const i of [0,1])for(const name of mapping('left')){
      const p=ref?.points[i][name];
      if(!p)counts.missing++;
      else if(packet.native.sourceKind==='synthetic')counts.synthetic2d++;
      else if(p.basis.startsWith('manual-'))counts.manual2d++;
      else counts.inferred2d++;
    }
  }
  const meanRms=key=>aligned.length?aligned.reduce((x,v)=>x+v[key],0)/aligned.length:null;
  return {...lineage,measured3d:false,counts,unit:'mapped authority actor-joint ticks, including repeats',
    uniqueCandidateTicks:distinct.size,allCandidateTicks:packet.frames.length,decoded:packet.decoded_frames,
    weakPerspective:{alignedTicks:aligned.length,meanEngineRmsPx:meanRms('engineRmsPx'),
      meanRetargetRmsPx:meanRms('retargetRmsPx')},binding:packet.native,reference_sha256:hash(packet)};
}

function verifyAnatomy(rigs,inspection,near){
  for(const [i,r] of rigs.entries()){
    const src=inspection[i];
    if(r.id!==src.profile_id||src.native_joint_count!==r.order.length||
      src.native_joint_names.join()!==r.order.join()||
      src.canonical_joint_order.map(key=>src.canonical_to_native[key]).join()!==mapping(near[i]).join())
      throw Error('Original GLB and fitted native skeleton disagree');
  }
}

export async function review(runtime,fitted,inspection,options,packet,expires){
  if(packet&&expires!==packet.expires_at)throw Error('Nonrenewing job deadline required');
  const ep=simulate(options),revision=runtime.source.revision;
  const hashes=ep.frames.map(row=>hash(row.match));
  const actors=[],donors=[],receipts=[];
  try{
    for(const [i,id] of ep.options.ids.entries()){
      const built=await buildFittedActor(fitted,id);
      actors.push(built.actor);
      const receipt=exportFittedRig(fitted,built,{nearSide:packet?.near[i]??'left'});
      if(receipt.source_identity.asset.sha256!==inspection[i].asset.sha256||
         receipt.near_side!==inspection[i].near_side||receipt.source_identity.revision!==revision)
        throw Error('Cross-wired native asset');
      receipts.push(receipt);
    }
    let guide;
    if(packet){
      validatePacket(packet,packet.source_sha256);
      guide=videoGuide(ep,packet);
      if(!guide)throw Error('Incompatible reviewed binding');
    }else{
      for(const id of stuntPair)donors.push((await buildFittedActor(fitted,id)).actor);
      guide=finish(bakeDonor(ep,donors));
    }
    const base=finish(bakeBase(ep,actors));
    verifyAnatomy(base.rigs,inspection,packet?.near??['left','left']);
    const raw=finish(fitTrack(ep,base,guide,{correct:false}));
    const track=finish(fitTrack(ep,base,guide,{surface:options.surfaceFit??false}));
    if(!track.metrics.guideActorTicks)throw Error('No eligible motion to retarget');
    const episode=episodeData(ep,revision,hashes);
    validateEpisodes([episode]);
    const proof=authorityProof(runtime,ep,hashes);
    const playback=verifyPlayback(ep,track);
    const guidePlayback=verifyPlayback(ep,raw);
    const {frames:surfaces,summary,basis}=track.surfaces;
    const {score,artifacts}=await auditPair(fitted,receipts,ep,track,raw,guide,expires,episode.sha256);
    const source=sourceLedger(packet,guide,track.frames);
    const uncorrectedSource=sourceLedger(packet,guide,raw.frames);
    const samples=[];
    for(const [t,row] of track.frames.entries()){
      const ref=guide.frames[t],tick=episode.samples[t];
      const participants=row.players.map((p,i)=>{
        const kin=features(p,samples.at(-1)?.participants[i]);
        const {bones,orientations,velocities,accelerations,angular,edits,grip}=kin;
        return {id:p.id,bones,orientations,velocities,accelerations,angular,edits,grip,
          ready:p.mode==='ready',local:row.local[i],skin:row.geometry[i],
          engineSkin:ep.frames[t].geometry[i],guide:ref?.points[i]??null};
      });
      samples.push({tick:t,surfaces:surfaces[t],guideSurfaces:raw.surfaces.frames[t].map(x=>x.hit),
        guideProjection:raw.frames[t].projection,authority:tick.authority,phase:tick.phase,guideIndex:row.index,
        pts:ref?.pts??null,sourceFrame:ref?.source??null,projection:row.projection,participants});
    }
    const common={revision,gripPolicy:options.surfaceFit?'experimental-surface':'preserve-goals',episode_sha256:episode.sha256,hz:60,training_eligible:false,
      replacement_eligible:false,expires_at:expires,source};
    const motion={schema:'frwf2.dockyard.fitted-track.v1',...common,rigs:track.rigs,samples,
      units:'m, s, xyzw local and world, Y up Z forward, rad/s. Velocity and acceleration use backward differences.',
      confidence:null,calibration:null,contact:'Sampled skin gaps plus finite triangle flags on selected regions. No measured 3D, body forces or collision truth.'};
    const report={schema:'frwf2.dockyard.fitted-review.v1',...common,proof,playback,three:REVISION,
      options:ep.options,seat:ep.seat,marks:ep.marks,ready:ep.ready,beat:ep.beat,
      guided:{playback:guidePlayback,surfaces:raw.surfaces.summary,comparison:raw.comparison,
        source:uncorrectedSource,metrics:raw.metrics},surfaces:{summary,basis},skin:score,engine:ep.metrics,retarget:track.metrics,comparison:track.comparison,
      authorityEvents:ep.frames.flatMap(r=>r.events),motion_sha256:createHash('sha256').update(JSON.stringify(motion)+'\n').digest('hex')};
    if(packet)validatePacket(packet,packet.source_sha256);
    return {episode,motion,report,...artifacts};
  }finally{[...actors,...donors].forEach(a=>a.release());}
}

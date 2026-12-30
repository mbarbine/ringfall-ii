// Shared browser/Node bridge. Bake poseCard exactly once in replay order.
// Every candidate starts from an immutable corresponding native tick.
import {Quaternion,Vector3} from 'three';
import {audit,bakeReplay,inspect,links,rigCache} from './fit.js';
import {bindGeometry,describeRig,measurePose} from './geometry.js';
import {compareProjection} from './alignment.js';
import {summarize,compareMotion} from './quality.js';
import {checkSurfaces} from './surface.mjs';
import {planGrip,planSkin,applySkin} from './grip.js';
import {plantPlan,solvePair} from './retarget.js';

export function finish(iterator){
  let state;
  do{state=iterator.next();}while(!state.done);
  return state.value;
}

function rotation(q,prev){
  const xyzw=q.toArray();
  if(!xyzw.every(Number.isFinite)||Math.abs(q.lengthSq()-1)>1e-6)throw Error('Invalid native orientation');
  if(prev && q.dot(new Quaternion(...prev))<0)return xyzw.map(x=>-x);
  return xyzw;
}

function locals(actor,rig,player,previous){
  const transform=(node,p)=>({p:node.position.toArray(),q:rotation(node.quaternion,p?.q)});
  const bones=rig.bind.map(({name,position},k)=>{
    const bone=actor.bones[name];
    if(!bone.position.equals(new Vector3(...position)))throw Error('Changed local offset '+name);
    return rotation(bone.quaternion,previous?.bones[k]);
  });
  for(const [k,[from,to]] of links.entries()){
    const d=new Vector3(...player.bones[from]).distanceTo(new Vector3(...player.bones[to]));
    if(!Number.isFinite(d)||Math.abs(rig.lengths[k]-d)>1e-6)throw Error('Changed fitted length '+to);
  }
  const morphs=[];
  actor.root.traverse(n=>{
    if(n.morphTargetInfluences?.length)morphs.push({name:n.name,weights:[...n.morphTargetInfluences]});
  });
  return {id:actor.id,morphs,root:transform(actor.root,previous?.root),pivot:transform(actor.pivot,previous?.pivot),bones};
}

// Deterministic random access on a freshly fitted skeleton or a snapshot
// with its original facial morphs, ringwear and shader state restored.
export function applyPose(actor,rig,local){
  if(local.id!==actor.id||rig.id!==actor.id||local.bones.length!==rig.order.length)
    throw Error('Wrong fitted playback rig');
  for(const key of ['root','pivot']){
    actor[key].position.fromArray(local[key].p);
    actor[key].quaternion.fromArray(local[key].q);
  }
  rig.order.forEach((name,k)=>actor.bones[name].quaternion.fromArray(local.bones[k]));
  let index=0;
  actor.root.traverse(n=>{
    if(!n.morphTargetInfluences?.length)return;
    const entry=local.morphs[index++];
    if(!entry||entry.name!==n.name||entry.weights.length!==n.morphTargetInfluences.length||
      !entry.weights.every(Number.isFinite))throw Error('Changed skin morph inventory');
    entry.weights.forEach((v,k)=>n.morphTargetInfluences[k]=v);
  });
  if(index!==local.morphs.length)throw Error('Unexpected fitted morph');
  actor.root.updateMatrixWorld(true);
}

// Index by the fitted bone order. Keep independent FK witnesses in memory
// for the cold playback test, including all 30 finger joints.
function worldPose(actor,rig){
  const p=new Vector3(),q=new Quaternion();
  return rig.order.map(name=>{
    const b=actor.bones[name];
    return [...b.getWorldPosition(p).toArray(),...b.getWorldQuaternion(q).toArray()];
  });
}

// Re-measure directly from both fitted skeletons. A detached replacement
// grip uses the identical local transforms, FK and goal residual accounting.
export function capturePair({actors,probes,rigs},row,edits,guide,previous){
  const t=row.match.tick;
  const players=actors.map((a,i)=>inspect(a,row.match.players[i],actors[1-i],edits[i]));
  const geometry=measurePose(actors,probes,row,players);
  const local=actors.map((a,i)=>locals(a,rigs[i],players[i],previous?.local[i]));
  const source=guide?.frames[t]??null;
  const projection=compareProjection(row,source,players,guide?.yaw);
  const world=actors.map((a,i)=>worldPose(a,rigs[i]));
  return {tick:t,players,geometry,local,world,projection,index:source?.index??null};
}

function* progress(iterator,start,scale){
  for(;;){
    const {value,done}=iterator.next();
    if(done)return value;
    yield start+scale*value;
  }
}

export function* bakeBase(ep,actors){
  if(actors.length!==2||actors.some((a,i)=>a.id!==ep.options.ids[i]))throw Error('Wrong target pair');
  for(const a of actors)a.qualification={};
  const probes=actors.map(bindGeometry),cache=rigCache(actors);
  const rigs=actors.map((a,i)=>describeRig(a,probes[i]));
  yield* progress(bakeReplay(ep,actors,cache,row=>{
    row.geometry=measurePose(actors,probes,row,row.players);
    row.local=actors.map((a,i)=>locals(a,rigs[i],row.players[i],ep.frames[row.match.tick-1]?.local?.[i]));
    row.world=actors.map((a,i)=>worldPose(a,rigs[i]));
    row.anchors=actors.map(a=>[a.root,a.pivot].map(n=>[...n.position.toArray(),...n.quaternion.toArray()]));
  }),0,.55);
  ep.original=audit(ep.frames);
  ep.corrected=audit(ep.frames.map(r=>({match:r.match,players:r.fixed})));
  ep.metrics=summarize(ep,ep.frames,ep.original);
  const base={actors,cache,probes,rigs,steps:plantPlan(ep,actors,cache)};
  base.grip=yield* progress(planGrip(ep,base),.55,.45);
  return base;
}

// The uncorrected branch uses the same moment, actors, direction filters
// and cue masks. It omits presentation footwork, grip and recovery repairs.
export function* fitTrack(ep,base,guide,{correct=true,surface=false}={}){
  if(surface&&(!correct||ep.reversal))throw Error('Skin study requires a corrected Slam');
  if(surface&&!base.skin)base.skin=yield* progress(planSkin(ep,base),0,.45);
  const {actors,cache,probes,rigs,steps}=base;
  const frames=[],entry=ep.marks.find(m=>m.label==='Tie-up').tick;
  let release=null;
  if(ep.reversal){
    cache.restore(ep.frames[ep.both].snapshot);
    release={tick:ep.both,q:actors.map(a=>Object.fromEntries(
      Object.entries(a.bones).map(([name,b])=>[name,b.quaternion.clone()])))};
  }
  if(guide && guide.frames.length!==ep.frames.length)throw Error('Incomplete correspondence');
  for(const [t,row] of ep.frames.entries()){
    cache.restore(row.snapshot);
    const edits=[[],[]];
    solvePair(row,actors,probes,steps[t],guide,release,edits,base.grip[t],entry,correct);
    if(surface)applySkin(actors,base.skin[t],edits);
    frames.push(capturePair(base,row,edits,guide,frames[t-1]));
    yield (surface?.45:0)+(surface?.35:.8)*(t+1)/ep.frames.length;
  }
  const quality=audit(frames.map((r,i)=>({match:ep.frames[i].match,players:r.players})));
  const metrics=summarize(ep,frames,quality);
  const comparison=compareMotion(ep.metrics,metrics);
  if(surface){
    const moves=frames.flatMap(row=>row.players.flatMap(p=>p.edits.filter(e=>e.basis==='experimental-surface-fit')));
    comparison.surfaceFit={samples:moves.length,maxWristM:Math.max(0,...moves.map(e=>Math.hypot(...e.offset))),
      maxPalmM:Math.max(0,...moves.map(e=>e.palmM)),authoredGoalsPreserved:false};
    comparison.holds.push('experimental wrist offsets');
  }
  const surfaces=yield* progress(checkSurfaces(ep,base,{frames},applyPose),.8,.2);
  for(const [name,s] of Object.entries(surfaces.summary)){
    if(s.newIntersectionTicks.length||s.afterMaxM>s.beforeMaxM+.001)
      comparison.holds.push(name+' triangle regression');
  }
  // A non-regressing fit may still contain original crossings or an
  // authority-relative snap. Keep these visible independently of holds.
  const warnings=metrics.alerts.filter(a=>a.code==='suspected-pose-handoff-snap');
  comparison.unresolved={
    interiorHands:Object.fromEntries(Object.entries(surfaces.summary)
      .filter(([,s])=>s.volume.after.buried||s.volume.after.uncertain)
      .map(([name,s])=>[name,s.volume.after])),
    crossingPairs:Object.fromEntries(Object.entries(surfaces.summary)
      .filter(([,v])=>v.afterIntersections>0).map(([key,v])=>[key,v.afterIntersections])),
    handoffs:warnings.map(w=>{
      const transition=metrics.handoffs.find(x=>x.tick===w.tick&&x.slot===w.slot);
      return {tick:w.tick,slot:w.slot,bone:w.bone,gameLocalMps:w.localMetersPerSecond,
        facingChangeRad:transition?.gameFacingRad??null,rigChangeRad:transition?.fittedTurnRad??null,
        fastestRig:transition?.peakRig??null,fastestWorld:transition?.peakWorld??null};
    })
  };
  cache.restore(ep.frames[0].snapshot);
  return {rigs,frames,quality,metrics,comparison,surfaces,variant:surface?'surface':correct?'transfer':'guide'};
}

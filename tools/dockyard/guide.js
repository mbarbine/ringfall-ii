// One canonical joint order for both v2 video candidates and the animated
// cross-roster control. Source/world positions are NEVER simulation input.
import {Vector3} from 'three';
import {smooth} from '../../src/motion.js';
import {imageBearing} from './alignment.js';
import {simulate} from './episode.js';
import {bakeFrame} from './fit.js';
import {sampleReference} from './reference.js';

export const stuntPair=['chelsea','wrecking_ball'];
const up=new Vector3(0,1,0);
export function mapping(near){
  if(!['left','right'].includes(near))throw Error('Explicit anatomical sides required');
  const sides=near==='left'?['left','right']:['right','left'];
  return ['pelvis','chest','head',
    ...sides.flatMap(s=>['UpperArm','Forearm','Hand'].map(k=>s+k)),
    ...sides.flatMap(s=>['Thigh','Shin','Foot'].map(k=>s+k))];
}

// Key event correspondence is explicit. Only the source lookup is retimed.
export function* bakeDonor(ep,actors){
  const demo=simulate({ids:actors.map(a=>a.id),seat:ep.seat,reversal:ep.reversal,approach:ep.approach});
  const anchors=[[0,0]];
  for(const mark of ep.marks){
    if(!mark.tick)continue;
    const other=demo.marks.find(m=>m.label===mark.label);
    if(!other)throw Error('Mismatched donor phases');
    anchors.push([mark.tick,other.tick]);
  }
  anchors.push([ep.frames.length-1,demo.frames.length-1]);
  const order=mapping('left');
  const samples=[];
  for(const [i,row] of demo.frames.entries()){
    if(!i)actors.forEach(a=>a.qualification={});
    const players=bakeFrame(row,actors);
    samples.push(players.map(p=>order.map(k=>p.bones[k])));
    yield (i+1)/demo.frames.length;
  }
  let phase=1;
  const frames=ep.frames.map((_,t)=>{
    while(t>anchors[phase][0])phase++;
    const [a,b]=anchors[phase-1],[c,d]=anchors[phase];
    const index=Math.round(b+(t-a)*(d-b)/(c-a));
    return {index,phase:demo.frames[index].phase,points:samples[index].map(list=>Object.fromEntries(order.map((name,k)=>
      [name,{xyz:list[k],basis:'scripted-donor'}])))};
  });
  return {kind:'scripted-donor',actors:demo.options.ids,anchors,frames};
}

// Explicitly opted-in v2 guides require the reviewed anatomical, spatial and
// event binding. A decoded image alone never supplies a 3D or contact target.
export function videoGuide(ep,packet){
  const spec=packet?.native;
  if(!spec||!(Date.parse(packet.expires_at)>Date.now())||packet.quality?.status!=='structural review only'||packet.clip_id==='G02'||
    packet.seat!==ep.seat||packet.event!==(ep.reversal?'reversal':'slam')||
    packet.near.some(side=>side==='unknown')||spec.approach!==ep.approach||
    spec.targets.some((id,i)=>id!==ep.options.ids[i]))return null;
  // Rates above 1 can skip whole candidate frames. A gap in any skipped
  // joint must split its smoothing window even if both sampled ends exist.
  const starts=packet.frames.map(()=>[[],[]]);
  for(const [n,f] of packet.frames.entries()){
    const prev=packet.frames[n-1];
    for(const [i,a] of f.actors.entries())for(const [j,p] of a.points.entries()){
      if(!p)continue;
      starts[n][i][j]=!p.break_before&&prev?.actors[i].points[j]&&prev.phase===f.phase&&prev.segment===f.segment?
        starts[n-1][i][j]:n;
    }
  }
  const frames=ep.frames.map((_,t)=>{
    const ref=sampleReference(packet,ep,t);
    if(!ref||ref.synthetic||ref.time===null||ref.hold)return null;
    const points=ref.actors.map((a,i)=>{
      const names=mapping(packet.near[i]),out={};
      for(const [j,p] of a.points.entries()){
        if(!p)continue;
        const xyz=new Vector3(...(a.fittedXYZ??a.xyz)[j]).applyAxisAngle(up,spec.yawRadians).toArray();
        out[names[j]]={xyz,pixel:[p.x,p.y],run:starts[ref.index][i][j],basis:spec.sourceKind==='synthetic'?'synthetic-projection':p.kind==='manual'?'manual-2d-authored-depth':'inferred-2d-authored-depth'};
      }
      return out;
    });
    return {points,index:ref.index,phase:ref.phase,segment:ref.segment,pts:ref.pts,source:ref.source};
  });
  return {kind:spec.sourceKind==='synthetic'?'synthetic-video-proxy':'verified-job-proxy',actors:packet.frames[0].actors.map(a=>a.id),frames,
    yaw:spec.yawRadians,anchors:spec.anchors,clip:packet.clip_id,expiry:packet.expires_at,source:packet.source_sha256,
    nativeSource:packet.nativeSource??null,candidate:packet.candidate_sha256,job:packet.job_fingerprint,rights:packet.rights_ref};
}

// Suppress isolated one-frame impulses around missing evidence. Never sample
// positions from a different frame to fill an absent joint.
export function direction(guide,t,i,from,to){
  const sample=guide?.frames[t],track=sample?.points[i];
  if(!track?.[from]||!track[to])return null;
  const a=track[from],b=track[to],axis=new Vector3(...b.xyz).sub(new Vector3(...a.xyz));
  if(axis.length()<.025||axis.length()>1.4)return null;
  const donor=guide.kind==='scripted-donor';
  let weight=donor?.58:a.basis===b.basis && a.basis.startsWith('manual-')?.36:.22;
  if(guide.kind==='compiled-video')weight*=Math.min(a.confidence,b.confidence);
  if(!donor)imageBearing(axis,a,b,guide.yaw);
  axis.normalize();
  // Short, zero-phase angular average, never across a missing sample or
  // phase. Attenuate at the edges rather than inventing any missing pose.
  const sum=axis.clone().multiplyScalar(3);
  for(const step of [-1,1])for(let j=1;j<=3;j++){
    const next=guide.frames[t+step*j],neighbor=next?.points[i];
    if(!neighbor?.[from]||!neighbor[to]||neighbor[from].run!==a.run||neighbor[to].run!==b.run||
       next.phase!==sample.phase||next.segment!==sample.segment){
      weight*=smooth(j/4);break;
    }
    const v=new Vector3(...neighbor[to].xyz).sub(new Vector3(...neighbor[from].xyz));
    if(!donor)imageBearing(v,neighbor[from],neighbor[to],guide.yaw);
    if(v.length()<.025||v.length()>1.4||v.normalize().dot(axis)<.45)break;
    sum.addScaledVector(v,3-j);
  }
  return {axis:sum.normalize(),weight,basis:[a.basis,b.basis]};
}

// Both directions are needed for a two-link solve. When a wrist disappears
// the elbow must ease out with it. Otherwise the entire proximal correction
// disappears for one tick even though its own pair stayed visible.
export function chainCue(guide,t,i,start,middle,end){
  const near=direction(guide,t,i,start,middle);
  const far=direction(guide,t,i,middle,end);
  if(!near||!far)return null;
  return {near,far,weight:Math.min(near.weight,far.weight)};
}

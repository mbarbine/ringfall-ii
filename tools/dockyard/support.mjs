// Detached replacement-grip study. The recorded command and original world
// target are immutable. A different support point is never a correction of
// the old target, even if it eliminates an inherited skin intersection.
import {Vector3,Quaternion} from 'three';
import {solveChain} from '../../src/contact.js';
import {palmCenter} from '../../src/contact-patches.js';
import {applyFingerCurl} from '../../src/heritage/handPose.js';
import {smooth} from '../../src/motion.js';
import {applyPose,capturePair,finish} from './native.js';
import {gripNodes,applySkin} from './grip.js';
import {supportQuery,checkSurfaces} from './surface.mjs';
import {inspectHandVolume} from './skin-volume.js';
import {audit} from './fit.js';
import {summarize,compareMotion} from './quality.js';

const pos=b=>b.getWorldPosition(new Vector3());
const rot=b=>b.getWorldQuaternion(new Quaternion());
const sq=x=>x*x;
const identity=new Quaternion();
// Search bounds for reauthoring only. The transfer and historical
// experimental surface-fit envelopes remain unchanged.
const gapM=.004,clearM=.0006,moveM=.25,rotationRad=.72,shiftM=.06,stepRad=.32;
const angle=(a,b)=>Math.max(...a.map((q,j)=>q.angleTo(b?.[j]??identity)));
const edits=frame=>frame.players.map(p=>p.edits.slice());

function restore(base,frame){
  base.actors.forEach((actor,i)=>{
    applyPose(actor,base.rigs[i],frame.local[i]);
    actor.qualification=frame.players[i].fit;
  });
}

// Candidates are expressed in the holder's moving frame, independent of
// seat and facing. Probe below the load on the low side, toward the
// shoulder on the high side. Keep both endpoints outside the full skin.
function choices(base,i,k,u,counts){
  const {actors,probes}=base;
  const actor=actors[i],{arm,side}=actor.contacts[k],{upper,lower,tip}=arm;
  const c=gripNodes(actor,k,true),initial=c.map(b=>b.quaternion.clone());
  const fingers=actor.fingers.filter(f=>f.side===side);
  const origin=pos(tip),hand=rot(tip),pole=pos(lower).sub(pos(upper));
  const palm=palmCenter(arm,new Vector3()),forward=palm.clone().sub(origin).normalize();
  const reset=()=>{
    c.forEach((b,j)=>b.quaternion.copy(initial[j]));
    upper.updateWorldMatrix(true,true);
  };
  const sample=supportQuery(probes,i,k);
  const out=[];
  const reject=why=>{counts[why]=(counts[why]??0)+1;};
  function offer([back,down,across,turn,curl,swivelAngle=0]){
    const normal=new Vector3(side*across,-down,-back).normalize().applyQuaternion(actor.root.quaternion);
    const axis=forward.clone().cross(normal).normalize();
    if(axis.lengthSq()<.99)return reject('axis');
    const orientation=hand.clone().premultiply(new Quaternion().setFromAxisAngle(axis,turn));
    function probe(d){
      reset();
      applyFingerCurl(fingers,curl,new Quaternion());
      const goal=origin.clone().addScaledVector(normal,d);
      const line=goal.clone().sub(pos(upper)).normalize();
      solveChain(arm,goal,pole.clone().applyAxisAngle(line,swivelAngle));
      tip.quaternion.copy(rot(lower).invert().multiply(orientation)).normalize();
      // Allow the contact plane to turn with the radius instead of forcing
      // a further wrist deviation when the elbow had to clear the receiver.
      const delta=tip.quaternion.angleTo(initial[2]);
      if(delta>.62)tip.quaternion.slerp(initial[2],1-.62/delta);
      return sample.gap();
    }
    // Trace inwards. The nearest triangle can be on the opposite side
    // of a closed body, so a positive unsigned gap alone never suffices.
    let high=moveM,low=0;
    if(probe(high)<clearM)return reject('reach');
    for(let j=0;j<10;j++){
      const mid=(low+high)/2;
      if(probe(mid)<clearM)low=mid;else high=mid;
    }
    const gap=probe(high);
    if(gap<clearM||gap>gapM)return reject('patch');
    const offset=pos(tip).sub(origin),q=c.map((b,j)=>initial[j].clone().invert().multiply(b.quaternion).normalize());
    const swivel=angle(q.slice(0,3));
    if(offset.length()>moveM||swivel>rotationRad)return reject('limit');
    const {handM,armM}=sample.check();
    if(!handM)return reject('hand');
    if(!armM)return reject('forearm');
    const volume=inspectHandVolume(probes[1-i].skin,arm);
    if(volume.buried||volume.uncertain)return reject('interior');
    const palmM=palmCenter(arm,new Vector3()).distanceTo(palm);
    out.push({i,k,name:'carry',q,offset,gap,swivel,swivelAngle,handM,armM,
      cost:sq(offset.length())+sq(palmM)+.028*sq(swivel)});
  }
  const low=k===0;
  const paths=low?[
    [.3,-.1],[.45,-.1],[.55,.10],[.45,.15],[.22,.32],[0,.1],[.32,-.35]
  ].flatMap(([x,z])=>[1-.64*u,.93-.71*u].map(s=>[x,1,z,.46,.84,s])):[
    [1,0,0,.3,.84],[1,.05,-.18,.3,.84],[1,.1,.12,.3,.84],[1,0,-.28,.38,.84]
  ];
  try{for(const path of paths)offer(path);}
  finally{reset();}
  return out;
}

// One shortest path through *all* bearing ticks. A single missing hand
// invalidates the two-hand proposal. Never patch a hole by interpolating
// between two unrelated contacts.
export function supportPath(layers){
  if(!layers.length)return null;
  let previous=[];
  const start=layers[0][0];
  for(const [t,layer] of layers.entries()){
    const next=[];
    for(const p of layer){
      if(!Number.isFinite(p.cost)||p.cost<0||!p.offset?.isVector3||!(p.offset.length()<=moveM)||
          ![0,1].includes(p.i)||![0,1].includes(p.k)||p.i!==start.i||p.k!==start.k||
          !p.q?.length||p.q.length!==start.q.length||
          p.q.some(q=>!q.isQuaternion||!(Math.abs(q.lengthSq()-1)<1e-6)))
        throw Error('Invalid support candidate');
      let best=null;
      if(!t)best={p,total:p.cost};
      for(const node of previous){
        const dist=node.p.offset.distanceTo(p.offset),turn=angle(node.p.q,p.q);
        if(dist>shiftM||turn>stepRad)continue;
        const total=node.total+p.cost+10*sq(dist)+.12*sq(turn);
        if(!best||total<best.total)best={p,total,parent:node};
      }
      if(best)next.push(best);
    }
    if(!next.length)return null;
    previous=next;
  }
  let node=previous.reduce((a,b)=>a.total<=b.total?a:b);
  const path=[];
  while(node){path.push(node.p);node=node.parent;}
  return path.reverse();
}

// An arm that simply fades its local rotations can swing the wrist back
// through the load as the torso turns. Ease a world correction from the
// original wrist, then follow the receiver until the original arm is clear.
function transition(base,edge,d,step,end,control=[.19,0,-.76]){
  const {i,k}=edge,a=base.actors[i],arm=a.contacts[k].arm;
  const {upper,lower,tip}=arm,nodes=gripNodes(a,k,true),before=nodes.map(b=>b.quaternion.clone());
  const weight=d<0?(step>3?smooth(4/7)*(1-(step-3)/(end-3)):smooth(1-step/7)):
    1-smooth((step-(end-5))/5);
  const offset=edge.offset.clone().multiplyScalar(weight);
  if(!k&&d<0){
    const arc=new Vector3(...control).applyQuaternion(a.root.quaternion);
    offset.addScaledVector(arc,edge.offset.length()*Math.min(step/3,(end-step)/(end-3)));
    // Limit the requested wrist shift before IK. The actual result still
    // has to pass the post-seek envelope and skin checks.
    offset.clampLength(0,moveM-1e-7);
  }
  const target=pos(tip).add(offset),axis=target.clone().sub(pos(upper)).normalize();
  const pole=pos(lower).sub(pos(upper)).applyAxisAngle(axis,weight*edge.swivelAngle);
  try{
    solveChain(arm,target,pole);
    const q=before.map((b,j)=>j<2?b.clone().invert().multiply(nodes[j].quaternion).normalize():
      identity.clone().slerp(edge.q[j],weight));
    return {i,k,q,name:'carry'};
  }finally{
    nodes.forEach((b,j)=>b.quaternion.copy(before[j]));
    upper.updateWorldMatrix(true,true);
  }
}

// Route the lower hand around the turning load instead of blending through
// its interior. Each arc is in the holder's coordinate frame. The first
// layer continues the selected load and the last returns to zero change.
// A pre-existing overlap is a cost and a hold. A new overlap is forbidden.
function entryPath(base,track,edge,tick,end){
  const {i,k}=edge,{actors,probes}=base,arm=actors[i].contacts[k].arm;
  const arcs=[];
  for(const x of [.2,.3,.4,.5,.6])for(const y of [-.1,0,.1])
    for(const z of [-.45,-.55,-.65,-.75,-.85])arcs.push([x,y,z]);
  const layers=[[edge]],accepted=[];
  for(let j=1;j<end;j++){
    const row=track.frames[tick-j];
    restore(base,row);
    const sample=supportQuery(probes,i,k),wrist=pos(arm.tip);
    const inspect=()=>interference(sample,probes[1-i].skin,arm);
    const b=inspect(),layer=[];
    for(const arc of arcs){
      restore(base,row);
      const p=transition(base,edge,-1,j,end,arc);
      if(angle(p.q.slice(0,3))>rotationRad)continue;
      applySkin(actors,[p],[[],[]]);
      p.offset=pos(arm.tip).sub(wrist);
      if(p.offset.length()>moveM||!layers.at(-1).some(prev=>prev.offset.distanceTo(p.offset)<=shiftM&&
          angle(prev.q,p.q)<=stepRad))continue;
      const a=inspect();
      if(newOverlap(a,b))continue;
      p.cost=sq(p.offset.length())+(a.inside?1:0)+(a.handM?0:.4)+(a.armM?0:.2);
      layer.push(p);
    }
    accepted.push(layer.length);
    layers.push(layer);
    if(!layer.length)break;
  }
  layers.push([{i,k,cost:0,offset:new Vector3(),q:edge.q.map(()=>identity)}]);
  return {path:supportPath(layers),accepted};
}

function interference(sample,skin,arm){
  const {handM,armM}=sample.check();
  const {wrist,palm}=inspectHandVolume(skin,arm);
  const wristHeld=wrist.state!=='outside',palmHeld=palm.state!=='outside';
  return {handM,armM,wristHeld,palmHeld,inside:wristHeld||palmHeld};
}

function newOverlap(a,b){
  return (!a.handM&&b.handM>0)||(!a.armM&&b.armM>0)||
    (a.wristHeld&&!b.wristHeld)||(a.palmHeld&&!b.palmHeld);
}

export function supportPlan(ep,base,track){
  if(track.variant!=='transfer'||ep.reversal||track.frames.length!==ep.frames.length||
      track.frames.some((f,t)=>f.tick!==t||f.local.some((l,j)=>l.id!==base.actors[j]?.id)))
    throw Error('Expected an unmodified Slam transfer');
  const i=ep.seat,window=track.frames.filter(f=>f.geometry[i].hands.some(h=>h.name==='carry'));
  const first=window[0]?.tick,last=window.at(-1)?.tick;
  if(window.length<2||window.length!==last-first+1||window.some((f,j)=>f.tick!==first+j||
    f.geometry[1-i].hands.length||f.geometry[i].hands.length!==2||
    ![-1,1].every(side=>f.geometry[i].hands.some(h=>h.name==='carry'&&h.side===side))))
    throw Error('Missing two-hand support interval');
  const counts=[{},{}],layers=[[],[]];
  for(const [j,frame] of window.entries()){
    restore(base,frame);
    for(const k of [0,1])
      layers[k].push(choices(base,i,k,j/(window.length-1),counts[k]));
  }
  const paths=layers.map(supportPath);
  const report={first,last,rejected:counts,candidates:layers.map(hand=>hand.map(r=>r.length)),
    paths:paths.map(Boolean),changes:[],applied:false};
  if(paths.some(path=>!path))return {report,plan:null};
  const plan=ep.frames.map(()=>[]);
  for(const [j,{tick:t}] of window.entries()){
    for(const hand of paths)plan[t].push(hand[j]);
  }
  report.start=first-8;
  report.end=last+14;
  for(const [edge,d,end] of [[first,-1,9],[last,1,15]]){
    for(let j=1;j<end;j++){
      const t=edge+d*j;
      if(!plan[t]||!t||ep.frames[t].geometry.some(g=>g.hands.length)){
        report.blockedRamp=t;
        return {report,plan:null};
      }
      restore(base,track.frames[t]);
      plan[t]=plan[edge].map(p=>transition(base,p,d,j,end));
    }
  }
  const entry=entryPath(base,track,plan[first][0],first,9);
  report.entryCandidates=entry.accepted;
  report.entryConnected=!!entry.path;
  if(entry.path)for(let j=1;j<9;j++)plan[first-j][0]=entry.path[j];
  return {report,plan};
}

// Evaluate all edited samples from their serialized local bone rotations.
// Region gap, complete hand/forearm intersection, and solid-angle sign answer
// different questions. Require all three in the same loaded frame.
function verifySupport(ep,base,transfer,candidate,report){
  const i=ep.seat,problems=[];
  let peakM=0,peakStepM=0,peakGoalM=0,peakTurn=0;
  const previous=[null,null];
  const changes=[];
  for(let t=report.start;t<=report.end;t++){
    const frame=candidate.frames[t],original=transfer.frames[t];
    const loaded=t>=report.first&&t<=report.last;
    function measure(source){
      restore(base,source);
      return [0,1].map(k=>{
        const c=base.actors[i].contacts[k],{arm}=c,sample=supportQuery(base.probes,i,k);
        return {...interference(sample,base.probes[1-i].skin,arm),gap:sample.gap(),wrist:pos(arm.tip),
          q:[arm.upper,arm.lower,arm.tip].map(b=>b.quaternion.clone())};
      });
    }
    const before=measure(original),after=measure(frame);
    for(const k of [0,1]){
      const b=before[k],a=after[k],side=2*k-1;
      const patch=frame.players[i].grip.find(g=>g.side===side&&g.name==='carry');
      const change=a.wrist.clone().sub(b.wrist),move=change.length(),turn=angle(a.q,b.q);
      const previousOffset=previous[k]??new Vector3();
      peakStepM=Math.max(peakStepM,previousOffset.distanceTo(change));
      previous[k]=change;
      peakM=Math.max(peakM,move);
      peakTurn=Math.max(peakTurn,turn);
      if(loaded){
        const old=original.players[i].grip.find(g=>g.side===side&&g.name==='carry');
        if(!patch?.goal||!old?.goal||new Vector3(...patch.goal).distanceTo(new Vector3(...old.goal))>1e-7)
          throw Error('Support goal changed');
        const goalError=a.wrist.distanceTo(new Vector3(...old.goal));
        peakGoalM=Math.max(peakGoalM,goalError);
        if(Math.abs(goalError-patch.goalErrorM)>1e-7)throw Error('Goal charge changed');
        if(a.gap<clearM-1e-7||a.gap>gapM||!a.handM||!a.armM||a.inside)
          problems.push({t,side,reason:'loaded contact'});
      }else if(newOverlap(a,b)){
        problems.push({t,side,reason:'new transition overlap'});
      }
      changes.push({t,side,loaded,moveM:move,turnRad:turn,gapM:a.gap,handM:a.handM,armM:a.armM,
        inside:a.inside,wristHeld:a.wristHeld,palmHeld:a.palmHeld,
        originalInside:b.inside,originalWristHeld:b.wristHeld,originalPalmHeld:b.palmHeld,originalHandM:b.handM,originalArmM:b.armM,goalErrorM:loaded?patch.goalErrorM:null});
    }
  }
  if(!report.entryConnected)problems.push({reason:'no continuous entry'});
  peakStepM=Math.max(peakStepM,...previous.map(p=>p.length()));
  if(!(peakM<=moveM+1e-7&&peakStepM<=shiftM+1e-7&&peakTurn<=rotationRad+1e-7))
    problems.push({reason:'offset envelope'});
  return {peakM,peakStepM,peakGoalM,peakTurn,problems,changes};
}

// Keep the transfer export independent. Even a successful new support
// path remains a private reauthoring study with a goal-displacement hold.
export function studySupport(ep,base,transfer,guide){
  const {report,plan}=supportPlan(ep,base,transfer);
  report.original=transfer.surfaces.summary.carry;
  report.canPublish=false;
  report.trainingEligible=false;
  report.authoredGoalsPreserved=!plan;
  if(!plan){
    report.holds=['no complete exterior path'];
    return {report,candidate:null};
  }
  const frames=[];
  for(const [t,frame] of transfer.frames.entries()){
    restore(base,frame);
    const changes=edits(frame);
    applySkin(base.actors,plan[t],changes);
    frames.push(capturePair(base,ep.frames[t],changes,guide,frames.at(-1)));
  }
  const quality=audit(frames.map((r,i)=>({match:ep.frames[i].match,players:r.players})));
  const metrics=summarize(ep,frames,quality),comparison=compareMotion(transfer.metrics,metrics);
  const surfaces=finish(checkSurfaces(ep,base,{frames},applyPose));
  const candidate={frames,rigs:base.rigs,quality,metrics,comparison,surfaces,variant:'replacement-support'};
  const auditResult=verifySupport(ep,base,transfer,candidate,report);
  const carry=surfaces.summary.carry;
  if(carry.pairs!==report.original.pairs||carry.afterIntersections||carry.afterMaxM>gapM||
      carry.volume.after.buried||carry.volume.after.uncertain)throw Error('Support replay mismatch');
  comparison.holds.push('different support targets');
  const unresolved=auditResult.changes.filter(r=>!r.loaded&&(r.inside||!r.handM||!r.armM));
  report.unresolvedTransitions=unresolved.length;
  if(unresolved.length)comparison.holds.push('transition overlaps');
  if(auditResult.problems.length)comparison.holds.push('transition or offset failure');
  Object.assign(report,auditResult,{candidate:carry,holds:comparison.holds,jerkChangePct:comparison.jerkChangePct,
    applied:!auditResult.problems.length});
  // The candidate can only be inspected. The caller exports the original
  // transfer separately even for a successful geometrical proposal.
  return {report,candidate};
}

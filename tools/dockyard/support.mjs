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
import {inspectCarryTargets} from './support-goals.mjs';
import {addEntryChoices} from './support-entry.mjs';
import {inspectHandVolume} from './skin-volume.js';
import {audit} from './fit.js';
import {summarize,compareMotion} from './quality.js';
import {betweenPoses,sweepGrip} from './support-sweep.mjs';
import {connectedPath,measuredRamp,preferRamp,moveM,shiftM,stepRad,angle} from './support-path.mjs';
export {supportPath} from './support-path.mjs';

const pos=b=>b.getWorldPosition(new Vector3());
const rot=b=>b.getWorldQuaternion(new Quaternion());
const sq=x=>x*x;
const identity=new Quaternion();
// Search bounds for reauthoring only. The transfer and historical
// experimental surface-fit envelopes remain unchanged.
const gapM=.004,clearM=.0006,rotationRad=.72;
const edits=frame=>frame.players.map(p=>p.edits.slice());

function restore(base,frame){
  base.actors.forEach((actor,i)=>{
    applyPose(actor,base.rigs[i],frame.local[i]);
    actor.qualification=frame.players[i].fit;
  });
}

// Search directions from a finite sweep on the original paired rigs.
// Each row is [back, down, across, turn radians, finger curl, elbow swivel].
// All actors and seats get the same choices in the holder's own frame.
// When a buried hand cannot leave on a short normal, move the elbow
// around the turning load. The goal at 340 mm is a ray bound for the IK
// solver. The measured wrist must still fit the original 250 mm envelope.
// Search the near and far side of the patch, keeping positive clearance.
// Follow the initial roll for the first two of six equal intervals. Also
// offer a route back toward the neutral support for the remaining lift.
function openingRoutes(u){
  const frame=Math.min(1,u*6);
  const mix=(a,b,w)=>a.map((x,j)=>x+(b[j]-x)*w);
  const rows=[];
  for(const [a,b,c] of [
    [[1.14878,.69927,-.48996,.92544,.96457,1.21438],[1.31141,.63514,-.74144,1.43636,.96926,1.14846],[1.18196,.53243,-.80656,.94222,.88329,1.10546]],
    [[1.19,.48667,-.992,.70143,.77455,.97],[1.17031,.52469,-.90128,1.20837,.82165,1.21923],[1.17991,.71737,-.85684,.71899,.90135,1.16446]],
    [[1.14878,.69927,-.48996,.92544,.96457,1.21438],[1.0405,.62322,-.6714,1.39214,.94573,1.159]],
    [[1.14878,.69927,-.48996,.92544,.96457,1.21438],[1.00063,.47026,-.50389,1.04245,.97894,1.15062]],
    [[1.23417,.7406,-.22407,-.40514,.92307,.77515],[1.33409,.76532,-.27396,-.23335,.99891,.77838]],
    [[1.22039,.76342,-.13335,-.16857,.93626,.76223],[1.33409,.76532,-.27396,-.23335,.99891,.77838]],
    [[1.44778,1.00827,-.25096,-.59256,.95157,.71938],[1.25091,.93403,-.28984,-.42358,1,.80246]],
    [[1.111,.74,-.643,.951,.793,1.126],[1.111,.74,-.643,.951,.793,1.126]],
  ]){
    const v=c&&u>1/6?mix(b,c,Math.min(1,6*u-1)):mix(a,b,frame);
    rows.push(v,mix(v,[.32,1,-.10,.46,.84,.22],smooth((6*u-1)/5)));
  }
  return rows;
}
function outsideRoutes(k,u){
  if(k)return [[1,.12,.04,.71,.76,.026],[1,.27,.20,.88,.93,0],
    [1,.12,.04,.54,.86,.09],[1,.16,.16,.58,.77,-.02]];
  const routes=[];
  for(const [back,down,across,turn,curl,swivel] of [
    [1.19,.56,-.83,1.03,.93,1.19],[1.28,.63,-.81,1.18,.52,.76],
    [1.111,.74,-.643,.951,.793,1.126],[1.287,.81,-.184,-.323,.95,.724],
    [1.146,.489,-.161,-.167,.537,1.079],[.988,.501,-.423,1.195,.963,1.219],
    [.765,.612,-.682,.694,.698,.936],[.64,.458,-.38,.414,.946,.84],
    [.823,.841,-.637,.292,.938,1.074]
  ]){
    routes.push([back,down,across,turn,curl,swivel]);
    for(const delay of [0,.12]){
      const w=smooth((u-delay)/(1-delay));
      const mix=(a,b)=>a+(b-a)*w;
      routes.push([mix(back,.32),mix(down,1),mix(across,-.1),mix(turn,.46),
        mix(curl,.84),mix(swivel,.22)]);
    }
  }
  for(const s of [.85,1.10,1.23])
    routes.push([.7,.64,-.43,.70,.82,s-.56*u],[.54,.87,-.28,.66,.74,s-.66*u]);
  return routes;
}

// Probe below the load on the low side, toward the shoulder on the high
// side. Keep both endpoints outside the full skin.
function choices(base,i,k,u,counts,route='direct',separation=.0025){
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
    // Leave room for the wrist to arc inward between two frames.
    let high=route==='direct'?moveM:.34,low=0;
    if(probe(high)<separation)return reject('reach');
    for(let j=0;j<10;j++){
      const mid=(low+high)/2;
      if(probe(mid)<separation)low=mid;else high=mid;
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
  const paths=route==='opening'?openingRoutes(u):route==='outside'?outsideRoutes(k,u):low?[
    [.3,-.1],[.45,-.1],[.55,.10],[.45,.15],[.22,.32],[0,.1],[.32,-.35]
  ].flatMap(([x,z])=>[1-.64*u,.93-.71*u].map(s=>[x,1,z,.46,.84,s])):[
    [1,0,0,.3,.84],[1,.05,-.18,.3,.84],[1,.1,.12,.3,.84],[1,0,-.28,.38,.84]
  ];
  try{for(const path of paths)offer(path);}
  finally{reset();}
  return out;
}

const occupied=h=>h.inside||h.handHit||h.armHit;

// Index fingers and joints by the exact bind rig. Interpolate the edited
// local endpoint rotations themselves. Interpolating corrections separately
// from their underlying poses would sample a different trajectory.
function traceLinks(base,track,layers,tick,d,loaded,budget=8,{record,limit}={}){
  const {actors,rigs,probes}=base;
  const first=layers[0]?.[0];
  if(!first||layers.some(row=>!row.length))return {path:null,attempts:0,probes:0,misses:null};
  const {i,k}=first,actor=actors[i],arm=actor.contacts[k].arm;
  const indices=gripNodes(actor,k,true).map(b=>rigs[i].order.findIndex(n=>actor.bones[n]===b));
  if(indices.includes(-1)||new Set(indices).size!==indices.length)throw Error('Unknown grip bone');
  const samples=new Map();
  function endpoint(frame,p){
    const {bones}=frame.local[i];
    return indices.map((index,j)=>new Quaternion(...bones[index]).multiply(p.q[j]).normalize());
  }
  function accept(a,b,j){
    const t=tick+d*j+(d<0?-1:0);
    let overlaps=0;
    const left=track.frames[t],right=track.frames[t+1];
    if(left?.tick!==t||right?.tick!==t+1)throw Error('Incomplete grip join');
    const from=endpoint(left,d>0?a:b),to=endpoint(right,d>0?b:a);
    for(const u of [.5,.25,.75]){
      const key=t+u;
      if(!samples.has(key)){
        const pair=left.local.map((pose,slot)=>betweenPoses(pose,right.local[slot],u));
        samples.set(key,{pair});
      }
      const sample=samples.get(key);
      actors.forEach((target,slot)=>applyPose(target,rigs[slot],sample.pair[slot]));
      const query=supportQuery(probes,i,k);
      const inspect=()=>interference(query,probes[1-i].skin,arm);
      if(!loaded)sample.before??=inspect();
      indices.forEach((index,l)=>actor.bones[rigs[i].order[index]].quaternion.slerpQuaternions(from[l],to[l],u));
      actor.root.updateMatrixWorld(true);
      if(loaded){
        const gap=query.gap();
        if(!(gap>=clearM-1e-7&&gap<=gapM))return false;
        const after=inspect();
        if(occupied(after))return false;
      }else{
        const hand=inspect();
        record?.set(key,hand);
        if(newOverlap(hand,sample.before)||limit&&newOverlap(hand,limit.get(key)))return null;
        if(occupied(hand))overlaps++;
      }
    }
    return loaded?true:overlaps;
  }
  return loaded?connectedPath(layers,accept,budget):measuredRamp(layers,accept,budget);
}

// An arm that simply fades its local rotations can swing the wrist back
// through the load as the torso turns. Ease a world correction from the
// original wrist, then follow the receiver until the original arm is clear.
function transition(base,edge,d,step,end,control){
  const {i,k}=edge,a=base.actors[i],arm=a.contacts[k].arm;
  const {upper,lower,tip}=arm,nodes=gripNodes(a,k,true),before=nodes.map(b=>b.quaternion.clone());
  const weight=d<0?(step>3?smooth(4/7)*(1-(step-3)/(end-3)):smooth(1-step/7)):
    1-smooth((step-(end-5))/5);
  const offset=edge.offset.clone().multiplyScalar(weight);
  const lowEntry=!k&&d<0;
  const arc=new Vector3(...(control??(lowEntry?[.19,0,-.76]:[0,0,0]))).applyQuaternion(a.root.quaternion);
  if(lowEntry){
    offset.addScaledVector(arc,edge.offset.length()*Math.min(step/3,(end-step)/(end-3)));
  }else{
    offset.addScaledVector(arc,Math.min(1,step/3,(end-step)/5));
  }
  // The actual result must pass the post-seek envelope and skin checks.
  offset.clampLength(0,moveM-1e-7);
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

// Both releases and the upper-hand approach use offsets in metres.
// The lower approach uses arcs scaled to the reach at first contact.
function shoulderRoutes(){
  const arcs=[[0,0,0]];
  for(const m of [.04,.08,.12]){
    for(const sign of [-1,1]){
      const x=sign*m;
      arcs.push([x,-.05,0],[x,.05,0],[x,0,0],[0,x,0],[0,0,x],[x,0,-m*.5],[x,0,m*.5]);
    }
  }
  return arcs;
}

// Route around the turning load. The first layer continues the selected
// contact and the last returns to zero change. A pre-existing overlap is
// a cost and a hold. A new overlap is forbidden.
function rampPath(base,track,edge,tick,end,d,direct=false){
  const {i,k}=edge,{actors,probes}=base,arm=actors[i].contacts[k].arm;
  const lowEntry=!k&&d<0;
  const arcs=lowEntry?[]:direct?[[0,0,0]]:shoulderRoutes();
  if(lowEntry)for(const x of [.2,.3,.4,.5,.6])for(const y of [-.1,0,.1])
    for(const z of [-.45,-.55,-.65,-.75,-.85])arcs.push([x,y,z]);
  if(k&&d<0&&!direct)for(const z of [-.16,-.20,-.24])for(const x of [0,.05,-.05])arcs.push([x,0,z]);
  const layers=[[edge]],accepted=[];
  for(let j=1;j<end;j++){
    const row=track.frames[tick+d*j];
    restore(base,row);
    const sample=supportQuery(probes,i,k),wrist=pos(arm.tip);
    const inspect=()=>interference(sample,probes[1-i].skin,arm);
    const b=inspect(),layer=[];
    for(const arc of arcs){
      restore(base,row);
      const p=transition(base,edge,d,j,end,arc);
      if(angle(p.q.slice(0,3))>rotationRad)continue;
      applySkin(actors,[p],[[],[]]);
      p.offset=pos(arm.tip).sub(wrist);
      if(p.offset.length()>moveM||!layers.at(-1).some(prev=>prev.offset.distanceTo(p.offset)<=shiftM&&
          angle(prev.q,p.q)<=stepRad))continue;
      const a=inspect();
      if(newOverlap(a,b))continue;
      p.occupied=occupied(a);
      p.cost=sq(p.offset.length())+(a.inside?1:0)+(a.handHit ? .4 : 0)+(a.armHit ? .2 : 0);
      layer.push(p);
    }
    if(!lowEntry&&!direct&&layers.at(-1).some(prev=>prev.offset.length()<=shiftM&&angle(prev.q)<=stepRad)){
      layer.push({i,k,name:'carry',occupied:occupied(b),cost:(b.inside?1:0)+(b.handHit ? .4 : 0)+(b.armHit ? .2 : 0),
        offset:new Vector3(),q:edge.q.map(()=>identity)});
    }
    accepted.push(layer.length);
    layers.push(layer);
    if(!layer.length)break;
  }
  layers.push([{i,k,cost:0,offset:new Vector3(),q:edge.q.map(()=>identity)}]);
  return {...traceLinks(base,track,layers,tick,d,false),accepted};
}

// Compare the short entry and the extended entry on the very same ticks.
// Identity layers retain every inherited collision on the five earlier
// frames. A different link cannot introduce a new category of overlap on a
// sample that was already occupied by the old hand or arm.
function earlyApproach(base,track,ramp,tick,span){
  const short=ramp.path.length-1,{i,k}=ramp.path[0],{actors,probes}=base;
  const arm=actors[i].contacts[k].arm;
  const path=ramp.path.slice(0,-1);
  const neutral=()=>({i,k,cost:0,offset:new Vector3(),q:path[0].q.map(()=>identity),name:'carry'});
  for(let j=short;j<span;j++){
    restore(base,track.frames[tick-j]);
    const b=interference(supportQuery(probes,i,k),probes[1-i].skin,arm);
    path.push({...neutral(),occupied:occupied(b),cost:(b.inside?1:0)+(b.handHit ? .4 : 0)+(b.armHit ? .2 : 0)});
  }
  path.push(neutral());
  const observations=new Map();
  const baseline=traceLinks(base,track,path.map(p=>[p]),tick,-1,false,1,{record:observations});
  if(!baseline.path||baseline.misses||observations.size!==3*span)
    throw Error('Incomplete extended entry reference');
  const layers=path.map(p=>[p]);
  for(let j=1;j<span;j++){
    if(!path[j].occupied&&!baseline.linkOverlaps[j-1]&&!baseline.linkOverlaps[j])continue;
    restore(base,track.frames[tick-j]);
    const sample=supportQuery(probes,i,k);
    const inspect=()=>interference(sample,probes[1-i].skin,arm);
    addEntryChoices({actors,path,layers,j,short,rotationRad,inspect,newOverlap});
  }
  const trial=traceLinks(base,track,layers,tick,-1,false,24,{limit:observations});
  const improved=preferRamp(baseline,trial);
  return {...ramp,...(improved?trial:baseline),initialOverlaps:baseline.overlaps,
    early:{improved,short,span,shortOverlaps:ramp.overlaps,shortLinks:ramp.linkOverlaps,
      before:baseline.overlaps,beforeLinks:baseline.linkOverlaps,
      attempts:trial.attempts,probes:trial.probes,misses:trial.misses,trial:trial.overlaps,
      candidates:layers.slice(1,-1).map(layer=>({total:layer.length,clear:layer.filter(p=>!p.occupied).length}))}};
}

function interference(sample,skin,arm,measure=false){
  const distances=measure?sample.check():null;
  const flags=measure?{handHit:distances.handM===0,armHit:distances.armM===0}:sample.crossings();
  const {wrist,palm}=inspectHandVolume(skin,arm);
  const wristHeld=wrist.state!=='outside',palmHeld=palm.state!=='outside';
  return {...distances,...flags,wristHeld,palmHeld,inside:wristHeld||palmHeld};
}

function newOverlap(a,b){
  return (a.handHit&&!b.handHit)||(a.armHit&&!b.armHit)||
    (a.wristHeld&&!b.wristHeld)||(a.palmHeld&&!b.palmHeld);
}

export function supportPlan(ep,base,track,{earlyEntry=false}={}){
  if(typeof earlyEntry!=='boolean')throw Error('Expected an entry choice');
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
  const starts=[];
  function extend(k,replaceFirst){
    if(starts[k]){
      if(!replaceFirst)throw Error('Repeated support search');
      layers[k][0]=starts[k];
      return traceLinks(base,track,layers[k],first,1,true);
    }
    for(const [j,frame] of window.entries()){
      restore(base,frame);
      const extra=choices(base,i,k,j/(window.length-1),counts[k],'outside');
      if(!j)starts[k]=extra;
      if(replaceFirst&&j===0)layers[k][j]=extra;
      else layers[k][j].push(...extra);
    }
    return traceLinks(base,track,layers[k],first,1,true);
  }
  const search=layers.map(rows=>traceLinks(base,track,rows,first,1,true)),extended=[];
  for(const k of [0,1]){
    if(search[k].path&&!search[k].misses)continue;
    extended.push(k);
    const retry=extend(k,false);
    if(!search[k].path||retry.path&&retry.misses<search[k].misses)search[k]=retry;
  }
  const retried=[];
  for(const k of [0,1]){
    if(!search[k].path||!search[k].misses)continue;
    // Whole frames can be clear even when the fingertips cut a corner
    // between them. Reserve more clearance inside the same patch and
    // refit the elbow through the initial roll. Keep the successful nodes
    // on later frames available for a return to the shorter path. Reuse
    // the original start when the wider search finds none.
    const spread=[];
    for(const [j,frame] of window.entries()){
      restore(base,frame);
      const u=j/(window.length-1);
      const fresh=choices(base,i,k,u,counts[k],k?'outside':'opening',k?.00345:.0033);
      const row=j||!fresh.length?fresh.concat(layers[k][j]):fresh;
      spread.push(row.filter((p,n)=>row.findIndex(v=>v.offset.distanceToSquared(p.offset)<1e-14&&angle(p.q,v.q)<1e-7)===n));
    }
    const probe=traceLinks(base,track,spread,first,1,true,64);
    const improved=!!probe.path&&probe.misses<search[k].misses;
    retried.push({side:2*k-1,improved,previous:search[k].misses,misses:probe.misses,
      attempts:probe.attempts,probes:probe.probes,candidates:spread.map(r=>r.length)});
    if(improved)search[k]=probe;
  }
  const paths=search.map(r=>r.path);
  const report={first,last,extended,retried,rejected:counts,candidates:layers.map(hand=>hand.map(r=>r.length)),
    paths:paths.map(Boolean),changes:[],applied:false};
  if(paths.some(path=>!path))return {report,plan:null};
  const span=earlyEntry?14:9;
  report.start=first-span+1;
  report.end=last+14;
  const ramps=[[first,-1,span],[last,1,15]];
  for(const [edge,d,end] of ramps){
    for(let j=1;j<end;j++){
      const t=edge+d*j;
      if(t<=0||!ep.frames[t]||ep.frames[t].geometry.some(g=>g.hands.length)){
        report.blockedRamp=t;
        return {report,plan:null};
      }
    }
  }
  // A viable loaded path can still thread through the rival on approach.
  // Try another starting contact, then rebuild the entire bearing interval.
  let entry=rampPath(base,track,paths[0][0],first,9,-1);
  if(!entry.path||entry.misses){
    const alternate=extend(0,true);
    report.retryCandidates=layers[0].map(r=>r.length);
    if(alternate.path){
      const retry=rampPath(base,track,alternate.path[0],first,9,-1);
      if(retry.path&&(!entry.path||alternate.misses+retry.misses<search[0].misses+entry.misses)){
        paths[0]=alternate.path;
        search[0]=alternate;
        if(!extended.includes(0))extended.push(0);
        entry=retry;
      }
    }
  }
  const measured=({attempts,probes,misses,overlaps,initialOverlaps,linkOverlaps,early})=>
    ({attempts,probes,misses,overlaps,initialOverlaps,linkOverlaps,...(early?{early}:{})});
  function compareEntry(ramp,k){
    if(!earlyEntry)return ramp;
    if(!ramp.path||ramp.misses||!ramp.overlaps){
      report.blockedEntry={side:2*k-1,short:measured(ramp)};
      return null;
    }
    return earlyApproach(base,track,ramp,first,span);
  }
  entry=compareEntry(entry,0);
  if(!entry)return {report,plan:null};
  report.bearingLinks=search.map(measured);
  report.entryLinks=measured(entry);
  report.entryCandidates=entry.accepted;
  report.entryConnected=!!entry.path;
  const plan=ep.frames.map(()=>[]);
  for(const [j,{tick:t}] of window.entries()){
    for(const hand of paths)plan[t].push(hand[j]);
  }
  // A connected direct release can still pass through the other body.
  // Retain it unless a wider arc improves measured clearance.
  function seek(edge,d,end,k){
    const arm=plan[edge][k];
    const originalEnd=d<0?9:end;
    let ramp=rampPath(base,track,arm,edge,originalEnd,d,true);
    const initial=measured(ramp);
    const search=!ramp.path||!!ramp.misses||!!ramp.overlaps?.native||!!ramp.overlaps?.between;
    if(search){
      const retry=rampPath(base,track,arm,edge,originalEnd,d);
      if(preferRamp(ramp,retry))ramp=retry;
    }
    if(d<0)ramp=compareEntry(ramp,k);
    if(!ramp)return null;
    report.transitions.push({direction:d,side:2*k-1,search,initial,connected:!!ramp.path,candidates:ramp.accepted,...measured(ramp)});
    return ramp;
  }
  report.transitions=[];
  for(const [edge,d,end] of ramps){
    const arms=[d<0?entry:seek(edge,d,end,0),seek(edge,d,end,1)];
    if(arms.some(r=>!r))return {report,plan:null};
    for(let j=1;j<end;j++){
      const t=edge+d*j;
      restore(base,track.frames[t]);
      plan[t]=arms.map(({path},k)=>path?path[j]:transition(base,plan[edge][k],d,j,end));
    }
  }
  return {report,plan};
}

function supportHands(base,i){
  return [0,1].map(k=>{
    const {arm}=base.actors[i].contacts[k],sample=supportQuery(base.probes,i,k);
    return {...interference(sample,base.probes[1-i].skin,arm,true),gap:sample.gap(),wrist:pos(arm.tip),
      q:[arm.upper,arm.lower,arm.tip].map(b=>b.quaternion.clone())};
  });
}

function inspectBetween(base,i,transfer,candidate,report){
  return sweepGrip(report,(t,u)=>{
    function sample(track){
      const a=track.frames[t],b=track.frames[t+1];
      if(a?.tick!==t||b?.tick!==t+1)throw Error('Missing pose beside the support interval');
      base.actors.forEach((actor,j)=>applyPose(actor,base.rigs[j],betweenPoses(a.local[j],b.local[j],u)));
      return supportHands(base,i);
    }
    const before=sample(transfer),after=sample(candidate);
    return after.map((hand,k)=>({...hand,added:newOverlap(hand,before[k]),
      clear:hand.gap>=clearM-1e-7&&hand.gap<=gapM}));
  });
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
      return supportHands(base,i);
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
  if(report.transitions.some(r=>!r.connected))problems.push({reason:'no continuous arm transition'});
  if(!report.entryConnected)problems.push({reason:'no continuous entry'});
  peakStepM=Math.max(peakStepM,...previous.map(p=>p.length()));
  if(!(peakM<=moveM+1e-7&&peakStepM<=shiftM+1e-7&&peakTurn<=rotationRad+1e-7))
    problems.push({reason:'offset envelope'});
  return {peakM,peakStepM,peakGoalM,peakTurn,problems,changes};
}

// Keep the transfer export independent. Even a successful new support
// path remains a private reauthoring study with a goal-displacement hold.
export function studySupport(ep,base,transfer,guide,options){
  const {report,plan}=supportPlan(ep,base,transfer,options);
  report.original=transfer.surfaces.summary.carry;
  report.targets=inspectCarryTargets(base,transfer,ep.seat,report,restore);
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
  const sweep=inspectBetween(base,ep.seat,transfer,candidate,report);
  report.sweep=sweep;
  const carry=surfaces.summary.carry;
  if(carry.pairs!==report.original.pairs||carry.afterIntersections||carry.afterMaxM>gapM||
      carry.volume.after.buried||carry.volume.after.uncertain)throw Error('Support replay mismatch');
  comparison.holds.push('different support targets');
  const unresolved=auditResult.changes.filter(r=>!r.loaded&&(r.inside||!r.handM||!r.armM));
  report.unresolvedTransitions=unresolved.length;
  if(report.entryLinks.early){
    // The graph scores a single arm at a time. Recheck the two edited arms
    // together from the final serialized poses, including both outer joins.
    const entries=[report.entryLinks,report.transitions.find(t=>t.direction===-1)];
    for(const [k,r] of entries.entries()){
      const same=p=>p.side===2*k-1;
      const native=unresolved.filter(p=>same(p)&&p.t<report.first).length;
      const between=sweep.occupied.filter(p=>same(p)&&p.tick<report.first).length;
      if(!r?.early||native!==r.overlaps.native||between!==r.overlaps.between)
        throw Error('Early entry replay mismatch');
    }
  }
  if(unresolved.length)comparison.holds.push('transition overlaps');
  report.noNewSampledOverlap=!sweep.loadedFailures&&!sweep.addedOverlaps&&!auditResult.problems.length;
  if(sweep.loadedFailures)comparison.holds.push('between-tick loaded contact');
  if(sweep.addedOverlaps)comparison.holds.push('between-tick new transition overlap');
  if(sweep.transitionOverlaps)comparison.holds.push('between-tick transition overlaps');
  if(auditResult.problems.length)comparison.holds.push('transition or offset failure');
  Object.assign(report,auditResult,{candidate:carry,holds:comparison.holds,jerkChangePct:comparison.jerkChangePct,
    applied:!auditResult.problems.length});
  // The candidate can only be inspected. The caller exports the original
  // transfer separately even for a successful geometrical proposal.
  return {report,candidate};
}

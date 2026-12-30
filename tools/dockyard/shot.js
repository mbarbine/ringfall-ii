// Presentation-only lift review. Assumes an upright carrier and an opposed
// receiver. No venue dimensions, input commands or simulation writes here.
import {Vector3,Quaternion,Matrix4} from 'three';
import {solveChain} from '../../src/contact.js';
import {joints,links,rigCache} from './fit.js';
import {validateIntake} from './reference.js';
import {bindGeometry,measurePose} from './geometry.js';
import {bootFit} from './retarget.js';
import {handQuery,narrowPhase} from './surface.mjs';

const position=b=>b.getWorldPosition(new Vector3());
const rotation=b=>b.getWorldQuaternion(new Quaternion());
const vec=p=>new Vector3().fromArray(p);
const sides=['left','right'];
const bones=a=>Object.fromEntries(joints.map(k=>[k,position(a.bones[k]).toArray()]));
const lengths=p=>links.map(([a,b])=>vec(p[a]).distanceTo(vec(p[b])));
const channels=['pelvis','chest','leftFoot','rightFoot','leftShin','rightShin','leftHand','rightHand'];

function orient(b,q){
  b.quaternion.copy(rotation(b.parent).invert().multiply(q)).normalize();
  b.updateWorldMatrix(false,true);
}

// Validate externally attached data separately from generated in-memory examples.
export function validateMovement(data,hash,now){
  const intake=validateIntake(data.intake,hash,now);
  const w=intake.windows.find(w=>w.id===data.window);
  validateSamples(data,w,intake);
  return intake;
}

// Relative 30 Hz image clock. The packet contains no video or browser
// source binding and grants no permission to attach any other data.
export function validateDerived(data){
  if(data?.schema!=='frwf2.movement.derived.v1'||'intake' in data||
     data.confidence!==null||!Array.isArray(data.samples)||data.samples.length>1801||
     !Number.isInteger(data.marker)||data.marker<0||data.marker*2>=data.samples.length||
     !Array.isArray(data.calibration)||data.calibration.length!==6||
     !data.calibration.every(Number.isFinite)||data.calibration[0]<=0||data.calibration[5]<=0)
    throw Error('Invalid relative movement packet');
  const end=Math.ceil(data.samples.length/2);
  validateSamples(data,{start:0,end},{flags:[],pts_s:Array.from({length:end},(_,i)=>i/30)});
  for(const [i,s] of data.samples.entries()){
    if(s.frame!==Math.floor(i/2)||Math.abs(s.pts-i/60)>.00001||
       !Array.isArray(s.flags)||s.flags.length)throw Error('Invalid relative frame');
    for(const role of s.actors)for(const key of channels){
      const a=role[key].anchors;
      if(!Array.isArray(a)||a.length!==2||!a.every(Number.isInteger)||
         a[0]<0||a[1]>=end||a[0]*2>i||a[1]*2<i)
        throw Error('Invalid relative support');
    }
  }
  return data;
}

function validateSamples(data,w,intake){
  if(!w||data.fps!==60||data.training_eligible!==false||data.runtime_promoted!==false||
     !/^[0-9a-f]{64}$/.test(data.notes_sha256)||data.depth!=='authored'||
     !Number.isInteger(data.cut)||data.cut<=w.start||data.cut>w.end||
     !Array.isArray(data.samples)||data.samples.length<2||data.samples.length>1801)
    throw Error('Invalid movement review');
  const cuts=new Set(intake.flags.filter(f=>f.reasons.includes('timestamp-gap')).map(f=>f.frame));
  for(const [i,s] of data.samples.entries()){
    if(!Number.isInteger(s.frame)||s.frame<w.start||s.frame>=w.end||!Number.isFinite(s.pts)||
       Math.abs(s.pts-data.samples[0].pts-i/60)>.00001||s.pts<intake.pts_s[s.frame]-.00001||
       s.pts>=(intake.pts_s[s.frame+1]??Infinity)+.00001||
       !Array.isArray(s.actors)||s.actors.length!==2)throw Error('Invalid movement clock');
    if(i){
      for(let f=data.samples[i-1].frame+1;f<=s.frame;f++)
        if(cuts.has(f))throw Error('Split at timestamp gap');
    }
    for(const role of s.actors)for(const k of channels){
      const p=role[k];
      if(!p||!Array.isArray(p.xyz)||p.xyz.length!==3||p.xyz.some(v=>!Number.isFinite(v)||Math.abs(v)>6)||
         !['image-proxy','interpolated','occluded-estimate','long-gap-prior','authored'].includes(p.basis)||
         s.frame>=data.cut&&p.basis!=='authored')throw Error('Invalid movement evidence');
    }
  }
}

// Torso orientation from the long axis and an explicit facing prior. Rotate
// the pelvis rather than the entire model so groom gravity remains stable.
function solve(a,points,i){
  const goal=k=>vec(points[k].xyz), b=a.bones;
  const up=goal('chest').sub(goal('pelvis')).normalize();
  const side=i?up.clone().cross(new Vector3(0,0,-1)):new Vector3(1,0,0).addScaledVector(up,-up.x);
  if(up.lengthSq()<.99||side.lengthSq()<1e-6)throw Error('Unresolved torso direction');
  side.normalize();
  const forward=side.clone().cross(up);
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side,up,forward));
  const driver=i?b.pelvis:b.abdomen;
  orient(driver,q.clone().multiply(rotation(driver)));
  a.root.updateMatrixWorld(true);
  const target=goal('pelvis');
  if(!i)target.y=Math.min(target.y,position(b.pelvis).y-.065);
  a.root.position.add(target.sub(position(b.pelvis)));
  a.root.updateMatrixWorld(true);
  for(const [k,name] of sides.entries()){
    const {leg,arm}=a.contacts[k];
    const boot=goal(name+'Foot');
    const pole=goal(name+'Shin').sub(position(leg.upper));
    const standing=boot.y<.24&&!i;
    if(standing){
      boot.y=.09;
      pole.set((k?1:-1)*.24,0,1);
    }
    const rest=rotation(leg.tip);
    solveChain(leg,boot,pole,standing?{bend:.07,tip:.09}:null);
    if(standing)orient(leg.tip,rest);
    const elbow=side.clone().multiplyScalar(k?1:-1).addScaledVector(up,-.85).addScaledVector(forward,-.4);
    solveChain(arm,goal(name+'Hand'),elbow);
  }
}

// Symmetric Gaussian averaging with hemisphere correction. Keep inputs
// immutable so interpolation does not depend on playback or seek order.
function smooth(actors,rows,t){
  const near=rows.slice(Math.max(t-10,0),t+11),r=rows[t];
  actors.forEach((a,i)=>{
    const mean=get=>{
      const q=get(r.pose[i]),sum=new Quaternion(0,0,0,0);
      for(const n of near){
        const v=get(n.pose[i]),weight=Math.exp(-.5*((n.sample.pts-r.sample.pts)*17)**2)*(q.dot(v)<0?-1:1);
        sum.x+=v.x*weight;sum.y+=v.y*weight;sum.z+=v.z*weight;sum.w+=v.w*weight;
      }
      return sum.normalize();
    };
    a.root.position.copy(r.pose[i].p);
    a.root.quaternion.copy(mean(p=>p.q));
    Object.values(a.bones).forEach((b,k)=>b.quaternion.copy(mean(p=>p.local[k])));
    a.root.updateMatrixWorld(true);
  });
}

function support(r,carrier,probes,baseline){
  for(const [k,contact] of carrier.contacts.entries()){
    const target=vec(r.sample.actors[0][sides[k]+'Foot'].xyz);
    target.y=contact.ankle.y;
    bootFit(carrier,probes[0],k,{bones:bones(carrier)},
      {target,orientation:contact.footRest,stance:true},true,[],0);
  }
  r.correction=[null,null];
  for(const h of baseline.geometry[0].hands){
    if(h.name!=='carry')continue;
    const k=Number(h.side>0);
    probes.forEach(p=>p.update());
    const hit=probes[1].closest('carry',probes[0].hand(k));
    r.correction[k]=vec(hit.to).sub(vec(hit.from)).clampLength(0,.16);
  }
}

function carry(rows,t,carrier,probes){
  for(const [k,{arm}] of carrier.contacts.entries()){
    const offset=new Vector3();
    let sum=0;
    for(let d=-8;d<=8;d++){
      const w=Math.exp(-.5*(d/3)**2);
      const delta=rows[t+d]?.correction[k];
      if(delta)offset.addScaledVector(delta,w);
      sum+=w;
    }
    if(offset.lengthSq()<1e-12)continue;
    const q=rotation(arm.tip);
    solveChain(arm,position(arm.tip).addScaledVector(offset,1/sum),position(arm.lower).sub(position(arm.upper)));
    orient(arm.tip,q);
  }
  // Use the same triangle query as the existing native grip audit. A
  // geometric intersection is not proof of load transfer or grip quality.
  for(const [k,delta] of rows[t].correction.entries()){
    if(!delta)continue;
    const arm=carrier.contacts[k].arm;
    const query=handQuery(probes,0,k,'carry');
    const nodes=[arm.upper,arm.lower,arm.tip];
    const wrist=rotation(arm.tip),start=position(arm.tip);
    for(let iteration=0;iteration<4;iteration++){
      const hit=query();
      if(hit.gap<.0015)break;
      const move=vec(hit.to).sub(vec(hit.from)).multiplyScalar(.83);
      const target=position(arm.tip).add(move);
      if(target.distanceTo(start)>.045)break;
      const previous=nodes.map(n=>n.quaternion.clone());
      solveChain(arm,target,position(arm.lower).sub(position(arm.upper)));
      orient(arm.tip,wrist);
      const next=query();
      if(next.intersection||next.gap>=hit.gap){
        nodes.forEach((n,j)=>n.quaternion.copy(previous[j]));
        break;
      }
    }
  }
}

export function bakeMovement(data,actors,ep){
  const cache=rigCache(actors),initial=cache.save(),probes=actors.map(bindGeometry);
  const offsets=actors.map(a=>lengths(bones(a)));
  const origin=data.intake?data.intake.pts_s[data.intake.windows.find(w=>w.id===data.window).marker]:data.marker/30;
  if(!Number.isFinite(origin))throw Error('Missing impact marker');
  try{
    const rows=data.samples.map(sample=>{
      cache.restore(initial);
      actors.forEach((a,i)=>solve(a,sample.actors[i],i));
      const index=Math.min(ep.frames.length-1,Math.max(0,ep.beat+Math.round((sample.pts-origin)*60)));
      return {sample,index,pose:actors.map(a=>({p:a.root.position.clone(),q:a.root.quaternion.clone(),
        local:Object.values(a.bones).map(b=>b.quaternion.clone())}))};
    });
    for(const [t,r] of rows.entries()){
      cache.restore(initial);
      smooth(actors,rows,t);
      support(r,actors[0],probes,ep.demo.frames[r.index]);
      r.snapshot=cache.save();
    }
    for(const [t,r] of rows.entries()){
      cache.restore(r.snapshot);
      const frame=ep.frames[r.index];
      carry(rows,t,actors[0],probes);
      r.players=actors.map((a,i)=>({...frame.players[i],bones:bones(a),grip:ep.demo.frames[r.index].players[i].grip}));
      r.geometry=measurePose(actors,probes,frame,r.players);
      r.hits=narrowPhase(probes,r.geometry);
      r.players.forEach((p,i)=>{
        if(lengths(p.bones).some((v,k)=>!Number.isFinite(v)||Math.abs(v-offsets[i][k])>1e-5))
          throw Error('Fitted bone length drift');
      });
      r.snapshot=cache.save();
      delete r.pose;
    }
    for(const r of rows)delete r.correction;
    return rows;
  }finally{
    cache.restore(initial);
  }
}

export function movementAudit(motion,baseline){
  function pack(f,hits=f.hits){
    return {hits:hits.filter(h=>h.slot===0).map(h=>[h.name,h.gap,h.intersection]),
      bones:f.players.map(p=>p.bones),boots:f.geometry.map(g=>g.boots.map(b=>b.y)),
      hands:f.geometry.map(g=>g.hands.map(h=>h.gap))};
  }
  return motion.map(r=>[r.sample.frame,r.index,
    pack(baseline.frames[r.index],baseline.surfaces.frames[r.index].map(h=>h.hit)),pack(r)]);
}

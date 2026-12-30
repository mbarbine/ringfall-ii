// Search the loaded carry segment as a sequence. The grip solver owns the
// wrist point. Only small changes of wrist orientation / finger closure are
// free. Measure each hypothesis on the skinned hand, not the bone origins.
import {palmCenter} from '../../src/contact-patches.js';
import {solveChain} from '../../src/contact.js';
import {smooth} from '../../src/motion.js';
import {Quaternion,Vector3} from 'three';
import {applyFingerCurl} from '../../src/heritage/handPose.js';
import {handQuery} from './surface.mjs';
import {throwStage} from '../../src/performance.js';

const identity=new Quaternion();
const sq=x=>x*x;
const distance=(a,b)=>a.reduce((sum,q,i)=>sum+sq(q.angleTo(b[i])),0)/a.length;

function choices(actor,probe,other,k,bearing){
  const c=actor.contacts[k],hand=c.arm.tip;
  const fingers=actor.fingers.filter(f=>f.side===c.side);
  const nodes=[hand,...fingers.map(f=>f.bone)];
  const sample=()=>nodes.map(b=>b.quaternion.clone());
  const reset=q=>nodes.forEach((b,i)=>b.quaternion.copy(q[i]));
  const initial=sample(),origin=hand.getWorldPosition(new Vector3());
  const parent=hand.parent.getWorldQuaternion(new Quaternion());
  const measure=()=>{
    probe.update();
    return other.closest('carry',probe.hand(k));
  };
  const result=[],baseline=measure();
  function offer(curl,m){
    const q=sample(),turn=q[0].angleTo(initial[0]);
    // The native knuckles and wrist serve as a regularizer. Disallow any
    // material loss of proximity during bearing contact, even for a smoother fit.
    if(bearing && m.gap>Math.max(.003,baseline.gap)+.0001)return;
    const loss=(bearing?sq(Math.max(0,m.gap-.002)*1000):0)+20*sq(turn)+24*distance(q,initial);
    result.push({q,curl,turn,loss,before:baseline.gap,after:m.gap});
  }
  offer(null,baseline);
  for(const curl of [.6,.52,.44,.36,.28,.2]){
    hand.quaternion.copy(initial[0]);
    applyFingerCurl(fingers,curl,new Quaternion());
    const m=measure();
    offer(curl,m);
    if(!bearing || m.gap<.003)continue;
    const from=new Vector3(...m.from).sub(origin),to=new Vector3(...m.to).sub(origin);
    if(Math.min(from.length(),to.length())<.01)continue;
    const delta=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
    const turn=identity.clone().rotateTowards(delta,.32);
    // Conjugate a world-space change back to the native local wrist frame.
    hand.quaternion.copy(parent).invert().multiply(turn).multiply(parent).multiply(initial[0]);
    offer(curl,measure());
  }
  reset(initial);
  return result;
}

// Sampling can miss a fingertip crossing. Bracket the first clean
// solution between the proposed pose and its original wrist/fingers.
function limitContact(base,i,k,row,proposal){
  const {actors,probes,cache}=base;
  cache.restore(row.snapshot);
  const side=k?1:-1,actor=actors[i];
  const nodes=[actor.contacts[k].arm.tip,...actor.fingers.filter(f=>f.side===side).map(f=>f.bone)];
  const initial=nodes.map(b=>b.quaternion.clone());
  const contact=handQuery(probes,i,k,'carry'),before=contact();
  function trial(u){
    nodes.forEach((b,j)=>b.quaternion.slerpQuaternions(initial[j],proposal.q[j],u));
    return contact();
  }
  const margin=Math.min(.00045,before.gap);
  if(!margin||trial(1).gap>=margin)return proposal;
  let lo=0,hi=1;
  for(let n=0;n<9;n++){
    const u=(lo+hi)/2;
    if(trial(u).gap>=margin)lo=u;
    else hi=u;
  }
  trial(lo);
  const after=probes[1-i].closest('carry',probes[i].hand(k)).gap;
  if(after>proposal.before)return null;
  return {...proposal,turn:proposal.turn*lo,after,blend:lo,q:nodes.map(b=>b.quaternion.clone())};
}

const pos=b=>b.getWorldPosition(new Vector3());
const rot=b=>b.getWorldQuaternion(new Quaternion());

// A rear tie has no stamped wrist, so the normal transfer can move it.
// The other regions are opt-in only. Their original game goals stay in
// the authority sample and their displacement is a hard review hold.
function outward(other,k,name,origin){
  const {arm}=other.contacts[1-k],{pelvis,chest,head}=other.bones;
  const [a,b]=name==='collar'?[chest,head]:name==='forearm'?[arm.lower,arm.tip]:
    ['sleeve','shoulder'].includes(name)?[arm.upper,arm.lower]:[pelvis,chest];
  const p=pos(a),axis=pos(b).sub(p).normalize(),offset=origin.clone().sub(p);
  if(name==='waist')return offset.projectOnPlane(axis).normalize();
  return offset.addScaledVector(axis,-Math.max(0,Math.min(p.distanceTo(pos(b)),offset.dot(axis)))).normalize();
}

export function gripNodes(actor,k,full){
  const {upper,lower,tip}=actor.contacts[k].arm;
  const nodes=[upper,lower,tip];
  if(full)nodes.push(...actor.fingers.filter(f=>f.side===actor.contacts[k].side).map(f=>f.bone));
  return nodes;
}

function fitSurface(base,i,k,name){
  const {actors,probes}=base,actor=actors[i],chain=actor.contacts[k].arm;
  const {tip,lower,upper}=chain,waist=name==='waist';
  const origin=pos(tip),hand=rot(tip),pole=pos(lower).sub(pos(upper));
  const inspect=handQuery(probes,i,k,name),first=inspect();
  if(!first.intersection&&(waist||first.gap<=.0017))return null;
  const nodes=gripNodes(actor,k,!waist),old=nodes.map(b=>b.quaternion.clone());
  const reset=()=>nodes.forEach((b,j)=>b.quaternion.copy(old[j]));
  const radial=outward(actors[1-i],k,name,origin);
  const retract=pos(lower).sub(origin).normalize();
  const forward=pos(tip.getObjectByName((k?'right':'left')+'Middle1')).sub(origin).normalize();
  const fingers=actor.fingers.filter(f=>f.side===actor.contacts[k].side);
  const margin=waist?.00025:.0004;
  function search(normal){
    if(normal.lengthSq()<.99)return null;
    const tangent=forward.clone().cross(normal).normalize();
    function trial(d){
      reset();
      upper.updateWorldMatrix(true,true);
      const rotation=hand.clone();
      if(first.intersection&&!waist){
        const blend=Math.min(1,d/.060);
        if(tangent.lengthSq()>.99)rotation.premultiply(new Quaternion().setFromAxisAngle(tangent,blend*.225));
        applyFingerCurl(fingers,.79,new Quaternion());
        for(let j=3;j<nodes.length;j++)nodes[j].quaternion.slerp(old[j],1-blend);
      }
      solveChain(chain,origin.clone().addScaledVector(normal,d),pole);
      tip.quaternion.copy(rot(lower).invert().multiply(rotation)).normalize();
      return inspect().gap;
    }
    // Keep one endpoint clear and one overlapping. When the altered
    // opposing arm leaves an open gap, approach along its closest pair.
    let low=0,high=waist?.112:.125;
    if(!first.intersection){high=0;low=Math.min(.118,first.gap+.025);}
    if(first.intersection?trial(high)<margin:trial(low)>=margin)return null;
    for(let j=0;j<(waist?8:9);j++){
      const mid=(low+high)/2;
      if(trial(mid)<margin)low=mid;
      else high=mid;
    }
    const gap=trial(high),move=pos(tip).distanceTo(origin);
    if(gap>.004||move>.125||nodes.slice(0,3).some((b,j)=>b.quaternion.angleTo(old[j])>.54))return null;
    const q=nodes.map((b,j)=>old[j].clone().invert().multiply(b.quaternion).normalize());
    return {q,gap,move,i,k,name};
  }
  const axes=!first.intersection?[new Vector3(...first.to).sub(new Vector3(...first.from)).normalize()]:
    waist?[radial]:name==='carry'?[radial,retract,new Vector3(0,-1,0)]:[radial,retract];
  for(const axis of axes){
    const result=search(axis);
    if(result)return result;
    reset();
    upper.updateWorldMatrix(true,true);
  }
  return null;
}

function fitWaist(base,row,i,k){
  base.cache.restore(row.snapshot);
  return fitSurface(base,i,k,'waist');
}

function* planWaist(ep,base,plan){
  const i=1-ep.seat;
  const window=ep.frames.flatMap((r,t)=>r.geometry[i].hands.some(h=>h.name==='waist')?[t]:[]);
  if(!window.length)throw Error('No rear hold to fit');
  for(const [j,t] of window.entries()){
    for(const k of [0,1])plan[t][k]=fitWaist(base,ep.frames[t],i,k);
    yield (j+1)/window.length;
  }
  // Ease the fitted change in after the turn and out before guard.
  const a=window[0],b=window.at(-1);
  for(let j=1;j<7;j++)for(const k of [0,1])for(const [edge,t] of [[a,a-j],[b,b+j]]){
    if(plan[edge][k])plan[t][k]={...plan[edge][k],weight:smooth(1-j/7)};
  }
  return plan;
}

export function applyWaist(actor,plan,edits){
  for(const [k,f] of plan.entries()){
    if(!f)continue;
    const {upper,lower,tip}=actor.contacts[k].arm;
    const before=pos(tip),weight=f.weight??1;
    [upper,lower,tip].forEach((b,j)=>b.quaternion.multiply(identity.clone().slerp(f.q[j],weight)).normalize());
    upper.updateWorldMatrix(true,true);
    edits.push({joint:tip.name,basis:'inferred-waist-surface',weight,offset:pos(tip).sub(before).toArray()});
  }
}

export function* planGrip(ep,base){
  const {actors,probes,cache}=base;
  const plan=ep.frames.map(()=>[null,null]);
  if(ep.reversal)return yield* planWaist(ep,base,plan);
  const i=ep.seat;
  const bearing=ep.frames.flatMap((r,t)=>r.geometry[i].hands.some(h=>h.name==='carry')?[t]:[]);
  if(!bearing.length)throw Error('Missing fitted carry interval');
  for(let k=0;k<2;k++){
    const peak=Math.max(...bearing.map(t=>ep.frames[t].geometry[i].hands.find(h=>h.side===2*k-1).gap));
    if(peak<.004)continue;
    let path=[];
    const start=bearing[0]-4,end=bearing.at(-1)+4;
    for(let t=start;t<=end;t++){
      const row=ep.frames[t];
      if(row.match.players[i].mode!=='throw'||!throwStage(row.match.players[i]))throw Error('Bad carry phase');
      cache.restore(row.snapshot);
      probes[1-i].update();
      let next=choices(actors[i],probes[i],probes[1-i],k,bearing.includes(t));
      if(t===start||t===end)next=next.slice(0,1);
      for(const state of next){
        state.cost=path.length?Infinity:state.loss;
        for(const prev of path){
          const penalty=170*distance(state.q,prev.q)+160*sq(state.q[0].angleTo(prev.q[0]));
          const cost=prev.cost+state.loss+penalty;
          if(cost<state.cost){state.cost=cost;state.prev=prev;}
        }
      }
      path=next;
      yield (k+(t-start+1)/(end-start+1))/2;
    }
    for(let best=path[0],t=end;best;best=best.prev,t--){
      if(best.curl!==null){
        const {q,curl,turn,before,after}=best;
        const candidate={q,curl,turn,before,after};
        plan[t][k]=bearing.includes(t)?limitContact(base,i,k,ep.frames[t],candidate):candidate;
      }
    }
  }
  return plan;
}

export function applyGrip(actor,plan,edits){
  for(const [k,proposal] of plan.entries()){
    if(!proposal)continue;
    const c=actor.contacts[k];
    const {q,curl,turn,before,after}=proposal;
    const nodes=[c.arm.tip,...actor.fingers.filter(f=>f.side===c.side).map(f=>f.bone)];
    nodes.forEach((b,j)=>b.quaternion.copy(q[j]));
    edits.push({joint:c.arm.tip.name,basis:'fitted-skin-carry',curl,blend:proposal.blend??1,turn,before,after});
  }
}

// Solve in the same dependency order as poseTie. The forearm follows the
// hand on the collar and the sleeve follows the opposing shoulder post.
// Then measure *all* pairs again, including the two mutually coupled arms.
export function* planSkin(ep,base){
  if(ep.reversal)throw Error('The rear grip already uses a fitted waist');
  const plan=ep.frames.map(()=>[]),order=['collar','forearm','shoulder','sleeve','carry'];
  const window=ep.frames.filter(r=>r.geometry.some(g=>g.hands.length));
  const spans=new Map();
  for(const [j,row] of window.entries()){
    const t=row.match.tick;
    base.cache.restore(row.snapshot);
    applyGrip(base.actors[ep.seat],base.grip[t],[]);
    const pairs=row.geometry.flatMap((g,i)=>g.hands.map(({name,side})=>({i,k:Number(side>0),name})));
    pairs.sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));
    for(const {i,k,name} of pairs){
      if(!order.includes(name))throw Error('Unqualified contact region');
      const key=i+'/'+k+'/'+name;
      if(!spans.has(key))spans.set(key,{a:t,b:t});
      spans.get(key).b=t;
      const change=fitSurface(base,i,k,name);
      if(change)plan[t].push(change);
    }
    yield (j+1)/window.length;
  }
  // Ramp only outside the declared grip. Keep local rotation offsets
  // relative to the corresponding moving chain, never interpolate poses
  // across an authority break or from one fitted body to another.
  for(const [key,{a,b}] of spans){
    for(const [edge,sign] of [[a,-1],[b,1]]){
      const change=plan[edge].find(f=>f.i+'/'+f.k+'/'+f.name===key);
      if(!change)continue;
      for(let j=1;j<7;j++){
        const t=edge+sign*j;
        if(!plan[t]||t<=0||plan[t].some(f=>f.i===change.i&&f.k===change.k))break;
        plan[t].push({...change,weight:smooth(1-j/7)});
      }
    }
  }
  return plan;
}

export function applySkin(actors,plan,edits){
  for(const {i,k,name,q,weight=1} of plan){
    const actor=actors[i],nodes=gripNodes(actor,k,true),{arm,side}=actor.contacts[k];
    const start=pos(arm.tip),center=palmCenter(arm,new Vector3());
    nodes.forEach((b,j)=>b.quaternion.multiply(identity.clone().slerp(q[j],weight)).normalize());
    arm.upper.updateWorldMatrix(true,true);
    const offset=pos(arm.tip).sub(start).toArray();
    const palmM=palmCenter(arm,new Vector3()).distanceTo(center);
    edits[i].push({joint:arm.tip.name,side,region:name,basis:'experimental-surface-fit',weight,offset,palmM});
  }
}

// Offline approach search. A few spheres attached to each moving bone
// make candidate ranking inexpensive. Only the subsequent indexed skin
// and winding audit can admit an approach to the private comparison.
import {Quaternion,Vector3} from 'three';
import {smooth} from '../../src/motion.js';
import {gripNodes} from './grip.js';
import {angle} from './support-path.mjs';

export const approachTicks=12;
const up=new Vector3(0,1,0),identity=new Quaternion();
const pos=b=>b.getWorldPosition(new Vector3());
const rot=b=>b.getWorldQuaternion(new Quaternion());
const local=(a,b,q)=>b.clone().sub(a).applyQuaternion(q.clone().invert());
const sq=x=>x*x,positive=x=>Math.max(x,0);
const axis=(v,x)=>new Quaternion().setFromAxisAngle(v,x);
const delta=(a,b)=>a.map((q,j)=>q.clone().invert().multiply(b[j]).normalize());

export function armPose(actors,links){
  return links.map(({i,k})=>{
    const actor=actors[i],{arm}=actor.contacts[k];
    return {q:gripNodes(actor,k,true).map(n=>n.quaternion.clone()),shoulder:pos(arm.upper),
      elbow:pos(arm.lower),tip:pos(arm.tip)};
  });
}

// Express fitted segment lengths in each joint's own bind frame. Reuse
// the original moving shoulders, chest and head at this particular tick.
export function approachFrame(actors,links,source,goal,j){
  const body=actors.map(({bones})=>{
    const p=pos(bones.chest),h=pos(bones.head);
    return {p,balls:[[p,.164],[p.clone().lerp(pos(bones.pelvis),.42),.153],[h,.109],
      [h.clone().lerp(p,.20),.107],[h.clone().lerp(p,.45),.092]]};
  });
  const current=armPose(actors,links);
  const arms=links.map(({i,k},n)=>{
    const arm=actors[i].contacts[k].arm,pose=current[n];
    const w=rot(arm.upper),l=rot(arm.lower);
    const hand=pos(arm.tip.getObjectByName((k?'right':'left')+'Middle1'));
    const fwd=body[1-i].p.clone().sub(body[i].p).setY(0).normalize();
    if(fwd.lengthSq()<.999)throw Error('Missing horizontal approach');
    const offset=delta(source[n].q,goal[n].q).map(r=>identity.clone().slerp(r,smooth(j/approachTicks)));
    return {...pose,i,w,l,w0:w.clone().invert(),l0:l.clone().invert(),fwd,offset,
      lateral:fwd.clone().cross(up),sign:(k?-1:1)*(n%2?-1:1),
      upper:local(pose.shoulder,pose.elbow,w),lower:local(pose.elbow,pose.tip,l),
      palm:local(pose.tip,hand,rot(arm.tip))};
  });
  return {arms,body};
}

function steer(a,inverse,world,r){
  return inverse.clone().multiply(axis(up,r[0]*a.sign)).multiply(axis(a.lateral,r[1]))
    .multiply(axis(a.fwd,r[2]*a.sign)).multiply(world).normalize();
}

function project(a,r){
  const d0=steer(a,a.w0,a.w,r).multiply(a.offset[0]);
  const d1=steer(a,a.l0,a.l,r.slice(3)).multiply(a.offset[1]);
  const top=a.w.clone().multiply(d0),low=top.clone().multiply(a.q[1]).multiply(d1);
  const face=low.clone().multiply(a.q[2]).multiply(a.offset[2]);
  const e=a.upper.clone().applyQuaternion(top).add(a.shoulder),w=a.lower.clone().applyQuaternion(low).add(e);
  const center=a.palm.clone().applyQuaternion(face);
  const balls=[[e,.064],[e.clone().lerp(w,.21),.061],[e.clone().lerp(w,.42),.056],
    [e.clone().lerp(w,.62),.050],[e.clone().lerp(w,.81),.045],[w,.045],
    [w.clone().addScaledVector(center,.53),.053],[w.clone().addScaledVector(center,1.02),.051],
    [w.clone().addScaledVector(center,1.48),.041]];
  const upper=[[a.shoulder,.091],[a.shoulder.clone().lerp(e,.28),.087],
    [a.shoulder.clone().lerp(e,.55),.079],[a.shoulder.clone().lerp(e,.8),.074]];
  return {i:a.i,balls,upper,wrist:w,offset:w.clone().sub(a.tip),d:[d0,d1,a.offset[2]],
    flex:e.clone().sub(a.shoulder).angleTo(w.clone().sub(e))};
}

function clearance(a,b){
  let min=Infinity;
  for(const [p,r] of a)for(const [x,s] of b){
    const d=p.distanceToSquared(x);
    if(d<=.135)min=Math.min(min,Math.sqrt(d)-r-s);
  }
  return min;
}

// Three intermediate knots with zero offset from the original / solved
// endpoints. Each knot controls yaw, pitch and roll at four joints.
const zero=new Array(12).fill(0);
function curve(v,j){
  const h=j*4/approachTicks,k=Math.floor(h),t=h-k;
  const read=i=>i<=0||i>3?zero:v.slice((i-1)*12,i*12);
  const a=read(k-1),b=read(k),c=read(k+1),d=read(k+2);
  return b.map((x,n)=>x+.5*t*((c[n]-a[n])+t*((2*a[n]-5*x+4*c[n]-d[n])+t*(3*(x-c[n])+d[n]-a[n]))));
}

function pairAt(arms,k,v,j){
  const p=curve(v,j);
  return [project(arms[k],p.slice(0,6)),project(arms[k+1],p.slice(6))];
}
function cost(frames,k,v,room){
  let boundary=0,overlap=0,effort=0,acceleration=0,prev=null;
  for(const [j,{arms,body}] of frames.entries()){
    const pair=pairAt(arms,k,v,j),[a,b]=pair;
    if(j>0&&j<approachTicks){
      const gaps=[clearance(a.balls,b.balls),clearance(a.balls,b.upper),clearance(b.balls,a.upper),
        clearance(a.balls,body[b.i].balls),clearance(b.balls,body[a.i].balls)];
      const margin=Math.min(1,j*.5,(approachTicks-j)*.40);
      for(const g of gaps)overlap+=sq(positive(room*margin-.009-g));
    }
    for(const [n,s] of pair.entries()){
      const mag=s.offset.length(),turn=angle(s.d);
      boundary+=.6*(sq(positive(s.flex-2.68))+sq(positive(.064-s.flex)))+
        sq(positive(mag-.235))+sq(positive(turn-.67))*.2;
      effort+=sq(mag)+sq(turn)*.07;
      if(!prev)continue;
      const old=prev[n],step=old.offset.distanceTo(s.offset),change=angle(old.d,s.d);
      boundary+=sq(positive(step-.054))*3+sq(positive(change-.285))*.18;
      // Also charge the actual wrist. A smooth correction can otherwise
      // add to the fastest instant of the original reach.
      s.velocity=s.offset.clone().sub(old.offset);
      s.travel=s.wrist.clone().sub(old.wrist);
      acceleration+=72*sq(positive(s.travel.length()-.15));
      if(old.travel)acceleration+=.14*s.travel.distanceToSquared(old.travel);
      acceleration+=sq(step)*.12+sq(change)*.008;
      if(old.velocity)acceleration+=old.velocity.distanceToSquared(s.velocity);
    }
    prev=pair;
  }
  return 10*overlap+13*boundary+.002*effort+.019*acceleration;
}

// Use a private, reproducible proposal stream. The objective has no access
// to the match, input stream, opponent decisions or game random source.
function sampler(seed){
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  return ()=>Math.sqrt(-2*Math.log(Math.max(next(),1e-13)))*Math.cos(2*Math.PI*next());
}

function search(initial,normal,grade){
  let best={loss:grade(initial),v:initial};
  const mean=initial.slice(),sigma=initial.map(()=>.168);
  for(let j=0;j<100;j++){
    const population=[best];
    for(let n=0;n<30;n++){
      const v=mean.map((t,r)=>t+sigma[r]*normal());
      population.push({v,loss:grade(v)});
    }
    population.sort((a,b)=>a.loss-b.loss);
    best=population[0];
    const top=population.slice(0,7);
    for(let r=0;r<mean.length;r++){
      const m=top.reduce((a,b)=>a+b.v[r],0)/top.length;
      const dev=Math.sqrt(top.reduce((a,b)=>a+sq(b.v[r]-m),0)/top.length);
      mean[r]=m;
      sigma[r]=.77*sigma[r]+.23*Math.max(.005,dev);
    }
  }
  for(const step of [.035,.012,.005,.002])for(let rep=0;rep<2;rep++){
    for(let i=0;i<best.v.length;i++)for(const sign of [-1,1]){
      const v=best.v.slice();
      v[i]+=step*sign;
      const loss=grade(v);
      if(loss<best.loss)best={loss,v};
    }
  }
  if(!Number.isFinite(best.loss))throw Error('Incomplete approach objective');
  return best.v;
}

export function* solveApproach(frames){
  if(frames.length!==approachTicks+1||frames.some(f=>f.arms.length!==4))
    throw Error('Incomplete approach');
  const proposal=sampler(1273);
  function path(k,room,normal){
    const v=search(Array(3).fill([.11,.16,0,0,0,0,.22,-.15,0,0,0,0]).flat(),
      normal,candidate=>cost(frames,k,candidate,room));
    return frames.map(({arms},j)=>pairAt(arms,k,v,j).map((item,n)=>[
      ...item.d,...arms[k+n].offset.slice(3)
    ]));
  }
  const near=path(0,.031,proposal);
  // Try both a wider elbow arc and a tighter arc before giving up on
  // the second post. Each option still faces the same skin and step audit.
  for(const far of [
    ()=>path(2,.057,proposal),()=>path(2,.065,sampler(1283)),
    ()=>path(2,.090,sampler(1291)),()=>path(2,.040,sampler(1319))
  ]){
    const other=far();
    yield near.map((pair,t)=>pair.concat(other[t]));
  }
}

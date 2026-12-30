// Offline presentation only. All targets and poles are expressed in fitted
// world metres. Write local rotations only, preserving native bone offsets.
import {Vector3,Quaternion} from 'three';
import {solveChain} from '../../src/contact.js';
import {applyFingerCurl} from '../../src/heritage/handPose.js';
import {jointReach} from '../../src/joint-constraints.js';
import {smooth} from '../../src/motion.js';
import {throwStage} from '../../src/performance.js';
import {applyGrip,applyWaist} from './grip.js';
import {direction} from './guide.js';
import {hull,supportMargin} from './geometry.js';

const sides=['left','right'];
const vec=a=>new Vector3(...a);
const pos=b=>b.getWorldPosition(new Vector3());
const rot=b=>b.getWorldQuaternion(new Quaternion());
const identity=new Quaternion();
const worldRotation=(bone,q)=>{
  bone.quaternion.copy(rot(bone.parent).invert()).multiply(q).normalize();
  bone.updateWorldMatrix(false,true);
};
const swing=(a,b,weight,bound)=>{
  const delta=new Quaternion().setFromUnitVectors(a,b);
  const angle=identity.angleTo(delta);
  if(angle>1.75 || angle<1e-7)return null;
  return identity.clone().slerp(delta,Math.min(weight*(1-smooth((angle-1.05)/.7)),bound/angle));
};

function orient(bone,delta){
  worldRotation(bone,rot(bone).premultiply(delta));
}

// Project one constant stance anchor into the intersection of the successive
// horizontal reach discs. An infeasible step is measured after the IK pass.
function stance(rows,i,k,chain,preferred,reserve=.0002){
  const side=sides[k];
  const feet=rows.map(r=>vec(r.players[i].bones[side+'Foot']));
  const anchor=preferred?.clone()??feet[Math.floor(feet.length/2)].clone();
  const length=jointReach(chain,Infinity)-reserve;
  for(let pass=0;pass<8;pass++){
    for(const r of rows){
      const hip=vec(r.players[i].bones[side+'Thigh']);
      const radius=Math.sqrt(Math.max(0,length*length-(hip.y-anchor.y)**2));
      const d=Math.hypot(anchor.x-hip.x,anchor.z-hip.z);
      if(d>radius){anchor.x=hip.x+(anchor.x-hip.x)*radius/d;anchor.z=hip.z+(anchor.z-hip.z)*radius/d;}
    }
  }
  return anchor;
}

// The endpoint solution still has one free bend-plane angle. Pick a
// minimum-change sequence of small swivels to suppress isolated knee snaps
// on fast turns. Both end angles are locked. No boot point or flex changes.
function regularizeKnees(seq,chain,contact,rows,start,cache){
  let prior=[];
  const angles=[0,...Array.from({length:8},(_,i)=>[(i+1)*.035,-(i+1)*.035]).flat()];
  for(const [t,s] of seq.entries()){
    cache.restore(rows[start+t].snapshot);
    solveChain(chain,s.target,bootPole(contact,s.orientation));
    const hip=pos(chain.upper),axis=pos(chain.tip).sub(hip).normalize(),mid=pos(chain.lower).sub(hip);
    const next=[];
    // Retain an optimum per pair of successive angles. Keeping just the
    // last angle loses the velocity needed to penalize abrupt reversals.
    for(const [k,angle] of (!t||t===seq.length-1?[0]:angles).entries()){
      const p=mid.clone().applyAxisAngle(axis,angle).add(hip);
      const ending=[];
      if(!t)ending.push({angle,k,p,cost:0});
      for(const prev of prior){
        const speed=p.distanceTo(prev.p);
        const excess=Math.max(0,speed-.137);
        const x=p.x-prev.p.x,y=p.y-prev.p.y,z=p.z-prev.p.z;
        const bend=t===1?0:(x-prev.x)**2+(y-prev.y)**2+(z-prev.z)**2;
        const cost=prev.cost+angle**2+2*(angle-prev.angle)**2+4200*excess**2+24*bend;
        if(!ending[prev.k]||cost<ending[prev.k].cost)ending[prev.k]={angle,k,p,cost,prev,x,y,z};
      }
      next.push(...ending);
    }
    prior=next;
  }
  const best=prior.reduce((a,b)=>a.cost<=b.cost?a:b);
  for(let p=best,t=seq.length-1;p;p=p.prev,t--)seq[t].swivel=p.angle;
}

// Fit horizontal targets with a quadratic third-difference penalty. Each
// continuous stance gets exactly one unknown. Fix both endpoint blocks and
// repeat them on either side so stationary holds retain zero boundary speed.
// Clearance and sole orientation stay under the step and skin solvers.
function regularizeStride(seq){
  const weight=20; // Fixed 60 Hz pilot weight, calibrated on both initiators and starts.
  const blocks=[];
  const ids=seq.map((s,t)=>{
    if(!s.stance||!seq[t-1]?.stance)blocks.push(s);
    return blocks.length-1;
  });
  const n=blocks.length-2;
  if(n<=0)return;
  const rows=Array.from({length:n},()=>new Float64Array(n+2));
  for(const [t,s] of seq.entries()){
    const r=ids[t]-1;
    if(!rows[r])continue;
    rows[r][r]++;
    rows[r][n]+=s.target.x;
    rows[r][n+1]+=s.target.z;
  }
  const padded=[0,0,...ids,n+1,n+1];
  const coeff=[-1,3,-3,1];
  for(let j=0;j<padded.length-3;j++)for(let k=0;k<4;k++){
    const row=rows[padded[j+k]-1];
    if(!row)continue;
    for(let u=0;u<4;u++){
      const c=padded[j+u],v=weight*coeff[k]*coeff[u];
      if(c&&c<=n)row[c-1]+=v;
      else{
        row[n]-=v*blocks[c].target.x;
        row[n+1]-=v*blocks[c].target.z;
      }
    }
  }
  // Positive diagonal observation weights keep the normal matrix positive
  // definite. The interaction spans at most three adjacent unknowns.
  for(let j=0;j<n;j++){
    const pivot=rows[j];
    for(let k=j+1;k<Math.min(j+4,n);k++){
      const ratio=rows[k][j]/pivot[j];
      for(let u=j+1;u<n+2;u++)rows[k][u]-=ratio*pivot[u];
    }
  }
  for(let j=n-1;j>=0;j--){
    for(const axis of [n,n+1]){
      for(let k=j+1;k<Math.min(j+4,n);k++)rows[j][axis]-=rows[j][k]*rows[k][axis];
      rows[j][axis]/=rows[j][j];
    }
  }
  for(const [t,s] of seq.entries()){
    const id=ids[t],r=rows[id-1];
    if(r)s.target=new Vector3(r[n],s.target.y,r[n+1]);
  }
}

// A rear change of control contains a fast orbit with no game gait marks.
// Fit an alternating *assumed* step sequence to both original ankle paths.
// Search step count and first side jointly. Penalize implausible stretch,
// sharp changes in speed, long slips and departures from the fitted stance.
function turnPlan(ep,steps,actor,cache,i,start,end,firstLock,lastLock){
  const rows=ep.frames,span=end-start;
  const paths=actor.contacts.map((_,k)=>rows.slice(start,end+1).map(row=>{
    const p=row.players[i],name=sides[k]+'Foot';
    return {p:vec(p.bones[name]),q:new Quaternion(...p.orientations[name]),hip:vec(p.bones[sides[k]+'Thigh'])};
  }));
  for(const [k,path] of paths.entries()){
    const lock=(row,a)=>{if(a){row.p=a.target.clone();row.q=a.orientation.clone();}};
    lock(path[0],firstLock?.[k]);lock(path[span],lastLock?.[k]);
  }
  const arc=[0];
  for(let t=1;t<=span;t++)arc.push(arc[t-1]+.012+
    paths.reduce((s,path)=>s+path[t-1].p.distanceTo(path[t].p)/2,0));
  let best=Infinity,choice;
  for(let count=2;count<=6;count++)for(let first=0;first<2;first++)for(const reserve of [.035,.065,.095])for(const bias of [-.30,0,.28,.48]){
    const cuts=Array.from({length:count+1},(_,j)=>j===count?span:
      arc.findIndex((v,t)=>(1-bias)*v/arc[span]+bias*t/span>=j/count-1e-9));
    if(cuts.some((t,j)=>j && t-cuts[j-1]<2))continue;
    const trial=[];
    let cost=.008*count;
    for(const [k,path] of paths.entries()){
      const chain=actor.contacts[k].leg;
      const marks=[{a:0,b:0,...path[0]}];
      for(let j=0;j<count;j++){
        if((j+first)%2!==k)continue;
        const a=cuts[j],b=cuts[j+1]-1;
        const q=path[Math.floor((a+b)/2)].q;
        if(a===0)marks[0].b=b;
        else marks.push({a,b,p:stance(rows.slice(start+a,start+b+1),i,k,chain),q});
      }
      if(marks.at(-1).b===span-1)Object.assign(marks.at(-1),{b:span,...path[span]});
      else marks.push({a:span,b:span,...path[span]});
      // Keep the stance locked as a unit while fitting the length of
      // neighbouring swings. Endpoints join the unchanged procedural pose.
      for(let pass=0;pass<12;pass++)for(let j=1;j<marks.length;j++){
        const a=marks[j-1],b=marks[j];
        const d=b.p.clone().sub(a.p),limit=.196*(b.a-a.b);
        if(d.length()<=limit)continue;
        d.setLength(d.length()-limit);
        if(j>1)a.p.addScaledVector(d,j===marks.length-1?1:.5);
        if(j<marks.length-1)b.p.addScaledVector(d,j===1?-1:-.5);
      }
      for(const m of marks.slice(1,-1)){
        // Keep bend reserve for the takeoff and gather, away from a straight-knee singularity.
        m.p=stance(rows.slice(start+m.a,start+m.b+1),i,k,chain,m.p,reserve);
      }
      const seq=[];
      for(const [j,m] of marks.entries()){
        const last=marks[j-1];
        if(last)for(let t=last.b+1;t<m.a;t++){
          const u=(t-last.b)/(m.a-last.b),s=.42*u+.58*smooth(u);
          const arc=Math.sin(Math.PI*u),amplitude=Math.min(.048,last.p.distanceTo(m.p)*.16);
          const h=amplitude*arc**2;
          const target=last.p.clone().lerp(m.p,s);
          target.y+=h;
          seq[t]={target,orientation:last.q.clone().slerp(m.q,s),clearance:h,stance:false,
            swingAllowance:amplitude*(arc**1.5-arc**2)};
        }
        for(let t=m.a;t<=m.b;t++)seq[t]={target:m.p,orientation:m.q,stance:true};
      }
      if(lastLock||firstLock)regularizeStride(seq);
      // Regularize the ankle path before scoring. Limit the rate of
      // change of the world target on short, fast pivots. A softened
      // stance remains visible to the slide metric as a failed lock.
      for(let iter=0;iter<16;iter++){
        for(let j=1;j<=span;j++){
          const t=iter%2?span+1-j:j;
          const a=seq[t-1],b=seq[t],d=b.target.clone().sub(a.target);
          const length=d.length();
          if(length<=.235)continue;
          const w=t===1?0:t===span?1:a.stance===b.stance?.5:a.stance?.23:.77;
          d.multiplyScalar((length-.235)/length);
          a.target=a.target.clone().addScaledVector(d,w);
          b.target=b.target.clone().addScaledVector(d,w-1);
        }
      }
      let prev=new Vector3(),knee=null,kneeTravel=new Vector3();
      for(const [t,s] of seq.entries()){
        const v=s.target.clone().sub(seq[t-1]?.target??s.target);
        const d=path[t].hip.distanceTo(s.target);
        const stretch=d-jointReach(chain,d);
        const turn=path[t].q.angleTo(s.orientation);
        cost+=s.target.distanceToSquared(path[t].p)+20*stretch**2+1.5*prev.distanceToSquared(v)
          +20*Math.max(0,v.length()-.26)**2+.08*turn**2;
        if(turn>.45)s.orientation=path[t].q.clone().rotateTowards(s.orientation,.45);
        // Evaluate the candidate with the same IK used for playback.
        cache.restore(rows[start+t].snapshot);
        const c=actor.contacts[k],pole=bootPole(c,s.orientation);
        solveChain(c.leg,s.target,pole);
        const current=pos(c.leg.lower);
        const travel=current.clone().sub(knee??current);
        if(knee)cost+=900*Math.max(0,travel.length()-.16)**2+1.2*travel.distanceToSquared(kneeTravel);
        if(t && (s.clearance??0)<.006 && (seq[t-1].clearance??0)<.006)
          cost+=155*Math.max(0,v.length()-.012)**2;
        knee=current;kneeTravel=travel;
        s.basis=s.stance?'assumed-turn-support':'assumed-turn-swing';
        prev=v;
      }
      trial.push(seq);
    }
    if(cost<best){best=cost;choice=trial;}
  }
  if(choice)for(const [k,c] of actor.contacts.entries()){
    // Preserve the selected stride timings and broaden the toe-off and
    // gather arc for the actual boot skin before solving the final knee.
    // A 1.5-power sine still has zero endpoint slope. No grounded boot lifts.
    for(const s of choice[k])if(s.swingAllowance>0){
      s.clearance+=s.swingAllowance;
      s.target.y+=s.swingAllowance;
    }
    regularizeKnees(choice[k],c.leg,c,rows,start,cache);
    for(let t=0;t<=span;t++)steps[start+t][i][k]=choice[k][t];
  }
}

// Replant into a lift instead of leaving the combined torso projection
// beyond the skinned boots. Only use a foot with real clearance on both
// sides of an uninterrupted double stance. Keep the other foot unchanged.
// This is static balance geometry, not an estimate of pressure or impulse.
function carryPlan(ep,steps,actors,cache){
  const rows=ep.frames,i=ep.seat;
  const loaded=rows.flatMap((r,t)=>r.geometry[i].hands.some(g=>g.name==='carry')?[t]:[]);
  if(!loaded.length||loaded.some(t=>rows[t].geometry[i].supportArea.boots!==2))return;
  const mid=loaded[Math.floor(loaded.length/2)];
  const proxy=rows[mid].geometry[i];
  const forward=vec(proxy.balance).sub(vec(proxy.torso)).setY(0);
  if(forward.length()<.08)return;
  forward.normalize();
  const lateral=new Vector3(-forward.z,0,forward.x);
  const worst=Math.min(...loaded.map(t=>rows[t].geometry[i].supportArea.marginM));
  if(worst>=.01)return;
  let best=null;
  for(const [k,c] of actors[i].contacts.entries()){
    const name=sides[k]+'Foot';
    const boot=t=>rows[t].geometry[i].boots[k];
    const near=t=>boot(t).y<=.0001||rows[t].players[i].support===k;
    let a=loaded[0],b=loaded.at(-1);
    while(a>0&&near(a-1))a--;
    while(b<rows.length-1&&near(b+1))b++;
    let start=a,end=b;
    while(start>0&&!near(start-1))start--;
    while(end<rows.length-1&&!near(end+1))end++;
    // Sufficient time for both transfer steps, with a stable opposite
    // ankle while the selected boot has no contact with the mat.
    if(a-start<4||end-b<4||!start||end>=rows.length-1)continue;
    if(rows.slice(start,end+1).some(r=>r.match.players[i].mode!=='throw'))continue;
    if([rows.slice(start,a),rows.slice(b+1,end+1)].some(run=>!run.some(r=>r.geometry[i].boots[k].y>.01)))continue;
    const base=vec(rows[mid].players[i].bones[name]);
    const plant=rows.slice(a,b+1);
    const depart=vec(rows[start-1].players[i].bones[name]),arrive=vec(rows[end+1].players[i].bones[name]);
    for(const across of [0,.04,-.04,.08,-.08,.12,-.12,.16,-.16,.2,-.2])for(let n=0;n<=24;n++){
      const preference=base.clone().addScaledVector(forward,n*.025).addScaledVector(lateral,across);
      const target=stance(plant,i,k,c.leg,preference,.018);
      const shift=target.distanceTo(base);
      // A heavy partner can require a shorter, more forward step. Measure
      // both real swing paths rather than rejecting a reachable placement
      // on the basis of its distance from the abandoned stance.
      const approach=target.distanceTo(depart),exit=target.distanceTo(arrive);
      const change=shift>.37||shift/(a-start+1)>.085;
      if(change&&(Math.max(approach,exit)>jointReach(c.leg,Infinity)*.66||
        approach/(a-start+1)>.085||exit/(end-b+1)>.085))continue;
      const minMargin=Math.min(...loaded.map(t=>{
        const {balance,boots}=rows[t].geometry[i];
        const d=target.clone().sub(vec(rows[t].players[i].bones[name]));
        const outline=hull([...boots[1-k].outline,...boot(t).outline.map(([x,z])=>[x+d.x,z+d.z])]);
        return supportMargin(outline,[balance[0],balance[2]])??-1;
      }));
      if(minMargin<worst+.02)continue;
      const cost=shift**2+2*across**2+240*Math.max(0,.02-minMargin)**2+(change?.1:0);
      if(!best||cost<best.cost)best={cost,target,k,a,b,start:start-1,end:end+1,name,change};
    }
  }
  if(!best)return;
  const {k,a,b,start,end,name,target,change}=best;
  const q=new Quaternion(...rows[mid].players[i].orientations[name]);
  for(let t=start+1;t<end;t++){
    const stance=t>=a&&t<=b;
    const u=stance?1:t<a?(t-start)/(a-start):(end-t)/(end-b);
    const f=rows[t].players[i],weight=smooth(u);
    const clearance=stance?0:.047*Math.sin(Math.PI*u)**1.5;
    const anchor=change&&!stance?rows[t<a?start:end].players[i]:f;
    const p=vec(anchor.bones[name]).lerp(target,weight);
    p.y=Math.max(p.y,target.y+clearance);
    steps[t][i][k]={target:p,orientation:new Quaternion(...f.orientations[name]).slerp(q,weight),
      stance,clearance,basis:stance?'assumed-load-support':'load-transfer-step'};
  }
  regularizeKnees(steps.slice(start+1,end).map(s=>s[i][k]),actors[i].contacts[k].leg,actors[i].contacts[k],rows,start+1,cache);
}

// A hand can carry the brace while a boot gathers underneath the hips.
// Infer one new stance only during the late down -> ready transition. Select
// the leading boot by its fitted approach to the mat, never by seat number.
// Do not pin the trailing leg, or pull either boot down during the throw.
// The nearest fingertip tells us when to examine a post. It is not a
// palm contact. Fit one plane and one feasible wrist over the whole brace.
// Preserve the game's elbow swivel and bound open-hand flexion as in
// finishContacts, separating the wrist bend from forearm pronation.
const down=new Vector3(0,-1,0),up=new Vector3(0,1,0);
function palmAxes(tip,side){
  const joint=label=>pos(tip.getObjectByName(side+label+'1'));
  const axis=joint('Middle').sub(pos(tip)).normalize();
  const normal=joint('Index').sub(joint('Little')).cross(axis).normalize();
  if(side==='right')normal.negate();
  return {axis,normal};
}

function postPlan(ep,steps,actor,cache,i,lock){
  const rows=ep.frames;
  const start=rows.findIndex((r,t)=>t>=lock-18 && t<lock && r.players[i].mode==='down' &&
    r.geometry[i].handFloor.some(y=>y<.012));
  if(start<0)return;
  const h=rows[start].geometry[i].handFloor,k=Number(h[1]<h[0]),side=sides[k];
  const chain=actor.contacts[k].arm,{upper,lower,tip}=chain;
  const limit=jointReach(chain,Infinity)-.012;
  const wrist=t=>vec(rows[t].players[i].bones[tip.name]);
  const shoulder=t=>vec(rows[t].players[i].bones[upper.name]);
  // Initial stand-off in fitted metres. The actual surface and tape get
  // tested again after the solve. Never lengthen either arm segment.
  const mid=wrist(Math.min(start+3,lock)).setY(.029);
  let end=start-1;
  while(end<lock && shoulder(end+1).distanceTo(mid)<=limit)end++;
  for(;end>=start+4;end--){
    const ticks=Array.from({length:end-start+1},(_,j)=>j+start);
    const anchor=ticks.reduce((v,t)=>v.add(wrist(t)),new Vector3()).divideScalar(ticks.length).setY(mid.y);
    // Project into the intersection of all the horizontal reach discs.
    for(let pass=0;pass<6;pass++)for(const t of ticks){
      const h=shoulder(t),offset=anchor.clone().sub(h).setY(0);
      const radius=Math.sqrt(Math.max(0,limit**2-(h.y-anchor.y)**2));
      if(offset.length()>radius)anchor.copy(h.add(offset.setLength(radius))).setY(mid.y);
    }
    if(ticks.some(t=>anchor.distanceTo(shoulder(t))>limit+.00001 || wrist(t).distanceTo(anchor)>.065))continue;
    const poses=ticks.map(t=>{
      cache.restore(rows[t].snapshot);
      const initial=rot(tip);
      solveChain(chain,anchor,pos(lower).sub(pos(upper)));
      const axis=pos(tip).sub(pos(lower)).normalize();
      return {initial,axis};
    });
    cache.restore(rows[start].snapshot);
    const {axis,normal}=palmAxes(tip,side);
    const flat=new Quaternion().setFromUnitVectors(normal,down);
    axis.applyQuaternion(flat);
    const rest=rot(tip).premultiply(flat);
    // Search one constant in-plane angle, rather than recomputing a heading
    // from a near-vertical forearm (undefined on reaching the zenith).
    let orientation,cost=Infinity;
    for(let angle=-72;angle<72;angle++){
      const yaw=new Quaternion().setFromAxisAngle(up,angle*Math.PI/72);
      const q=rest.clone().premultiply(yaw);
      const dir=axis.clone().applyQuaternion(yaw);
      const worst=Math.max(...poses.map(p=>p.axis.angleTo(dir)));
      const turn=Math.max(...poses.map(p=>p.initial.angleTo(q)));
      if(worst>1.60||turn>2.70)continue;
      const trial=worst+.18*turn;
      if(trial<cost){orientation=q;cost=trial;}
    }
    if(!orientation)continue;
    for(let t=start-12;t<=end+14;t++){
      if(rows[t]?.players[i].mode!=='down')continue;
      const mix=smooth(Math.min(1,(t-start+13)/13,(end+15-t)/15));
      // Turn the open hand before moving the wrist off its current path.
      const follow=smooth(Math.max(0,Math.min(1,(t-start+6)/6,(end+7-t)/7)));
      steps[t][i].brace={anchor,orientation,k,mix,follow,planted:t>=start&&t<=end};
    }
    return;
  }
}

function fitBrace(actor,chain,brace,edits){
  const {k,mix,anchor,orientation,planted}=brace;
  const {upper,lower,tip}=chain,side=sides[k];
  const wrist=pos(tip);
  const q=rot(tip).slerp(orientation,mix);
  if(brace.follow)solve(chain,wrist.clone().lerp(anchor,brace.follow),pos(lower).sub(pos(upper)),q);
  else worldRotation(tip,q);
  const fingers=actor.fingers.filter(f=>f.side===2*k-1);
  const original=fingers.map(f=>f.bone.quaternion.clone());
  applyFingerCurl(fingers,0,new Quaternion());
  for(const f of fingers)if(!f.thumb)
    f.bone.quaternion.multiply(new Quaternion().setFromAxisAngle(f.curlAxis,-.39*(f.link===0?1:.25)));
  const root=tip.getObjectByName(side+'Thumb1');
  const path=pos(tip.getObjectByName(side+'Thumb3')).sub(pos(root));
  const n=palmAxes(tip,side).normal;
  const span=Math.min(.017,path.length());
  const thumb=path.clone().projectOnPlane(n).setLength(Math.sqrt(Math.max(0,path.lengthSq()-span**2))).addScaledVector(n,span);
  orient(root,new Quaternion().setFromUnitVectors(path.normalize(),thumb.normalize()));
  for(const [j,f] of fingers.entries())f.bone.quaternion.slerp(original[j],1-mix);
  const {axis}=palmAxes(tip,side),arm=pos(tip).sub(pos(lower)).normalize();
  const angle=arm.angleTo(axis);
  if(angle>1.65)orient(tip,identity.clone().slerp(new Quaternion().setFromUnitVectors(axis,arm),1-1.65/angle));
  edits.push({joint:tip.name,basis:'assumed-mat-brace',planted,mix,anchor:anchor.toArray(),
    residualM:planted?anchor.distanceTo(pos(tip)):null,offsetM:wrist.distanceTo(pos(tip)),bend:Math.min(1.65,angle)});
}

function recoveryPlan(ep,steps,actors,cache){
  const i=1-ep.seat,end=ep.ready[i],rows=ep.frames;
  const late=rows.flatMap(({match},t)=>{
    const f=match.players[i];
    return f.mode==='down'&&f.age/f.duration>=.67&&t<end?[t]:[];
  });
  if(!late.length)return;
  const cost=k=>late.reduce((sum,t)=>sum+Math.abs(rows[t].geometry[i].boots[k].y),0);
  const k=cost(0)<cost(1)?0:1,name=sides[k]+'Foot',hip=sides[k]+'Thigh';
  const {leg}=actors[i].contacts[k],limit=jointReach(leg,Infinity)-.025;
  const ready=rows[end].players[i],target=vec(ready.bones[name]);
  const orientation=new Quaternion(...ready.orientations[name]);
  // Find the earliest tick from which the exact next ready stance remains
  // reachable. Require a low hand during the gather or leave the pose alone.
  let lock=end;
  for(let t=end-1;t>=late[0];t--){
    if(vec(rows[t].players[i].bones[hip]).distanceTo(target)>limit)break;
    lock=t;
  }
  const brace=late.find(t=>rows[t].geometry[i].handFloor.some(y=>y<=.022));
  if(brace===undefined)return;
  lock=Math.max(lock,brace+6);
  if(lock+6>=end)return;
  postPlan(ep,steps,actors[i],cache,i,lock);
  const begin=Math.max(late[0],lock-10);
  for(let t=begin;t<end;t++){
    const row=rows[t],p=row.players[i],u=Math.min(1,(t-begin)/(lock-begin));
    const a=smooth(u),stance=t>=lock;
    const q=new Quaternion(...p.orientations[name]).slerp(orientation,a);
    const lift=.020*Math.sin(Math.PI*u)**2;
    const v=vec(p.bones[name]).lerp(target,a);
    v.y+=lift;
    steps[t][i][k]={target:v,orientation:q,stance,clearance:lift,keepBend:true,
      basis:stance?'assumed-rise-support':'recovery-gather'};
  }
}

// The rear grip gets two fixed footprints for its actual bearing interval.
// Advance the trailing boot and recheck both reaches. Fit a short stride
// covering all torso projections while preserving the leading boot and
// swing clearance. This is a static geometry prior, never a force estimate.
function waistPlan(ep,actor,i,release){
  const rows=ep.frames,loaded=rows.flatMap((r,t)=>
    r.geometry[i].hands.some(h=>h.name==='waist')?[t]:[]);
  const a=loaded[0],b=loaded.at(-1);
  if(!loaded.length||b-a+1!==loaded.length||a<=ep.beat||b>release||
     loaded.some(t=>rows[t].geometry[i].supportArea.boots!==2))return null;
  const mid=rows[loaded[Math.floor(loaded.length/2)]];
  const bearing=rows.slice(a,release+1),{boots,torso}=mid.geometry[i];
  const forward=vec(mid.geometry[1-i].torso).sub(vec(torso)).setY(0);
  if(forward.length()<.1)return null;
  forward.normalize();
  const feet=actor.contacts.map((c,k)=>{
    const name=sides[k]+'Foot';
    const base=vec(mid.players[i].bones[name]);
    return {base,orientation:new Quaternion(...mid.players[i].orientations[name])};
  });
  const trailing=feet[0].base.dot(forward)<feet[1].base.dot(forward)?0:1;
  let best=null;
  for(let step=0;step<=22;step++){
    const offsets=[],anchors=[];
    for(const [k,c] of actor.contacts.entries()){
      const {base,orientation}=feet[k],pref=base.clone();
      if(k===trailing)pref.addScaledVector(forward,.01*step);
      const target=stance(bearing,i,k,c.leg,pref,.015);
      const offset=target.clone().sub(base);
      offsets.push(offset);
      anchors.push({target,orientation,stance:true,basis:'assumed-waist-support'});
    }
    const outline=hull(boots.flatMap((boot,k)=>boot.outline.map(([x,z])=>[x+offsets[k].x,z+offsets[k].z])));
    const margin=Math.min(...bearing.map(r=>{
      const [x,,z]=r.geometry[i].torso;
      return supportMargin(outline,[x,z])??-1;
    }));
    const cost=offsets.reduce((s,v)=>s+v.lengthSq(),0)+320*Math.max(0,.015-margin)**2;
    if(!best||best.cost>cost)best={anchors,margin,cost,start:a};
  }
  return best?.margin>=.005?best:null;
}

export function plantPlan(ep,actors,cache){
  const steps=ep.frames.map(()=>[[null,null],[null,null]]);
  const tie=ep.marks.find(m=>m.label==='Tie-up').tick;
  // A unilateral clamp alone creates a velocity kink when the toes
  // leave the mat. Blend a positive-only clearance envelope leading into
  // the lift. Do not touch the actual airborne arc or the landing window.
  for(const [t,row] of ep.frames.entries())for(const [i,f] of row.match.players.entries()){
    const u=f.mode==='thrown'?throwStage(f):0;
    if(!u||u>.32)continue;
    steps[t][i].lift=row.geometry[i].boots.map(({y},k)=>{
      if(y>.20)return 0;
      let soft=0;
      for(let j=-2;j<=2;j++){
        const other=ep.frames[t+j];
        if(other?.match.players[i].mode==='thrown')
          soft+=(3-Math.abs(j))*Math.max(0,other.geometry[i].boots[k].y)/9;
      }
      const lift=smooth((u-.05-.033*k)/.15)*(1-smooth((u-.21)/.085));
      return Math.max(soft,.043*lift);
    });
  }
  if(!ep.reversal){carryPlan(ep,steps,actors,cache);recoveryPlan(ep,steps,actors,cache);}
  if(ep.reversal)for(const [i,actor] of actors.entries()){
    const release=ep.both-7,waist=waistPlan(ep,actor,i,release),end=waist?.start??ep.beat+27;
    turnPlan(ep,steps,actor,cache,i,ep.beat-3,end,null,waist?.anchors);
    turnPlan(ep,steps,actor,cache,i,release,ep.frames.length-1,waist?.anchors);
    if(waist)for(let t=end;t<=release;t++)steps[t][i]=waist.anchors;
  }
  if(!ep.approach){
    for(const [i,a] of actors.entries())for(const [k,c] of a.contacts.entries()){
      const target=vec(ep.frames[tie].players[i].bones[sides[k]+'Foot']);
      target.y=c.ankle.y;
      steps[0][i][k]={target:stance(ep.frames.slice(0,2),i,k,c.leg,target),stance:true,basis:'assumed-entry-support'};
    }
    return steps;
  }
  for(const [i,a] of actors.entries())for(const [k,c] of a.contacts.entries()){
    const name=sides[k]+'Foot';
    const supported=t=>ep.frames[t]?.players[i].fit.gaitSupport?.some(x=>x.side===c.side);
    const checkpoints=[];
    for(let t=0;t<tie;t++){
      if(!supported(t))continue;
      // A shorter stride can leave one frame between two stance tags.
      // Include that heel strike in the same reach intersection as the
      // following stance. Never pin a lifted boot or a second support.
      const prior=ep.frames[t-1],feet=prior?.geometry[i].boots;
      const early=t>1&&feet.every(b=>b.y>.006)&&feet[k].y<.035&&
        feet[k].y<feet[1-k].y&&!prior.players[i].fit.gaitSupport?.length;
      const start=early?t-1:t;
      while(t+1<tie&&supported(t+1))t++;
      const p=stance(ep.frames.slice(start===1?0:start,t+1),i,k,c.leg,undefined,early?.003:.0002);
      // Extend the first double support to tick zero so there is no
      // backwards launch from a neutral stance on the opening bell.
      checkpoints.push({start:start===1?0:start,end:t,p});
    }
    if(!checkpoints.length)continue;
    const goal=vec(ep.frames[tie].players[i].bones[name]);
    const last=checkpoints.at(-1);
    if(last.end===tie-1){
      // Anticipate the next support position if it remains reachable.
      // This avoids both a teleport and two simultaneously unweighted feet.
      last.p=stance(ep.frames.slice(last.start,tie+1),i,k,c.leg,goal);
      last.p.y=c.ankle.y;
      steps[tie][i][k]={target:last.p,stance:true};
    }
    checkpoints.push({start:tie,end:tie,p:goal});
    for(const [j,mark] of checkpoints.entries()){
      for(let t=mark.start;t<=mark.end&&t<tie;t++)steps[t][i][k]={target:mark.p,stance:true};
      if(!j)continue;
      const last=checkpoints[j-1];
      for(let t=last.end+1;t<mark.start;t++){
        const u=(t-last.end)/(mark.start-last.end);
        const target=last.p.clone().lerp(mark.p,smooth(u));
        target.y=ep.frames[t].players[i].bones[name][1];
        steps[t][i][k]={target,stance:false,clearance:.048*Math.sin(Math.PI*u)**2};
      }
    }
  }
  return steps;
}

function driveAxis(guide,t,i,bones,a,b,edits,gain,limit){
  const cue=direction(guide,t,i,a,b);
  if(!cue)return;
  const v=pos(bones[b]).sub(pos(bones[a])).normalize();
  const q=swing(v,cue.axis,gain*cue.weight,limit);
  if(!q)return;
  orient(bones[a],q);
  edits.push({joint:a,basis:cue.basis,angle:identity.angleTo(q)});
}

function torso(guide,t,i,bones,edits,gain){
  const cue=direction(guide,t,i,'pelvis','chest');
  if(cue){
    const line=pos(bones.chest).sub(pos(bones.pelvis)).normalize();
    const q=swing(line,cue.axis,gain*cue.weight,.12);
    if(q){
      // The 15-point reference skips abdomen. Share the bend along both
      // fitted links instead of aiming the native pelvis straight at chest.
      for(const [name,portion] of [['pelvis',.27],['abdomen',.73]]){
        const part=identity.clone().slerp(q,portion);
        orient(bones[name],part);
        edits.push({joint:name,basis:cue.basis,angle:identity.angleTo(part)});
      }
    }
  }
  driveAxis(guide,t,i,bones,'chest','head',edits,gain,.13);
  // Estimate chest twist only from an eligible shoulder pair. Terminal
  // orientations and all fingers keep the native performance as a prior.
  const width=direction(guide,t,i,'leftUpperArm','rightUpperArm');
  if(!width)return;
  const axis=pos(bones.head).sub(pos(bones.chest)).normalize();
  const from=pos(bones.rightUpperArm).sub(pos(bones.leftUpperArm)).projectOnPlane(axis);
  const to=width.axis.projectOnPlane(axis);
  if(from.lengthSq()<.01||to.lengthSq()<.1)return;
  const theta=Math.atan2(from.clone().cross(to).dot(axis),from.dot(to));
  if(Math.abs(theta)>1.3)return;
  const twist=Math.max(-.11,Math.min(.11,theta*width.weight*gain));
  orient(bones.chest,new Quaternion().setFromAxisAngle(axis,twist));
  edits.push({joint:'chest',basis:width.basis,twist});
}

function solve(chain,target,pole,orientation,surface=null){
  solveChain(chain,target,pole,surface);
  worldRotation(chain.tip,orientation);
}

// Preserve the fitted lengths and solve the swivel of the two links in
// their native reach envelope. Do not carry a hidden elbow across a cut.
function limb(guide,t,i,chain,edits,gain){
  const {upper,lower,tip,first,second}=chain;
  const near=direction(guide,t,i,upper.name,lower.name);
  const far=direction(guide,t,i,lower.name,tip.name);
  if(!near||!far||!gain)return;
  const origin=pos(upper),mid=pos(lower),end=pos(tip);
  const a=mid.clone().sub(origin).normalize(),b=end.clone().sub(mid).normalize();
  const qa=swing(a,near.axis,gain*near.weight,.28),qb=swing(b,far.axis,gain*far.weight,.32);
  if(!qa&&!qb)return;
  if(qa)a.applyQuaternion(qa);
  if(qb)b.applyQuaternion(qb);
  const target=origin.clone().addScaledVector(a,first).addScaledVector(b,second);
  const links=[upper,lower,tip],prior=links.map(b=>b.quaternion.clone());
  solve(chain,target,a,rot(tip));
  if(links.some((b,k)=>b.quaternion.angleTo(prior[k])>.57) ||
      pos(tip).distanceTo(target)>end.distanceTo(target)+1e-5){
    links.forEach((b,k)=>b.quaternion.copy(prior[k]));
    upper.updateWorldMatrix(true,true);
    return;
  }
  edits.push({joint:tip.name,basis:[...near.basis,...far.basis],offset:pos(tip).sub(end).toArray()});
}

// A fixed wrist or ankle still leaves a free elbow/knee swivel. Fit only
// that angle to the supported bend plane. No change to the endpoint, flex,
// bone length or world hand/boot orientation is allowed.
function swivel(guide,t,i,chain,edits,gain){
  const {upper,lower,tip}=chain;
  const a=direction(guide,t,i,upper.name,lower.name),b=direction(guide,t,i,lower.name,tip.name);
  if(!a||!b||gain<=0)return;
  const origin=pos(upper),end=pos(tip),mid=pos(lower);
  const axis=end.clone().sub(origin).normalize();
  const from=mid.clone().sub(origin).projectOnPlane(axis);
  const to=a.axis.clone().sub(b.axis).projectOnPlane(axis);
  if(from.length()<.035||to.length()<.12)return;
  const angle=Math.atan2(from.clone().cross(to).dot(axis),from.dot(to));
  if(Math.abs(angle)>1.35)return;
  const turn=Math.max(-.145,Math.min(.145,angle*Math.min(a.weight,b.weight)*gain));
  const prior=rot(upper),orientation=rot(tip);
  orient(upper,new Quaternion().setFromAxisAngle(axis,turn));
  worldRotation(tip,orientation);
  if(pos(lower).y<Math.min(.072,mid.y)-1e-6 || pos(tip).distanceTo(end)>1e-6){
    worldRotation(upper,prior);worldRotation(tip,orientation);
    return;
  }
  edits.push({joint:lower.name,basis:[...a.basis,...b.basis],swivel:turn});
}

function bootPole(contact,orientation){
  return new Vector3(.09*contact.side,0,1)
    .applyQuaternion(orientation.clone().multiply(contact.footRest.clone().invert()));
}

export function bootFit(actor,probe,k,p,step,support,edits,clearance){
  const chain=actor.contacts[k].leg,{upper,lower,tip}=chain;
  const start=pos(tip),original=vec(p.bones[tip.name]);
  const target=step?.target.clone()??start.clone();
  const orientation=step?.orientation??new Quaternion(...p.orientations[tip.name]);
  if(support&&!step)target.copy(original);
  // An old knee direction nearly parallel to a new reach line can flip
  // the bend by pi. Use the game's plantBoot pole in the fitted boot frame.
  const contact=actor.contacts[k];
  const pole=step&&!step.keepBend?bootPole(contact,orientation):pos(lower).sub(pos(upper));
  if(support || step || Math.abs(start.y-original.y)>.00001)
    solve(chain,target,pole,orientation);
  // Correct the actual fitted skin, including turned toes. Airborne and
  // recovering feet only get unilateral floor clearance, never a down pull.
  let correction=0;
  for(let j=0;j<3;j++){
    probe.update();
    const y=probe.boot(k).y-(step?.clearance??clearance);
    if(Math.abs(y)<.000001 || (y>0&&!support))break;
    const goal=pos(tip);
    goal.y-=y;
    correction-=y;
    if(support){
      // Reproject into the actual reachable disc after skin correction.
      const hip=pos(upper),d=goal.clone().sub(hip);
      const radius=Math.sqrt(Math.max(0,(jointReach(chain,Infinity)-.00015)**2-d.y*d.y));
      d.y=0;
      if(d.length()>radius){d.setLength(radius);goal.x=hip.x+d.x;goal.z=hip.z+d.z;}
    }
    solve(chain,goal,pole,orientation,{tip:goal.y,bend:.065});
  }
  if(step?.swivel){
    const axis=pos(tip).sub(pos(upper)).normalize();
    orient(upper,new Quaternion().setFromAxisAngle(axis,step.swivel));
    worldRotation(tip,orientation);
    edits.push({joint:lower.name,basis:'turn-knee-continuity',swivel:step.swivel});
  }
  const offset=pos(tip).sub(start);
  if(offset.lengthSq()>1e-12||step?.basis==='assumed-waist-support')edits.push({joint:tip.name,basis:step?.basis??(step?.stance?'gait-lock':
    step?'swing-bridge':support?'assumed-support':clearance?'lift-clearance':'skin-clearance'),offset:offset.toArray(),correction});
}

// A clear sole does not imply a clear calf. Linearize the fitted lowest
// point between knee and ankle, lift the knee and project the ankle onto
// the horizontal circle preserving both limb lengths and boot height.
// Re-evaluate the skinned geometry after each bounded iteration.
function calfClearance(probe,chain,k,edits){
  const {upper,lower,tip,second}=chain;
  const hip=pos(upper),knee=pos(lower),foot=pos(tip),q=rot(tip);
  if(knee.y>.26)return;
  probe.update();
  let sample=probe.shin(k);
  const before=sample.y;
  if(before>.015)return;
  for(let j=0;j<3;j++){
    const mid=pos(lower),leg=pos(tip).sub(mid);
    const weight=1-vec(sample.lowest).sub(mid).dot(leg)/leg.lengthSq();
    const margin=j===0?.5*(Math.hypot(before,.003)-before)+.0001:.0002-sample.y;
    if(margin<.00005||weight<.25)break;
    const thigh=mid.sub(hip),lift=Math.min(.065,margin/weight);
    const horizontal=thigh.clone().setY(0).normalize();
    const y=Math.min(thigh.length()-.001,thigh.y+lift);
    const goal=horizontal.multiplyScalar(Math.sqrt(thigh.lengthSq()-y*y)).setY(y).add(hip);
    const radius=Math.sqrt(Math.max(0,second*second-(foot.y-goal.y)**2));
    const target=foot.clone().sub(goal).setY(0).setLength(radius).add(goal).setY(foot.y);
    solve(chain,target,goal.sub(hip),q,{bend:y+hip.y,tip:foot.y});
    probe.update();
    sample=probe.shin(k);
  }
  edits.push({joint:lower.name,basis:'calf-skin-clearance',before,after:sample.y,
    offset:pos(lower).sub(knee).toArray(),ankleOffset:pos(tip).sub(foot).toArray()});
}

// Hair is attached to the head on these rigs. Fit a small, continuous chin
// adjustment about the fitted neck axis, never raising the whole receiver
// to compensate for long hair. The separate all-vertex audit checks misses.
function headClearance(actor,probe,start,edits){
  if(start===null||start>.022)return;
  const {head,chest}=actor.bones;
  const axis=pos(chest).sub(pos(head)).cross(new Vector3(0,1,0)).normalize();
  const original=rot(head);
  let gap=start,angle=0;
  for(let j=0;j<4;j++){
    const correction=j===0?.5*(Math.hypot(gap,.005)-gap):.00035-gap;
    if(correction<.00005||angle>=.25)break;
    angle=Math.min(.25,angle+correction/.61);
    worldRotation(head,new Quaternion().setFromAxisAngle(axis,angle).multiply(original));
    probe.update();gap=probe.hairFloor();
  }
  if(gap<start){
    worldRotation(head,original);
    return;
  }
  edits.push({joint:'head',basis:'head-attached-hair-clearance',before:start,after:gap,angle});
}

// During the fall and get-up, fit the lowest skinned finger to the
// unilateral mat plane. Rotate the whole arm about its shoulder. This keeps
// elbow flexion, twist and wrist pitch instead of stretching a finger.
function handClearance(probe,chain,k,edits,planted){
  const {upper,tip}=chain;
  const origin=pos(upper),end=pos(tip),orientation=rot(tip);
  if(end.y>.25)return;
  probe.update();
  const closest=()=>Math.min(probe.handFloor(k),probe.wristFloor(k)??Infinity);
  const before=closest();
  // The post already has a validated target. A second angular bias here
  // would slide it laterally as the shoulder passes over a vertical arm.
  if(before>.025 || (planted&&before>=.0003))return;
  const arm=end.clone().sub(origin);
  const xz=Math.hypot(arm.x,arm.z);
  if(xz<.05)return;
  // Smooth onset up to the plane. Keep a submillimetre contact band.
  // Tape lies proximal to the wrist, so a tip correction alone would
  // undershoot. Refine against the limiting surface after each rotation.
  let angle=0;
  const prior=rot(upper);
  let slope=xz;
  for(let j=0;j<5;j++){
    const y=closest();
    const dy=j===0?.5*(Math.hypot(before,.004)-before):.0003-y;
    if(dy<=.00002||angle>=.17)break;
    const axis=arm.clone().cross(new Vector3(0,1,0)).normalize();
    const prev=angle;
    angle=Math.min(.17,angle+dy/Math.max(.1,slope));
    worldRotation(upper,new Quaternion().setFromAxisAngle(axis,angle).multiply(prior));
    worldRotation(tip,orientation);
    probe.update();
    slope=(closest()-y)/(angle-prev);
  }
  edits.push({joint:tip.name,basis:'hand-and-tape-clearance',before,after:closest(),angle});
}

export function solvePair(row,actors,probes,steps,guide,release,edits,grip,entry,correct=true){
  const t=row.match.tick;
  for(const [i,actor] of actors.entries()){
    const f=row.match.players[i],p=row.players[i],bones=actor.bones;
    actor.qualification=p.fit;
    const stage=['throw','thrown'].includes(f.mode)?throwStage(f):0;
    const tie=['held','grip'].includes(f.mode),standing=['ready','grip','held','throw'].includes(f.mode);
    const free=f.mode==='ready'?smooth(f.age/6)*(t<entry?smooth((entry-t)/5):1):
      f.mode==='thrown'||f.mode==='throw'?smooth((stage-.56)/.1)*(1-smooth((stage-.76)/.1)):0;
    const recovering=f.mode==='down'?smooth((f.age/f.duration-.54)/.2)*(1-smooth((f.age/f.duration-.92)/.08)):0;
    if(guide&&free){
      torso(guide,t,i,bones,edits[i],free);
      for(const c of actor.contacts)limb(guide,t,i,c.arm,edits[i],free);
    }
    const landing=correct&&(f.mode==='down'||f.mode==='thrown'&&stage>.84);
    if(landing)headClearance(actor,probes[i],row.geometry[i].hairFloor,edits[i]);
    if(correct&&f.mode==='grip'&&f.rear)applyWaist(actor,grip,edits[i]);
    // Prepare the rear release after the loaded waist window ends. The
    // world trajectory and the gameplay-facing change are audited separately.
    if(correct && release && t>release.tick-8 && t<release.tick){
      const blend=smooth((t-release.tick+8)/8);
      for(const side of sides)for(const name of ['UpperArm','Forearm','Hand']){
        const b=bones[side+name];
        b.quaternion.slerp(release.q[i][b.name],blend);
      }
      actor.root.updateMatrixWorld(true);
      edits[i].push({joint:'arms',basis:'rear-release-handoff',blend});
    }
    if(correct&&f.mode==='throw')applyGrip(actor,grip,edits[i]);
    for(const [k,c] of actor.contacts.entries()){
      const step=steps[i][k];
      const support=step?step.stance:standing&&(p.support===k||Math.abs(p.soleGapM[k])<.0005);
      // Do not change the thighs supplying a carry target. Only the airborne
      // release and freely swinging limbs use authored proxy directions.
      if(guide && !support && !tie && !step && free)
        limb(guide,t,i,c.leg,edits[i],free);
      if(correct)bootFit(actor,probes[i],k,p,step,support,edits[i],steps[i].lift?.[k]??0);
      const brace=landing&&steps[i].brace?.k===k?steps[i].brace:null;
      if(brace)fitBrace(actor,c.arm,brace,edits[i]);
      if(landing){
        calfClearance(probes[i],c.leg,k,edits[i]);
        handClearance(probes[i],c.arm,k,edits[i],brace?.planted);
      }
      if(guide && (standing||recovering)){
        swivel(guide,t,i,c.leg,edits[i],recovering?.34*recovering:.30);
        if(recovering&&!brace)swivel(guide,t,i,c.arm,edits[i],.45*recovering);
      }
    }
  }
}

// Descriptive kinematics at the native 60 Hz clock. No force plates,
// motion capture, hit tests, player preferences or approvals are implied.
import {Quaternion,Vector3} from 'three';
import {joints} from './fit.js';
import {soleSeparation} from './geometry.js';

const sq=v=>v*v;
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const planar=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const floor=.006;
const upright=p=>['ready','held','grip','throw'].includes(p.mode);
const regions={body:joints,hands:['leftHand','rightHand'],knees:['leftShin','rightShin'],
  feet:['leftFoot','rightFoot'],head:['head']};

function range(samples){
  return samples.length?{samples:samples.length,min:Math.min(...samples),max:Math.max(...samples),
    mean:samples.reduce((a,b)=>a+b,0)/samples.length}:null;
}

function derivatives(frames,names){
  let jerk=0,samples=0,peak=0,at=null;
  for(let t=1;t<frames.length;t++)for(let i=0;i<2;i++)for(const joint of names){
    const point=j=>frames[t-j].players[i].bones[joint];
    const a=point(0),b=point(1),speed=60*distance(a,b);
    if(speed>peak){peak=speed;at={tick:t,slot:i,joint};}
    if(t<3)continue;
    const c=point(2),d=point(3);
    for(let k=0;k<3;k++)jerk+=sq(a[k]-3*b[k]+3*c[k]-d[k]);
    samples++;
  }
  return {samples,rmsJerkMps3:Math.sqrt(jerk/samples)*60**3,peakMps:peak,at};
}

// Inspect each ownership change in the actual rig's coordinates as well as
// the gameplay-facing audit. The facing flag can jump by pi in one tick
// while the visible wrestler continues turning for several frames.
function handoffs(frames){
  const result=[];
  for(let t=1;t<frames.length;t++)for(const slot of [0,1]){
    const a=frames[t-1].players[slot],b=frames[t].players[slot];
    if(a.instance===b.instance&&a.mode===b.mode&&a.move===b.move)continue;
    const root=f=>new Quaternion(...f.local[slot].root.q);
    const from=root(frames[t-1]),to=root(frames[t]);
    const relative=(p,name,q)=>new Vector3(...p.bones[name]).sub(new Vector3(...p.bones.pelvis))
      .applyQuaternion(q.clone().invert());
    const speeds=joints.map(name=>({name,worldMps:distance(a.bones[name],b.bones[name])*60,
      rigMps:relative(a,name,from).distanceTo(relative(b,name,to))*60}));
    const peak=key=>speeds.reduce((x,y)=>y[key]>x[key]?y:x);
    result.push({tick:t,slot,from:a.mode,to:b.mode,gameFacingRad:Math.acos(Math.cos(b.angle-a.angle)),
      fittedTurnRad:from.angleTo(to),peakWorld:peak('worldMps'),peakRig:peak('rigMps')});
  }
  return result;
}

// Use the post-IK mesh, not planned locks. An absent opposing outline is
// unknown. In a carry, both opposing feet may be intentionally airborne.
function bearingSupport(frames,loaded,holder){
  const separation=[],drift=[],partial=[],overlap=[],unobserved=[];
  let fixed=null;
  for(const t of loaded){
    const [mine,other]=[holder,1-holder].map(i=>frames[t].geometry[i].boots);
    const live=b=>Math.abs(b.y)<=floor&&b.outline.length>=3;
    const points=mine.flatMap(b=>[b.heel,b.toe]);
    if(!mine.every(live))partial.push(t);
    else{
      fixed??=points;
      drift.push(Math.max(...points.map((v,k)=>planar(fixed[k],v))));
    }
    const measured=mine.filter(live).flatMap(a=>other.filter(live).map(b=>soleSeparation(a.outline,b.outline)))
      .filter(Number.isFinite);
    if(measured.length){
      const gap=Math.min(...measured);
      separation.push(gap);
      if(gap<0)overlap.push(t);
    }else unobserved.push(t);
  }
  return {basis:'Near-plane convex sole footprints. Opposed minimum separating-axis gap per tick. Heel and toe drift from first double support.',
    partialTicks:partial,driftM:range(drift),opposedSeparationM:range(separation),
    opposedOverlapTicks:overlap,noOpposedSampleTicks:unobserved};
}

// Detect actual nearness first. A moving sole is counted even if the step
// planner has labelled it as swing. A lift is not a missed standing plant.
export function summarize(ep,frames,audit){
  const contacts={},phases={},alerts=[...audit.alerts],slips=[],uprightMin=[],bearings=[];
  let deepest=0,firstBelow=null,travel=0,guided=0,holdMissing=0;
  const clearance=[],surfaceHand=[],shin=[],tape=[],hair=[];
  for(const [t,r] of frames.entries()){
    const phase=ep.frames[t].phase;
    const summary=phases[phase]??={ticks:0,start:t,guideTicks:[0,0],end:t};
    summary.ticks++;summary.end=t;
    for(const [i,g] of r.geometry.entries()){
      const p=r.players[i],prev=frames[t-1]?.geometry[i];
      if(p.edits.some(e=>Array.isArray(e.basis))){guided++;summary.guideTicks[i]++;}
      if(distance(p.root,ep.frames[t].players[i].root)>1e-8)throw Error('Root drift');
      const min=Math.min(...g.boots.map(b=>b.y));
      if(upright(p)){
        uprightMin.push(min);
        if(min>floor)alerts.push({code:'standing-boots-clear',slot:i,tick:t,gap:min});
      }
      if(min<deepest){deepest=min;firstBelow={slot:i,tick:t};}
      if(min<-.001)alerts.push({code:'boot-below-plane',slot:i,tick:t,gap:min});
      if(p.mode==='thrown')clearance.push(min);
      surfaceHand.push(...g.handFloor);
      if(g.shinFloor)shin.push(...g.shinFloor);
      if(g.tapeFloor)tape.push(...g.tapeFloor.filter(Number.isFinite));
      if(g.hairFloor!=null)hair.push(g.hairFloor);
      const soft=Math.min(...(g.shinFloor??[]),...(g.tapeFloor??[]).filter(Number.isFinite),g.hairFloor??Infinity);
      if(soft<-.001)alerts.push({code:'landing-skin-below-plane',tick:t,slot:i,gap:soft});
      if(g.leadProjection!==null && i===(ep.reversal?1-ep.seat:ep.seat))
        bearings.push({tick:t,value:g.leadProjection,basis:g.basis});
      for(const [k,b] of g.boots.entries()){
        const old=prev?.boots[k];
        if(!old||!upright(p)||!upright(frames[t-1].players[i])||
           Math.max(Math.abs(old.y),Math.abs(b.y))>floor)continue;
        const slip=Math.max(planar(b.heel,old.heel),planar(b.toe,old.toe));
        travel+=slip;slips.push(slip);
        if(slip>.04)alerts.push({code:'near-plane-travel',slot:i,side:2*k-1,tick:t,gap:slip});
      }
      for(const h of g.hands){
        (contacts[h.name]??=[]).push(h.gap);
        if(h.gap>.015)alerts.push({code:'sampled-grip-gap',slot:i,tick:t,side:h.side,gap:h.gap});
      }
      if(p.grip.some(h=>h.name==='carry') && g.hands.length!==2)holdMissing++;
    }
  }
  const holder=ep.reversal?1-ep.seat:ep.seat;
  const bearing=ep.reversal?'waist':'carry';
  const loaded=frames.flatMap((r,t)=>r.geometry[holder].hands.some(h=>h.name===bearing)?[t]:[]);
  const start=ep.marks.find(m=>m.label==='Tie-up').tick;
  const support=loaded.map(t=>frames[t].geometry[holder].supportArea);
  const supportMargins=support.map(s=>s.marginM).filter(Number.isFinite);
  const heights=frames.slice(start,Math.max(ep.beat,loaded.at(-1)??0)+1).map(r=>r.players[holder].bones.pelvis[1]);
  const low=heights.indexOf(Math.min(...heights));
  const rise=Math.max(...heights.slice(low))-heights[low];
  const recovery=ep.ready.map((t,i)=>{
    const rows=frames.slice(ep.beat,t+1);
    const point=rows.findIndex(r=>r.geometry[i].handFloor.some(y=>Math.abs(y)<=.02));
    const height=r=>r.players[i].bones.pelvis[1];
    const boot=r=>Math.min(...r.geometry[i].boots.map(b=>Math.abs(b.y)));
    const hand=r=>Math.min(...r.geometry[i].handFloor.map(Math.abs));
    const low=Math.min(...rows.map(height));
    const rising=rows.findIndex(r=>r.players[i].mode==='down' && height(r)>=low+.14 &&
      height(r)>=.30 && height(r)<.70);
    // A sole touching the plane while prone does not establish support.
    // Count four complete consecutive samples, with the hip actually rising.
    const regain=rising<0?-1:rows.findIndex((r,k)=>k>=rising && k+4<=rows.length &&
      rows.slice(k,k+4).every(v=>boot(v)<=floor));
    const rise=rising<0?[]:rows.slice(rising);
    const clear=rise.flatMap((r,k)=>boot(r)>floor&&hand(r)>.02?[ep.beat+rising+k]:[]);
    const posted=rows.flatMap((row,j)=>{
      const post=row.geometry[i].post;
      return post?[{...post,tick:ep.beat+j}]:[];
    });
    const brace=posted.length?{basis:'Assumed open-palm post on Y=0. No force or load measurement.',
      ticks:posted.map(p=>p.tick),side:posted[0].side,
      palmFloorM:range(posted.map(p=>p.floorM)),bendRad:range(posted.map(p=>p.bendRad)),
      enginePalmFloorM:range(posted.map(p=>ep.frames[p.tick].geometry[i].palmFloor[Number(p.side==='right')])),
      peakDriftM:Math.max(...posted.map(p=>planar(posted[0].center,p.center))),
      maxResidualM:Math.max(...posted.map(p=>p.residualM)),forceN:null}:null;
    return {ready:t,brace,handNearPlane:point<0?null:point+ep.beat,
      minHipM:low,riseStart:rising<0?null:rising+ep.beat,
      lateBootSupport:regain<0?null:regain+ep.beat,unbracedRiseTicks:clear,
      riseNearestSoleM:range(rise.map(boot)),
      readyHipM:frames[t].players[i].bones.pelvis[1],
      readyBootGapM:Math.min(...frames[t].geometry[i].boots.map(b=>b.y)),
      readyMode:frames[t].players[i].mode,
      readyHandStepM:Math.max(...regions.hands.map(j=>distance(frames[t].players[i].bones[j],frames[t-1].players[i].bones[j])))};
  });
  return {ticks:frames.length,phases,handoffs:handoffs(frames),guideActorTicks:guided,alerts:alerts.sort((a,b)=>a.tick-b.tick),
    derivatives:Object.fromEntries(Object.entries(regions).map(([k,n])=>[k,derivatives(frames,n)])),
    support:{basis:'Fitted skin vertices vs assumed flat Y=0. Near-plane threshold 6 mm.',
      penetrationM:-deepest,worst:firstBelow,standingM:range(uprightMin),flightM:range(clearance),
      landingShinM:range(shin),landingTapeM:range(tape),lowHeadHairM:range(hair),
      handHeightsM:range(surfaceHand),nearPlaneStepM:range(slips),nearPlaneTotalM:travel,
      gait:audit.gait},
    grip:{basis:'Unsigned sampled skin to fitted region triangles. No stamped hit or load inferred.',
      samplesM:Object.fromEntries(Object.entries(contacts).map(([k,v])=>[k,range(v)])),
      peakGoalM:audit.peakGripM,missingPairs:holdMissing},
    transfer:{basis:'Projection of torso midpoint along the feet. Mass-weighted pair only during carry.',
      holder,bearing,loadedTicks:loaded,relativeLead:range(bearings.map(b=>b.value)),
      bearingLead:range(bearings.filter(b=>loaded.includes(b.tick)).map(b=>b.value)),
      polygonBasis:'Convex hull of fitted boot vertices within 6 mm of mat. Signed distance inside positive. No inertial model.',
      stance:bearingSupport(frames,loaded,holder),
      marginM:range(supportMargins),unknownSupportTicks:loaded.filter((_,j)=>support[j].marginM==null),
      outsideSupportTicks:loaded.filter((_,j)=>support[j].marginM<0),
      ownMarginM:range(support.map(s=>s.ownMarginM).filter(Number.isFinite)),
      dipTick:start+low,riseM:rise,hipHeightM:range(heights),forceN:null},
    recovery,authorityContact:ep.frames[ep.beat].events.find(e=>['throw','reversal'].includes(e.type))?.contact??null};
}

// The same displacement allowance is used when inspecting a recorded
// wrist target on the receiving skin. No additional error is allowed.
export const wristAllowance=grip=>grip.peakGoalM+.001;

// A structural failure is fatal. Fitted motion comparisons are review holds,
// never training, playability, source-equivalence or release qualifications.
export function compareMotion(engine,candidate){
  const holds=[],jerkChangePct={};
  for(const [k,v] of Object.entries(engine.derivatives)){
    const next=candidate.derivatives[k];
    jerkChangePct[k]=v.rmsJerkMps3?100*(next.rmsJerkMps3/v.rmsJerkMps3-1):null;
    if(next.rmsJerkMps3>1.05*v.rmsJerkMps3+.001)holds.push(k+' jerk');
    if(next.peakMps>1.05*v.peakMps+.01)holds.push(k+' peak speed');
  }
  const {support:s,grip:g,transfer:t,recovery:r}=candidate;
  if(s.penetrationM>.001||s.standingM.max>.006||s.handHeightsM.min<-.001)holds.push('floor');
  if(s.gait.peakSlide>engine.support.gait.peakSlide+.001||
     s.nearPlaneTotalM>engine.support.nearPlaneTotalM+.005)holds.push('slide');
  if(s.flightM&&s.flightM.max<engine.support.flightM.max-.015)holds.push('airborne clearance');
  if(g.peakGoalM>wristAllowance(engine.grip)||g.missingPairs)holds.push('wrist fit');
  for(const [key,prior] of Object.entries(engine.grip.samplesM)){
    const next=g.samplesM[key];
    if(!next||next.samples!==prior.samples||next.max>prior.max+.002)holds.push(key+' contact');
  }
  if(!t.bearingLead||!t.loadedTicks.length||!g.samplesM[t.bearing])holds.push('load proxy');
  const expected=engine.transfer.loadedTicks;
  if(t.loadedTicks.length!==expected.length||t.loadedTicks.some((v,i)=>v!==expected[i])||
     !t.marginM||t.marginM.samples!==expected.length||t.marginM.min<.005||
     t.unknownSupportTicks.length||t.outsideSupportTicks.length)
    holds.push('bearing support');
  if(t.bearing==='waist'&&(t.stance.partialTicks.length||!t.stance.driftM||
     t.stance.driftM.samples!==expected.length||t.stance.driftM.max>.003||
     t.stance.opposedOverlapTicks.length||t.stance.noOpposedSampleTicks.length))
    holds.push('waist stance');
  if(r.some((p,i)=>p.ready!==engine.recovery[i].ready||p.readyMode!=='ready'||
      Math.abs(p.readyBootGapM)>.006||p.unbracedRiseTicks.length||
      (p.riseStart!==null&&p.lateBootSupport===null)))holds.push('recovery');
  if(r.some(({brace:b})=>b&&(b.bendRad.max>1.6501 || b.peakDriftM>.003 || b.maxResidualM>.003 ||
      b.palmFloorM.max>.006 || b.palmFloorM.min<-.00001)))holds.push('brace');
  return {jerkChangePct,holds,training_eligible:false,replacement_eligible:false};
}

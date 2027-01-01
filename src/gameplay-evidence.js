import {createImpactEvidence} from "./impact-evidence.js";
import {createFootSlideAudit} from "./foot-slide-audit.js";
import {createPoseMotionAudit} from "./pose-motion-audit.js";
import {createPoseHandoffAudit} from "./pose-handoff-audit.js";
import {createPairMotionAudit} from "./pair-motion-audit.js";
// src/gameplay-evidence.js
// Bounded, read-only diagnostics for opt-in local browser qualification.
const names=['pelvis','abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const finite=Number.isFinite;
const tail=(a,x,n)=>{a.push(x);if(a.length>n)a.shift();};
const p95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:null;
const point=bone=>{
 const m=bone?.matrixWorld?.elements;
 return m?.length===16&&Array.from(m).every(finite)?[m[12],m[13],m[14]]:null;
};
const state=f=>({slot:f.slot,id:f.id,mode:f.mode,guard:!!f.guard,move:f.action??null,instance:f.actionInstance??null,
 ...(f.climb?.progress!=null?{climb:{kind:f.climb.kind,progress:f.climb.progress,top:f.climb.top,
   airborne:!!f.climb.flight,braced:f.climb.brace!=null,chain:f.climb.chain}}:{}),
 age:f.age,x:f.x,z:f.z,angle:f.angle,speed:f.speed,vx:f.vx,vz:f.vz,hp:f.hp,stamina:f.stamina,outside:!!f.outside,eliminated:!!f.eliminated,
 jumpMotion:f.jumpMotion?{...f.jumpMotion}:null,kineticBrake:f.kineticBrake?{...f.kineticBrake}:null,
 landingMotion:f.landingMotion?{...f.landingMotion}:null,target:f.target,turnSpent:f.tieTurnSpent??null});
export function createGameplayEvidence(limit=600){
 if(!Number.isSafeInteger(limit)||limit<1||limit>6000)throw new RangeError('invalid evidence limit');
 const pairMotion=createPairMotionAudit(),poseMotion=createPoseMotionAudit(),poseHandoff=createPoseHandoffAudit(),footSlide=createFootSlideAudit();
 const impacts=createImpactEvidence();
 let motionWarnings,receiptTotals;
 let frameP95Ms,drawP95Ms,frameStatsDirty;
 let frames,events,receipts,faults,issues,counts,seq,lastEvent,lastAt,lastTick,progressTick,progressAt,maxClockStallMs,maxFrameGapMs,total,invalid,latest,metadata,seenModes,seenMoves,fitCounts;
 function reset(){
  impacts.reset();pairMotion.reset();poseMotion.reset();poseHandoff.reset();footSlide.reset();motionWarnings=[];receiptTotals={};
  frames=[];events=[];receipts=[];faults=[];issues=[];counts={};seq=new Map();lastEvent=0;
  lastAt=lastTick=progressTick=progressAt=null;maxClockStallMs=maxFrameGapMs=total=invalid=0;latest=metadata=null;
  seenModes=new Set();seenMoves=new Set();fitCounts={};
  frameP95Ms=drawP95Ms=null;frameStatsDirty=true;
 }
 reset();
 function issue(code,detail){invalid++;tail(issues,{code,...detail},limit);}
 function authority(m){
  if(!m||!Array.isArray(m.players))return;
  for(const alert of pairMotion.sample(m))issue(alert.code,alert);
  metadata={rules:m.version,venue:m.options?.venue,seed:m.options?.seed,mode:m.options?.mode,drill:m.options?.drill,kineticPolicy:m.options?.kineticPolicy??null,movementTuning:m.options?.movementTuning?{...m.options.movementTuning}:null};
  latest={tick:m.tick,phase:m.phase,players:m.players.map(state),lock:m.lock?{...m.lock}:null,
    table:m.table?{x:m.table.x,z:m.table.z,broken:!!m.table.broken}:null,
    objects:(m.objects??[]).map(o=>({kind:o.kind,x:o.x,z:o.z,outside:!!o.outside,
      owner:o.owner??null,uses:o.uses,brokenAt:o.brokenAt??null,braced:!!o.braced,
      pickupSlot:o.pickup?.slot??null,windupAt:o.windup?.at??null,
      airborne:!!o.flight,releasedAt:o.releasedAt??null}))};
  const page=m.events??[];
  // Timed contacts must belong to the sampled frame, without consuming a
  // future serial in either collector. Untimed legacy records remain valid.
  const admit=e=>e.t===undefined||(Number.isSafeInteger(e.t)&&e.t>=0&&Number.isSafeInteger(m.tick)&&m.tick>=0&&e.t<=m.tick);
  impacts.observe(page,admit);
  for(const e of page){
   if(!Number.isSafeInteger(e?.n)||e.n<1)continue;
   if(!admit(e)){issue('invalid-event-tick',{n:e.n,tick:e.t,authorityTick:m.tick});continue;}
   if(e.n<=lastEvent)continue;
   lastEvent=e.n;
   // Detach the bounded event once, at admission. Nested contact geometry
   // and transfer/support records must not be rewritten by later authority.
   tail(events,structuredClone({n:e.n,t:e.t,type:e.type,slot:e.slot,target:e.target,move:e.move,moveId:e.moveId,prop:e.prop,
    ...(e.chain?{chain:e.chain,from:e.from}:{}),...(e.transfers?{transfers:e.transfers,support:e.support}:{}),
    outcome:e.outcome,attacker:e.attacker,defender:e.defender,loss:e.loss,label:e.label,pairRecovery:!!e.pairRecovery,contact:e.contact?{...e.contact}:null}),limit);
   counts[e.type]=(counts[e.type]??0)+1;
  }
  for(const f of m.players)for(const r of f.inputReceipts??[]){
   if(!Number.isSafeInteger(r.seq)||r.seq<1||r.seq<=(seq.get(f.slot)??0))continue;
   // A timed decision must belong to the sampled authority frame. Do not
   // advance the sequence watermark for a malformed or future decision.
   if(r.tick!==undefined&&(!Number.isSafeInteger(r.tick)||r.tick<0||!Number.isSafeInteger(m.tick)||m.tick<0||r.tick>m.tick)){
    issue('invalid-receipt-tick',{slot:f.slot,seq:r.seq,tick:r.tick,authorityTick:m.tick});continue;
   }
   const previous=seq.get(f.slot)??0;
   seq.set(f.slot,r.seq);
   const totals=receiptTotals[f.slot]??(receiptTotals[f.slot]={observed:0,missing:0,started:0,queued:0,rejected:0,canceled:0,expired:0,latencySamples:0,latencyTotalTicks:0,latencyMaxTicks:0});
   totals.observed++;totals.missing+=Math.max(0,r.seq-previous-1);
   if(['started','queued','rejected','canceled','expired'].includes(r.status))totals[r.status]++;
   if(r.status==='started'&&Number.isSafeInteger(r.pressedAt)&&r.pressedAt>=0&&Number.isSafeInteger(r.tick)&&r.tick>=r.pressedAt){
    const latency=r.tick-r.pressedAt;totals.latencySamples++;totals.latencyTotalTicks+=latency;totals.latencyMaxTicks=Math.max(totals.latencyMaxTicks,latency);
   }
   tail(receipts,{slot:f.slot,seq:r.seq,pressId:r.pressId,pressedAt:r.pressedAt,tick:r.tick,act:r.act,status:r.status,reason:r.reason,move:r.move,actionInstance:r.actionInstance},limit);
  }
 }
 function frame(m,visual,actors,at,drawMs){
  authority(m);
  if(!visual||!Array.isArray(visual.players)||!finite(at)||!finite(drawMs)||drawMs<0||!Number.isSafeInteger(m?.tick)||m.tick<0||!finite(visual.tick)||visual.tick>m.tick+1e-6){issue('invalid-frame',{tick:m?.tick});return;}
  if(lastAt!==null&&at<lastAt){issue('clock-reversed',{tick:m.tick});return;}
  const gap=lastAt===null?null:at-lastAt;
  if(gap!==null)maxFrameGapMs=Math.max(maxFrameGapMs,gap);
  if(lastTick!==null&&m.tick<lastTick)issue('authority-reversed',{tick:m.tick,previous:lastTick});
  // Only a new authority high-water tick is progress within this card.
  // A regression to zero cannot masquerade as an intentional opening.
  if(progressTick===null||m.tick>progressTick){progressTick=m.tick;progressAt=at;}
  if(m.phase==='live'&&progressTick>0)maxClockStallMs=Math.max(maxClockStallMs,at-progressAt);
  lastTick=m.tick;lastAt=at;total++;
  const players=visual.players.map((f,i)=>{
   const actor=actors?.[i],bones=Object.fromEntries(names.map(name=>[name,point(actor?.bones?.[name])]));
   const missing=names.filter(name=>bones[name]===null);
   if(missing.length)issue('invalid-rig',{tick:visual.tick,slot:f.slot,bones:missing});
   if(![f.x,f.z,f.angle,f.age,f.hp,f.stamina].every(finite))issue('invalid-fighter',{tick:visual.tick,slot:f.slot});
   seenModes.add(f.mode);if(f.action)seenMoves.add(f.action);
   const fit=actor?.qualification;
   for(const kind of ['hand','boot'])if(fit?.cornerSupport?.some(c=>c.kind===kind&&c.weight>0))fitCounts['cornerSupport:'+kind]=(fitCounts['cornerSupport:'+kind]??0)+1;
   if(fit?.cornerReach?.hands?.some(c=>c.weight>0)){const key='cornerReach:'+fit.cornerReach.stage;fitCounts[key]=(fitCounts[key]??0)+1;}
   if(fit?.gripPatches?.length)fitCounts['grip:contact']=(fitCounts['grip:contact']??0)+1;
   if(fit?.airHandoff)fitCounts['kinetic:airHandoff']=(fitCounts['kinetic:airHandoff']??0)+1;
   if(fit?.landingSupport?.length===2)fitCounts['kinetic:landingSupport']=(fitCounts['kinetic:landingSupport']??0)+1;
   if(fit?.runningSupport?.length)fitCounts['kinetic:runningSupport']=(fitCounts['kinetic:runningSupport']??0)+1;
   if(fit?.skidSupport?.length)fitCounts['kinetic:skidSupport']=(fitCounts['kinetic:skidSupport']??0)+1;
   if(fit?.gaitSupport?.length)fitCounts['gait:support']=(fitCounts['gait:support']??0)+1;
   if(fit?.pivotMotion)fitCounts['kinetic:pivot']=(fitCounts['kinetic:pivot']??0)+1;
   if(fit?.pivotSupport?.length)fitCounts['kinetic:pivotSupport']=(fitCounts['kinetic:pivotSupport']??0)+1;
   if(fit?.defensiveSupport?.length===2){const kind=fit.defensiveSupport[0].kind??'backstep';if(fit.defensiveSupport.every(c=>(c.kind??'backstep')===kind)){const key='defense:'+kind;fitCounts[key]=(fitCounts[key]??0)+1;}}
   if(fit?.attackEntry?.weight>0){const key='entry:'+fit.attackEntry.kind;fitCounts[key]=(fitCounts[key]??0)+1;}
   if(fit?.guardBreak?.weight>0)fitCounts['defense:guardBreak']=(fitCounts['defense:guardBreak']??0)+1;
   if(fit?.weaveReturn?.length)fitCounts['defense:weaveReturn']=(fitCounts['defense:weaveReturn']??0)+1;
   for(const kind of ['jump','skid','landing'])if(fit?.kinetic?.[kind])fitCounts['kinetic:'+kind]=(fitCounts['kinetic:'+kind]??0)+1;
   if(fit?.cornerDismount){const key='cornerDismount:'+(fit.cornerDismount.kind??'voluntary');fitCounts[key]=(fitCounts[key]??0)+1;}
   return {...state(f),bones,fit:actor?.qualification?structuredClone(actor.qualification):null};
  });
  for(const warning of poseMotion.sample(visual.tick,players))tail(motionWarnings,warning,limit);
  for(const warning of poseHandoff.sample(visual.tick,players))tail(motionWarnings,warning,limit);
  for(const warning of footSlide.sample(visual.tick,players))tail(motionWarnings,warning,limit);
  tail(frames,{index:total,at,tick:m.tick,poseTick:visual.tick,gapMs:gap,drawMs,players},limit);
  frameStatsDirty=true;
 }
 function fault(f){tail(faults,{stage:f.stage,tick:f.tick,message:f.message,stack:f.stack},limit);}
 function report(compact=false){
  // Repeated reads cannot change these scalars; authority and faults stay live.
  if(frameStatsDirty){
   frameP95Ms=p95(frames.map(f=>f.gapMs).filter(finite));
   drawP95Ms=p95(frames.map(f=>f.drawMs));
   frameStatsDirty=false;
  }
  // Polling keeps every bounded event and receipt without recopying old poses.
  return structuredClone({schema:1,metadata,latest,totalFrames:total,invalid,maxFrameGapMs,maxClockStallMs,
  frameP95Ms,drawP95Ms,
  modes:[...seenModes].sort(),moves:[...seenMoves].sort(),eventCounts:counts,fitCounts,pairMotion:pairMotion.report(),poseMotion:poseMotion.report(),poseHandoff:poseHandoff.report(),footSlide:footSlide.report(),motionWarnings,
  impactIntegrity:impacts.report(),receiptTotals, ...(compact?{lastFrame:frames.at(-1)??null,receiptCount:Object.values(receiptTotals).reduce((n,r)=>n+r.observed,0),startedCount:receiptTotals[0]?.started??0,
   ...(compact==='poll'?{events,receipts}:{})}:{frames,events,receipts}),faults,issues});}
 return {reset,authority,frame,fault,report};
}

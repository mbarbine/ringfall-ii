// tests/gameplay-evidence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayEvidence} from '../src/gameplay-evidence.js';
import {createMatch,step} from '../src/simulation.js';
import {heldPiece,updatePiece} from '../src/environment.js';
const names=['pelvis','abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const matrix=()=>[1,0,0,0,0,1,0,0,0,0,1,0,.2,1,.3,1];
const rig=()=>({bones:Object.fromEntries(names.map(n=>[n,{matrixWorld:{elements:matrix()}}]))});
const player=slot=>({slot,id:'chad',mode:'ready',action:null,age:0,actionInstance:0,x:slot,z:0,angle:0,speed:0,hp:100,stamina:80,inputReceipts:[]});
const match=()=>({version:39,tick:1,phase:'live',options:{venue:'dome',seed:17},players:[player(0),player(1)],events:[]});
test('both seats, actual authority events, receipts and fitted render data are distinct and immutable',()=>{
 const a=createGameplayEvidence(),m=match(),actors=[rig(),rig()];
 m.events=[{n:1,t:1,type:'climb',slot:0,target:1}];
 m.players[0].inputReceipts=[{seq:1,pressId:4,status:'started',actionInstance:3,tick:1,act:'action'}];
 m.players[1].inputReceipts=[{seq:1,pressId:4,status:'rejected',tick:1,act:'kick'}];
 actors[0].qualification={cornerSupport:[{side:1,weight:.8,error:.02}]};
 a.authority(m);a.frame(m,m,actors,100,4);a.frame(m,m,actors,116,5);
 const r=a.report();assert.equal(r.totalFrames,2);assert.equal(r.events.length,1);assert.equal(r.receipts.length,2);assert.equal(r.invalid,0);
 assert.equal(r.frames[0].players[0].fit.cornerSupport[0].weight,.8);assert.equal(r.frames[0].players[1].bones.head[1],1);
 r.frames[0].players[0].fit.cornerSupport[0].weight=9;actors[0].qualification.cornerSupport[0].weight=0;
 assert.equal(a.report().frames[0].players[0].fit.cornerSupport[0].weight,.8);
});
test('policy evidence follows the observed card without mutating or retaining its authority',()=>{
 const evidence=createGameplayEvidence();
 for(const policy of [undefined,'recovery-v1','response-v2','timing-v3',undefined]){
  const options={rules:39,mode:'singles',venue:'dome',ids:['chad','dale'],seed:17};
  if(policy!==undefined)options.kineticPolicy=policy;
  const m=createMatch(options),before=structuredClone(m);
  evidence.authority(m);
  const snapshot=evidence.report();
  assert.equal(snapshot.metadata.kineticPolicy,policy??null);
  assert.equal(evidence.report(true).metadata.kineticPolicy,policy??null);
  snapshot.metadata.kineticPolicy='changed-by-reader';
  assert.equal(evidence.report().metadata.kineticPolicy,policy??null);
  assert.deepEqual(m,before,'Reading or modifying evidence must not change match authority');
 }
 evidence.reset();
 assert.equal(evidence.report().metadata,null);
 const unmarked=createMatch({rules:39,mode:'singles',venue:'dome',ids:['chad','dale'],seed:83});
 evidence.authority(unmarked);
 assert.equal(evidence.report(true).metadata.kineticPolicy,null);
});
test('captures stalled authority, render gaps, missing rigs, invalid samples and runtime faults',()=>{
 const a=createGameplayEvidence(),m=match(),actors=[rig(),rig()];
 a.frame(m,m,actors,10,2);a.frame(m,m,actors,6010,3);
 actors[1].bones.head.matrixWorld.elements[12]=NaN;
 a.frame(m,m,actors,6020,1);a.frame(m,{...m,tick:2},actors,6021,1);
 a.fault({stage:'render',tick:1,message:'broken'});
 const r=a.report();assert.equal(r.maxClockStallMs,6010);assert.equal(r.maxFrameGapMs,6000);assert.equal(r.invalid,2);
 assert.equal(r.issues[0].slot,1);assert.equal(r.issues[1].code,'invalid-frame');assert.equal(r.faults[0].message,'broken');
});
test('bounded histories retain aggregate coverage and reset per card',()=>{
 const a=createGameplayEvidence(3),m=match(),actors=[rig(),rig()];
 for(let i=1;i<=10;i++){m.tick=i;m.events=[{n:i,t:i,type:'punch'}];m.players[0].action='jab';m.players[0].inputReceipts=[{seq:i,status:'started'}];a.frame(m,m,actors,i*10,i);}
 const r=a.report();assert.equal(r.frames.length,3);assert.equal(r.events.length,3);assert.equal(r.receipts.length,3);assert.equal(r.totalFrames,10);assert.equal(r.eventCounts.punch,10);assert.equal(r.drawP95Ms,10);assert.deepEqual(r.moves,['jab']);
 a.reset();assert.equal(a.report().totalFrames,0);assert.deepEqual(a.report().events,[]);assert.throws(()=>createGameplayEvidence(0),RangeError);
});
test('compact polling preserves lifetime fit coverage without copying frame histories',()=>{
 const a=createGameplayEvidence(2),m=match(),actors=[rig(),rig()];
 actors[0].qualification={cornerSupport:[{kind:'hand',weight:.8},{kind:'boot',weight:.5}],cornerReach:{stage:'reach',hands:[{weight:.3}]},cornerDismount:{duration:14}};
 a.frame(m,m,actors,100,4);actors[0].qualification={};
 for(let i=2;i<=5;i++){m.tick=i;a.frame(m,m,actors,100+i*16,4);}
 const r=a.report(true);assert.equal(r.frames,undefined);assert.equal(r.events,undefined);assert.equal(r.lastFrame.tick,5);
 assert.deepEqual(r.fitCounts,{'cornerSupport:hand':1,'cornerSupport:boot':1,'cornerReach:reach':1,'cornerDismount:voluntary':1});
 assert.equal(a.report().frames.length,2);assert.deepEqual(a.report().fitCounts,r.fitCounts);
 a.reset();assert.deepEqual(a.report(true).fitCounts,{});
});

test('poll reports preserve compact summaries and complete bounded event and receipt windows',()=>{
 const a=createGameplayEvidence(3),m=match(),actors=[rig(),rig()];
 const empty=a.report('poll');
 assert.equal(empty.lastFrame,null);assert.equal(empty.frames,undefined);
 assert.deepEqual(empty.events,[]);assert.deepEqual(empty.receipts,[]);
 assert.equal(empty.receiptCount,0);assert.equal(empty.startedCount,0);
 for(let i=1;i<=8;i++){
  m.tick=i;
  m.events=[{n:i,t:i,type:'punch',outcome:'hit',attacker:0,defender:1,loss:.25}];
  m.players[0].inputReceipts=[{seq:i,pressId:i,status:'started',tick:i,pressedAt:i-1}];
  m.players[1].inputReceipts=[{seq:i,pressId:i,status:'rejected',tick:i,pressedAt:i}];
  actors[0].qualification=i===1?{cornerSupport:[{kind:'hand',weight:.8}]}:{};
  a.frame(m,m,actors,i*16,4);
 }
 const full=a.report(),compact=a.report(true),poll=a.report('poll');
 assert.deepEqual(a.report(false),full);assert.deepEqual(a.report(undefined),full);
 assert.deepEqual(poll,{...compact,events:full.events,receipts:full.receipts});
 const {frames,events,receipts,...summary}=full;
 const {lastFrame,receiptCount,startedCount,...compactSummary}=compact;
 assert.deepEqual(compactSummary,summary);assert.deepEqual(lastFrame,frames.at(-1));
 assert.equal(poll.frames,undefined);assert.equal(compact.events,undefined);assert.equal(compact.receipts,undefined);
 assert.equal(frames.length,3);assert.deepEqual(poll.events.map(e=>e.n),[6,7,8]);
 assert.equal(poll.receipts.length,3);assert.equal(receiptCount,16);assert.equal(startedCount,8);
 assert.equal(poll.totalFrames,8);assert.equal(poll.eventCounts.punch,8);assert.equal(poll.impactIntegrity.hitLoss,2);
 assert.equal(poll.fitCounts['cornerSupport:hand'],1);
});

test('frame percentiles refresh on new samples and eviction without changing report modes',()=>{
 const a=createGameplayEvidence(3),m=match(),actors=[rig(),rig()];
 for(const [tick,at,draw,frameP95,drawP95] of [
  [1,10,8,null,8],[2,50,3,40,8],[3,60,6,40,8],[4,80,4,40,6],[5,85,2,20,6],
 ]){
  m.tick=tick;a.frame(m,m,actors,at,draw);
  for(const mode of [false,true,'poll',false]){
   const report=a.report(mode);
   assert.equal(report.frameP95Ms,frameP95);assert.equal(report.drawP95Ms,drawP95);
  }
 }
 assert.equal(a.report('poll').maxFrameGapMs,40,'Lifetime maximum survives window eviction');
 const b=createGameplayEvidence(20),n=match();
 b.frame(n,n,actors,0,0);let at=0;
 for(let i=1;i<=20;i++){
  n.tick++;at+=i===20?1000:i;b.frame(n,n,actors,at,i===20?999:i);
 }
 assert.equal(b.report('poll').frameP95Ms,19,'The 95th percentile is not the largest sample');
 assert.equal(b.report(true).drawP95Ms,19);
});

test('poll summaries remain live after authority-only changes and faults with cached frame statistics',()=>{
 const a=createGameplayEvidence(),m=match(),actors=[rig(),rig()];
 a.frame(m,m,actors,100,7);const previous=a.report('poll');
 m.tick=2;m.players[0].hp=91;m.options.movementTuning={walkSpeed:2};
 m.events=[{n:1,t:2,type:'kick',outcome:'hit',attacker:1,defender:0,loss:9}];
 m.players[0].inputReceipts=[{seq:1,pressId:3,status:'canceled',tick:2,act:'punch',reason:'input-reset'}];
 a.authority(m);a.fault({stage:'render',tick:2,message:'failed final submission'});
 const poll=a.report('poll');
 assert.equal(poll.latest.tick,2);assert.equal(poll.latest.players[0].hp,91);
 assert.deepEqual(poll.metadata.movementTuning,{walkSpeed:2});
 assert.equal(poll.events[0].loss,9);assert.equal(poll.eventCounts.kick,1);
 assert.equal(poll.impactIntegrity.hitLoss,9);assert.equal(poll.receipts[0].status,'canceled');
 assert.equal(poll.receiptTotals[0].canceled,1);assert.equal(poll.receiptCount,1);
 assert.equal(poll.faults[0].message,'failed final submission');
 assert.equal(poll.lastFrame.tick,1);assert.equal(poll.totalFrames,1);
 assert.equal(poll.frameP95Ms,null);assert.equal(poll.drawP95Ms,7);
 assert.equal(previous.latest.tick,1);assert.deepEqual(previous.events,[]);assert.deepEqual(previous.faults,[]);
 assert.deepEqual(poll,{...a.report(true),events:a.report().events,receipts:a.report().receipts});
});

test('invalid frames and reversed clocks remain visible after percentiles have been read',()=>{
 const a=createGameplayEvidence(),m=match(),actors=[rig(),rig()];
 a.frame(m,m,actors,100,7);a.report('poll');
 m.tick=2;m.players[0].hp=90;
 a.frame(m,{...m,tick:3},actors,200,9);
 let poll=a.report('poll');
 assert.equal(poll.invalid,1);assert.equal(poll.issues.at(-1).code,'invalid-frame');
 assert.equal(poll.latest.tick,2);assert.equal(poll.latest.players[0].hp,90);
 assert.equal(poll.lastFrame.tick,1);assert.equal(poll.totalFrames,1);assert.equal(poll.drawP95Ms,7);
 m.tick=3;a.frame(m,m,actors,90,1);
 poll=a.report('poll');
 assert.equal(poll.invalid,2);assert.equal(poll.issues.at(-1).code,'clock-reversed');
 assert.equal(poll.latest.tick,3);assert.equal(poll.frameP95Ms,null);assert.equal(poll.drawP95Ms,7);
 m.tick=4;a.frame(m,m,actors,130,4);
 poll=a.report('poll');
 assert.equal(poll.totalFrames,2);assert.equal(poll.frameP95Ms,30);assert.equal(poll.drawP95Ms,7);
 assert.equal(poll.invalid,2);assert.equal(poll.issues.length,2);
});

test('poll snapshots detach nested summaries, poses, contacts, receipts and faults',()=>{
 const a=createGameplayEvidence(),m=match(),actors=[rig(),rig()];
 m.options.movementTuning={walkSpeed:2};m.lock={slot:0,target:1};
 m.events=[{n:1,t:1,type:'punch',outcome:'hit',loss:2,contact:{point:[.1,.2,.3]}}];
 m.players[0].inputReceipts=[{seq:1,pressId:1,status:'started',tick:1,pressedAt:1}];
 actors[0].qualification={cornerSupport:[{kind:'hand',weight:.8}]};
 a.frame(m,m,actors,100,4);a.fault({stage:'render',tick:1,message:'diagnostic'});
 const before=structuredClone(m),original=a.report('poll'),poll=a.report('poll');
 poll.metadata.movementTuning.walkSpeed=99;poll.latest.players[0].hp=0;poll.latest.lock.slot=99;
 poll.lastFrame.players[0].bones.head[0]=99;poll.lastFrame.players[0].fit.cornerSupport[0].weight=0;
 poll.events[0].contact.point[0]=99;poll.events.push({n:999});poll.receipts[0].status='changed';
 poll.receiptTotals[0].started=99;poll.impactIntegrity.hitLoss=99;poll.fitCounts['cornerSupport:hand']=99;
 poll.faults[0].message='changed';poll.issues.push({code:'changed'});poll.drawP95Ms=99;
 assert.deepEqual(a.report('poll'),original);assert.deepEqual(m,before);
 assert.deepEqual(a.report().frames.at(-1),original.lastFrame);
 assert.deepEqual(a.report(true).faults,original.faults);
});

test('reset clears cached percentiles and poll evidence before the next card',()=>{
 const a=createGameplayEvidence(2),m=match(),actors=[rig(),rig()];
 a.frame(m,m,actors,10,8);m.tick=2;a.frame(m,m,actors,50,4);a.report('poll');
 a.fault({stage:'render',tick:2,message:'old card'});a.reset();
 assert.deepEqual(a.report('poll'),createGameplayEvidence(2).report('poll'));
 assert.deepEqual(a.report(),createGameplayEvidence(2).report());
 m.tick=1;m.options.seed=83;a.frame(m,m,actors,5,2);
 const poll=a.report('poll');
 assert.equal(poll.metadata.seed,83);assert.equal(poll.frameP95Ms,null);assert.equal(poll.drawP95Ms,2);
 assert.equal(poll.maxFrameGapMs,0);assert.equal(poll.totalFrames,1);assert.equal(poll.invalid,0);
});

test('final rig handoff warnings survive the rolling frame window and appear in compact reports',()=>{
 const a=createGameplayEvidence(2),m=match(),actors=[rig(),rig()];
 Object.assign(m.players[0],{mode:'jump',actionInstance:1,age:12});
 a.frame(m,m,actors,100,4);
 m.tick++;Object.assign(m.players[0],{mode:'attack',actionInstance:2,action:'meteor_high_punch',age:0});
 actors[0].bones.leftHand.matrixWorld.elements[12]+=.4;
 a.frame(m,m,actors,116,4);
 m.tick++;a.frame(m,m,actors,132,4);
 m.tick++;a.frame(m,m,actors,148,4);
 const r=a.report(true);assert.equal(r.poseHandoff.comparisons,1);assert.equal(r.poseHandoff.warnings,1);
 assert.equal(r.motionWarnings[0].code,'suspected-pose-handoff-snap');assert.equal(r.motionWarnings[0].from.mode,'jump');assert.equal(r.invalid,0);
 a.reset();assert.equal(a.report(true).poseHandoff.comparisons,0);
});

test('lifetime receipt totals and latency survive eviction and duplicate rendering',()=>{
 const a=createGameplayEvidence(2),m=match();
 for(let i=1;i<=10;i++){
  m.tick=i*3;
  m.players[0].inputReceipts=[{seq:i,pressId:i,status:'started',tick:m.tick,pressedAt:m.tick-2}];
  m.players[1].inputReceipts=[{seq:i,pressId:i,status:'rejected',tick:m.tick,pressedAt:m.tick}];
  a.authority(m);a.authority(m);
 }
 const r=a.report(true);
 assert.equal(r.receiptCount,20);assert.equal(r.startedCount,10);
 assert.deepEqual(r.receiptTotals[0],{observed:10,missing:0,started:10,queued:0,rejected:0,canceled:0,expired:0,latencySamples:10,latencyTotalTicks:20,latencyMaxTicks:2});
 assert.equal(r.receiptTotals[1].rejected,10);assert.equal(r.receiptTotals[1].latencySamples,0);
 assert.equal(a.report().receipts.length,2);
 m.players[0].inputReceipts=[{seq:14,status:'started',tick:31,pressedAt:29}];a.authority(m);
 assert.equal(a.report(true).startedCount,10,'A future decision must not advance receipt totals');
 m.tick=31;a.authority(m);
 assert.equal(a.report(true).receiptTotals[0].missing,3);
 assert.equal(a.report(true).startedCount,11);a.reset();assert.deepEqual(a.report(true).receiptTotals,{});
});

test('contact evidence retains loss and participants, and lifetime totals survive eviction',()=>{
 const a=createGameplayEvidence(1),m=match();
 m.events=[{n:1,t:1,type:'kick',outcome:'hit',attacker:0,defender:1,loss:4.25}];
 a.authority(m);a.authority(m);
 assert.equal(a.report().events[0].loss,4.25);
 assert.equal(a.report().events[0].attacker,0);
 assert.equal(a.report().events[0].defender,1);
 m.events=[{n:2,t:2,type:'block',outcome:'block',attacker:1,defender:0,loss:.25}];
 a.authority(m);
 assert.equal(a.report(true).impactIntegrity.observed,1,'A future contact must not advance the event count');
 assert.equal(a.report().events[0].n,1);
 m.tick=2;a.authority(m);
 assert.equal(a.report().events.length,1);
 assert.equal(a.report().events[0].n,2);
 const r=a.report(true).impactIntegrity;
 assert.equal(r.observed,2);assert.equal(r.hitLoss,4.25);assert.equal(r.blockLoss,.25);
 assert.equal(r.missing,0);assert.equal(r.duplicates,0);
 a.reset();assert.equal(a.report(true).impactIntegrity.observed,0);
});

for(const seat of [0,1])for(const kind of ['chair','bin']){
 test('actual '+kind+' pickup, ownership and throw evidence remains immutable and bounded in seat '+seat,()=>{
  const m=createMatch({rules:39,mode:'singles',venue:'yard',ids:['chad','dale'],seed:921,closeStart:true});
  const f=m.players[seat],p=m.players[1-seat],a=createGameplayEvidence(2);
  Object.assign(f,{x:0,z:0,angle:0,stamina:100,outside:false});
  Object.assign(p,{x:0,z:3.2,angle:Math.PI,stamina:100,hp:100,poise:100,outside:false});
  updatePiece(m,kind,{x:.6,z:0,outside:false,owner:null});
  const livePiece=()=>m.objects.find(o=>o.kind===kind);
  const capturedPiece=report=>report.latest.objects.find(o=>o.kind===kind);
  let press=0;
  const play=(command={})=>{
   step(m,{[seat]:command.act?{...command,pressId:++press}:command,[1-seat]:{}});
   a.authority(m);
  };
  const until=predicate=>{
   for(let i=0;i<120&&!predicate();i++)play();
   assert.ok(predicate(),'The native object lifecycle did not reach its expected stage');
  };

  const before=JSON.stringify(m),uses=livePiece().uses;
  a.authority(m);
  assert.equal(JSON.stringify(m),before,'Observation must not change authority');
  assert.equal(a.report().latest.objects.length,m.objects.length);
  assert.deepEqual(a.report().latest.table,{x:m.table.x,z:m.table.z,broken:m.table.broken});
  assert.equal(capturedPiece(a.report()).owner,null);
  assert.equal(capturedPiece(a.report()).uses,uses);

  play({act:'prop'});
  assert.equal(f.mode,'pickup');
  const reaching=a.report();
  assert.equal(capturedPiece(reaching).pickupSlot,seat);
  assert.equal(capturedPiece(reaching).owner,null);
  assert.equal(reaching.eventCounts['gear-reach'],1);

  until(()=>heldPiece(m,seat)?.kind===kind&&f.mode==='ready');
  const owned=a.report();
  assert.equal(capturedPiece(owned).owner,seat);
  assert.equal(capturedPiece(owned).pickupSlot,null);
  assert.equal(owned.eventCounts.pickup,1);
  assert.equal(capturedPiece(reaching).owner,null,'An older pickup snapshot must stay unchanged');

  play({act:'throw'});
  assert.equal(f.action,'prop_throw');
  const gathering=a.report(),releaseAt=livePiece().windup.at;
  assert.ok(releaseAt>m.tick);
  assert.equal(capturedPiece(gathering).windupAt,releaseAt);
  assert.equal(capturedPiece(gathering).owner,seat);
  assert.equal(capturedPiece(gathering).airborne,false);
  assert.equal(capturedPiece(gathering).uses,uses);

  until(()=>!!livePiece().flight);
  const released=a.report();
  assert.equal(m.tick,releaseAt);
  assert.equal(capturedPiece(released).releasedAt,releaseAt);
  assert.equal(capturedPiece(released).owner,null);
  assert.equal(capturedPiece(released).windupAt,null);
  assert.equal(capturedPiece(released).airborne,true);
  assert.equal(capturedPiece(released).uses,uses-1);
  assert.equal(capturedPiece(gathering).owner,seat);
  assert.equal(capturedPiece(gathering).windupAt,releaseAt);
  assert.equal(capturedPiece(owned).uses,uses);

  until(()=>m.events.some(e=>e.type==='gear-hit'&&e.prop===kind));
  const settled=a.report(),contact=settled.events.find(e=>e.type==='gear-hit');
  const nativeContact=m.events.find(e=>e.type==='gear-hit'&&e.prop===kind);
  assert.ok(p.hp<100);
  assert.equal(capturedPiece(settled).airborne,false);
  assert.equal(capturedPiece(settled).owner,null);
  assert.equal(capturedPiece(settled).uses,uses-1);
  assert.equal(capturedPiece(released).airborne,true);
  assert.deepEqual(settled.events.map(e=>e.type),['gear-throw','gear-hit']);
  assert.deepEqual(settled.eventCounts,{'gear-reach':1,pickup:1,'gear-throw':1,'gear-hit':1});
  assert.equal(contact.prop,kind);
  assert.equal(contact.move,'prop_throw');
  assert.equal(contact.moveId,'env_'+kind+'_hurl');
  assert.equal(contact.attacker,seat);
  assert.equal(contact.defender,1-seat);
  assert.equal(contact.loss,nativeContact.loss);
  assert.equal(settled.events[0].prop,kind);
  assert.equal(settled.totalFrames,0,'Authority collection does not need synthetic render rigs');
  assert.equal(settled.invalid,0);

  const authorityBeforeCopy=JSON.stringify(m),retainedContact=structuredClone(contact);
  capturedPiece(settled).owner=99;
  capturedPiece(settled).uses=99;
  settled.latest.table.broken=!settled.latest.table.broken;
  contact.prop='changed';contact.moveId='changed';settled.events.push({type:'changed'});
  assert.equal(JSON.stringify(m),authorityBeforeCopy,'Returned evidence must not mutate the match');
  assert.deepEqual(a.report().events.find(e=>e.type==='gear-hit'),retainedContact);
  assert.equal(capturedPiece(a.report()).uses,uses-1);
  assert.equal(capturedPiece(a.report()).owner,null);
  assert.equal(a.report().latest.table.broken,m.table.broken);
  a.authority(m);a.authority(m);
  assert.deepEqual(a.report().eventCounts,{'gear-reach':1,pickup:1,'gear-throw':1,'gear-hit':1});
  assert.equal(a.report().events.length,2,'Duplicate observations must respect the history bound');
  const compact=a.report(true);
  assert.equal(compact.events,undefined);
  assert.deepEqual(compact.latest.objects,a.report().latest.objects);
  a.reset();
  assert.equal(a.report().latest,null);
  assert.deepEqual(a.report().events,[]);
  assert.deepEqual(a.report().eventCounts,{});
 });
}

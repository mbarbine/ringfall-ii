import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {activateCadenceProbe,cadenceProbe,openTacticalStudy} from '../src/tactical-probe.js';
import {learningArguments} from '../tools/refinement-learning.mjs';
import {syntheticCard,spar,delayedObservations} from '../tools/refinement-sparring.mjs';
import {digest,learningPlan,fitImitation,pairedEstimate,trainCandidate,replayStudy} from '../tools/refinement-training.mjs';
import {admitMotion,checkMotion,rehearseSlam,validateTarget,motionRoster} from '../tools/refinement-motion.mjs';
import {FEATURES,MODEL_SIZE,compilePolicy,validObservation} from '../tools/refinement-policy.js';
import {seedBaseForSlot} from '../tools/refinement-runner.mjs';

const revision='a'.repeat(40),slot=Date.parse('2026-12-30T18:00:00Z');
const card={ids:['chad','dale'],seed:17,venue:'dome',difficulty:'normal'};
const make=(options={})=>createMatch({...syntheticCard(card),...options});
const input=(leg=0,tie=0)=>FEATURES.map((_,i)=>[127,leg,tie][i]??0);

test('learning plans isolate seed blocks and performers across all ages, tiers and venues',()=>{
  for(const profile of ['pilot','study']){
    const p=learningPlan({revision,slot,profile});
    assert.deepEqual(p,learningPlan({revision,slot,profile}));
    assert.ok(motionRoster.every(id=>p.developmentIds.includes(id)));
    assert.equal(new Set([...p.developmentIds,...p.holdoutIds]).size,23);
    assert.equal(p.developmentIds.length+p.holdoutIds.length,23);
    const training=[...p.teachers,...p.league,...p.audit],all=[...training,...p.holdout];
    const seeds=all.map(r=>r.seed),base=seedBaseForSlot(slot);
    assert.equal(new Set(seeds).size,all.length);
    assert.ok(seeds.every(seed=>seed>=base+12000&&seed<base+15000));
    assert.ok(training.every(r=>r.ids.every(id=>p.developmentIds.includes(id))));
    assert.ok(p.holdout.every(r=>r.ids.every(id=>!p.developmentIds.includes(id))));
    assert.ok(all.every(r=>r.ids[0]!==r.ids[1]));
    assert.equal(new Set(p.holdout.map(r=>r.venue+'/'+r.difficulty)).size,15);
    const next=learningPlan({revision,slot:slot+21600000,profile});
    assert.ok(next.teachers.every(r=>!seeds.includes(r.seed)));
  }
  assert.throws(()=>learningPlan({revision,slot:slot+1}));
  assert.throws(()=>learningPlan({revision,slot,profile:'__proto__'}));
});

test('CLI separates fitting from evaluation and refuses lone permits, missing pins and ambiguous slots',()=>{
  const registry=['--registry','/private/ledger'],train=[...registry,'--action','train'];
  const args=[...train,'--slot','2026-12-30T18:00:00Z'];
  assert.equal(learningArguments(args).slot,slot);
  const evaluate=[...registry,'--action','evaluate','--pin','a'.repeat(64)];
  assert.equal(learningArguments(evaluate).action,'evaluate');
  const replay=[...registry,'--action','replay','--pin','a'.repeat(64),'--report','b'.repeat(64)];
  assert.equal(learningArguments(replay).action,'replay');
  for(const bad of [train,[...train,'--slot','2026-12-30T19:00:00Z'],[...args,'--permit','opaque'],
    [...args,'--motion','take.frwm'],[...args,'--pin','b'.repeat(64)],[...evaluate,'--profile','study'],
    [...registry,'--action','evaluate'],[...evaluate,'--promote'],[...evaluate,'--report','b'.repeat(64)],
    [...replay,'--motion','take.frwm','--permit','opaque'],replay.slice(0,-2),[...replay,'--gate']])
    assert.throws(()=>learningArguments(bad));
});

test('one-tick study signals cannot be supplied by match options, a cloned match or a second owner',()=>{
  const m=make({study:{kickBias:1},strategy:'invalid'});
  const saved=structuredClone(m);
  const key=openTacticalStudy(m);
  assert.throws(()=>openTacticalStudy(m));
  assert.throws(()=>activateCadenceProbe(m));
  const left=[32,-24];
  key.prepare(left,null);
  left[0]=-32;
  assert.throws(()=>key.prepare(null,null),/duplicate/);
  assert.deepEqual(m,saved);
  assert.equal(cadenceProbe(m,m.players[0]),null);
  m.tick=1;
  assert.deepEqual(cadenceProbe(m,m.players[0]),{kickBias:.125,grabBias:-.09375});
  assert.equal(key.reads(),1);
  const copy=structuredClone(m);
  assert.equal(cadenceProbe(copy,copy.players[0]),null);
  assert.equal(cadenceProbe(m,copy.players[0]),null);
  m.tick++;
  assert.equal(cadenceProbe(m,m.players[0]),null);
  assert.equal(key.reads(),0);
  key.close();
  assert.throws(()=>key.prepare(null,null));
  for(const options of [{mode:'online'},{mode:'training'},{mode:'tag',ids:['chad','dale','vex','nova']},
    {format:'brawl'},{cpuPolicy:'classic'},{cpuPolicy:'brain-v2-learning'},{strategy:'pressure'}])
    assert.throws(()=>openTacticalStudy(make(options)));
});

test('invalid numbers, active commitments and stale authority cannot receive a tactical tilt',()=>{
  const m=make(),study=openTacticalStudy(m);
  for(const invalid of [[0,25],[-33,0],[Infinity,0],[.1,0],[0],[0,0,0],{kickBias:0},undefined])
    assert.throws(()=>study.prepare(invalid,null));
  study.prepare([5,5],null);
  m.tick=1;
  for(const flags of [{mode:'attack'},{commit:{}},{pendingPresses:[{}]},{runTicks:2},{launch:{}},
    {combo:{code:'P'}},{wire:{}},{buffer:{}}]){
    const saved={...m.players[0]};
    Object.assign(m.players[0],flags);
    assert.equal(cadenceProbe(m,m.players[0]),null);
    m.players[0]=saved;
  }
  assert.equal(study.reads(),0);
  assert.throws(()=>openTacticalStudy(make({mode:'training'})));
  study.close();
});

test('the observation lag excludes fresh evidence and pending opponent inputs',()=>{
  for(const difficulty of ['rookie','normal','hard']){
    const m=make({difficulty}),other=structuredClone(m);
    const a=delayedObservations(m),b=delayedObservations(other);
    assert.equal(a.delay,{rookie:19,normal:15,hard:12}[difficulty]);
    Object.defineProperty(other.players[1],'pendingPresses',{get(){throw Error('private input read');}});
    for(let t=0;t<=a.delay+4;t++){
      m.tick=other.tick=t;
      if(t===4){
        other.players[1].x-=.65;
        other.events.push({t:4,type:'kick',attacker:1,outcome:'hit'});
      }
      const x=a.next(),y=b.next();
      if(t<a.delay)assert.deepEqual(x,[null,null]);
      if(t<a.delay+4)assert.deepEqual(x,y);
      else{assert.notDeepEqual(x[0],y[0]);assert.ok(x.every(validObservation));}
    }
    assert.throws(()=>a.next(),/Noncontiguous/);
  }
});

test('the numerical fit learns separable strike and grip examples, without uncontrolled outputs',()=>{
  const rows=[{x:input(-127),label:0},{x:input(127),label:1},{x:input(0,127),label:2}];
  const fit=fitImitation(rows);
  assert.deepEqual(fit,fitImitation(rows));
  assert.equal(fit.weights.length,MODEL_SIZE);
  const model=compilePolicy(fit.weights);
  assert.ok(model.infer(rows[0].x)[0]<0);
  assert.ok(model.infer(rows[1].x)[0]>0);
  assert.ok(model.infer(rows[2].x)[1]>0);
  assert.notDeepEqual(fit.weights,fitImitation([...rows,{x:input(),label:2,weight:1.5}]).weights);
  for(const row of [{x:[],label:0},{x:input(128),label:2},{x:input(),label:3},
    {x:input(),label:1,weight:Infinity},{x:input(),label:1,weight:0}])
    assert.throws(()=>fitImitation([row]));
  assert.throws(()=>fitImitation([]));
});

test('native study without a policy equals the untouched CPU match and replays a bounded challenger trace',()=>{
  const normal=make();
  while(!normal.result&&normal.tick<normal.limit)step(normal);
  const examples=[],baseline=spar(card,{examples});
  assert.ok(examples.length>0);
  assert.equal(baseline.receipt.stateSha256,digest(JSON.stringify(normal)));
  assert.equal(baseline.receipt.ticks,normal.tick);
  assert.equal(baseline.trace.length,0);
  assert.equal(examples.length,baseline.receipt.started.reduce((a,b)=>a+b));
  const weights=Array(MODEL_SIZE).fill(0);
  weights[FEATURES.length]=127;
  const agent=compilePolicy(weights);
  const decisions=[];
  const trial=spar(card,{policies:[agent,null],decisions});
  assert.equal(decisions.length,trial.trace.length);
  assert.deepEqual(decisions.map(agent.infer),trial.trace.map(row=>row.slice(2)));
  agent.close();
  assert.ok(trial.trace.length>0);
  assert.ok(trial.trace.every(([tick,slot,kick,grab])=>slot===0&&tick>15&&kick===32&&grab===-24));
  assert.deepEqual(spar(card,{replay:trial.trace}),trial);
  assert.throws(()=>spar(card,{replay:[trial.trace[0],trial.trace[0]]}),/replay/);
  assert.throws(()=>spar(card,{replay:[[1,1,33,0]]}),/replay/);
  assert.throws(()=>spar({...card,venue:'fairground'}));
  const manifest={revision,persistentWeights:true,modelSha256:'a'.repeat(64),
    plan:{sha256:'b'.repeat(64),holdout:[card]}};
  const report={revision,modelSha256:manifest.modelSha256,planSha256:manifest.plan.sha256,
    kind:'refinement-learning-evaluation',promotionAuthorized:false,studyReplaysVerified:1,
    receipts:[{baseline:baseline.receipt,candidate:trial.receipt,slot:0}],replays:[{index:0,trace:trial.trace}]};
  assert.deepEqual(replayStudy(manifest,report),[0]);
  assert.throws(()=>replayStudy({...manifest,persistentWeights:false},report));
  assert.throws(()=>replayStudy(manifest,{...report,replays:[{index:-1,trace:trial.trace}]}));
  assert.throws(()=>replayStudy(manifest,{...report,replays:[{index:0,trace:[]}]}));
});

test('a calibrated press changes only when release is requested and retains every phase in both seats',()=>{
  for(const seat of [0,1]){
    const fast=rehearseSlam({ids:card.ids,seat,pressAge:2});
    const late=rehearseSlam({ids:card.ids,seat,pressAge:48});
    assert.equal(fast.label,2);
    assert.ok(validObservation(fast.x));
    assert.deepEqual(fast.x,late.x);
    assert.ok(fast.phases.every(t=>Number.isInteger(t)&&t>0));
    assert.ok(late.phases[0]>fast.phases[0]);
    assert.deepEqual(fast.phases.slice(1),late.phases.slice(1));
  }
});

test('review-only, malformed, expired and forged motion cannot enter the learner',async()=>{
  const row={schema:1,action:'dockyard_powerslam',source:'engine-simulation',sha256:'a'.repeat(64),
    sourceGroup:'b'.repeat(64),split:'development',trainingEligible:true,hz:60,
    gripTick:30,liftTick:53,impactTick:100,recoveryTick:179,confidence:.98,
    peakGripGapM:.02,peakSolePenetrationM:.0005};
  assert.deepEqual(validateTarget(row),[23,47,79]);
  for(const patch of [{trainingEligible:false},{split:'holdout'},{source:'player'},
    {gripTick:-1},{impactTick:52},{confidence:1.1},{peakGripGapM:NaN},{hz:30}])
    assert.throws(()=>validateTarget({...row,...patch}));
  const bytes=new Uint8Array([1,2,3]);
  const permit={sha256:digest(bytes),sourceGroup:row.sourceGroup,expiresAt:'2020-01-01T00:00:00.000Z',
    rightsRef:'controlled',split:'development',reviewed:true,trainingApproved:true};
  await assert.rejects(admitMotion(bytes,permit),/Expired/);
  await assert.rejects(admitMotion(bytes,{...permit,reviewed:false}),/reviewed/);
  await assert.rejects(admitMotion(bytes,{...permit,split:'holdout'}),/reviewed/);
  assert.throws(()=>checkMotion(row),/Unverified/);
  assert.throws(()=>trainCandidate({revision,slot,motion:row}),/Unverified/);
});

test('paired intervals use independent reciprocal pairs and a reproducible random stream',()=>{
  assert.deepEqual(pairedEstimate([.1,.1,.1],7),{pairs:3,mean:.1,interval95:[.1,.1]});
  assert.deepEqual(pairedEstimate([.2,-.1,.15,0],7),pairedEstimate([.2,-.1,.15,0],7));
  assert.throws(()=>pairedEstimate([.4],7));
  assert.throws(()=>pairedEstimate([.4,Infinity],7));
});

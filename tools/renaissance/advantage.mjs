// Standalone manual experiment. A private precommitment precedes fitting.
// No accepting weights, replay datasets, grants, job IDs or live observations.
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {closeSync,fstatSync,fsyncSync,lstatSync,openSync,realpathSync,writeFileSync} from 'node:fs';
import {learningRegistry,learningRoot,withLearningCheckout} from '../refinement-registry.mjs';
import {readPrivateArtifact} from '../refinement-proxy-export.mjs';
import {hash,leagueRunner,replayLeague} from './league.mjs';
import {advantagePlan,verifyPlan,trainAdvantage,evaluateAdvantage,experiment,timeout} from './advantage-training.mjs';

const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
const limit=2*1024*1024;

export function advantageArguments(args){
  const string={type:'string'};
  const {values:v,tokens}=parseArgs({args,strict:true,tokens:true,options:{
    registry:string,action:string,slot:string,plan:string,pin:string,report:string,gate:{type:'boolean'}
  }});
  const fields={plan:['slot'],train:['slot','plan'],evaluate:['pin','gate'],replay:['pin','report']};
  if(!v.registry||!Object.hasOwn(fields,v.action)||tokens.length!==Object.keys(v).length||
    tokens.length!==fields[v.action].length+2||fields[v.action].some(k=>!Object.hasOwn(v,k))||
    ['plan','pin','report'].some(k=>Object.hasOwn(v,k)&&!sha(v[k])))
    throw Error('Expected plan --slot, train --slot --plan, evaluate --pin --gate, or replay --pin --report');
  if(v.slot!==undefined){
    const slot=Date.parse(v.slot);
    if(!Number.isSafeInteger(slot)||slot<0||slot%21600000||new Date(slot).toISOString()!==v.slot.replace(/Z$/,'.000Z'))
      throw Error('Use a six-hour UTC seed identifier YYYY-MM-DDThh:00:00Z');
    return {...v,slot};
  }
  return v;
}

// Only the metadata formats are new. The existing registry owns every
// one-use reservation and evaluation report, including their integrity checks.
export function advantageStore(path){
  const registry=learningRegistry(path),dir=realpathSync(path),owner=lstatSync(dir);
  function check(){
    const now=lstatSync(dir);
    if(!now.isDirectory()||now.mode&0o077||!same(owner,now)||realpathSync(path)!==dir)
      throw Error('Advantage registry identity changed');
  }
  function available(plan){
    check();
    if(!Number.isSafeInteger(plan?.seed))throw Error('Invalid advantage seed');
    if(lstatSync(join(dir,'holdout-'+plan.seed+'.json'),{throwIfNoEntry:false}))
      throw Error('UTC seed block already consumed');
  }
  function read(name){
    check();
    const bytes=readPrivateArtifact(learningRoot,join(dir,name),limit);
    const value=JSON.parse(bytes);
    if(!bytes.equals(Buffer.from(JSON.stringify(value))))throw Error('Noncanonical advantage receipt');
    check();
    return value;
  }
  function put(name,value){
    check();
    const bytes=Buffer.from(JSON.stringify(value,(key,v)=>{
      if(key==='weights'||ArrayBuffer.isView(v))throw Error('Refusing to persist model data');
      return v;
    }));
    const file=join(dir,name);
    if(bytes.length>limit)throw Error('Advantage receipt exceeds budget');
    if(!lstatSync(file,{throwIfNoEntry:false})){
      const fd=openSync(file,'wx',0o600);
      try{
        const first=fstatSync(fd);
        if(!first.isFile()||first.nlink!==1||first.mode&0o077||!same(first,lstatSync(file)))
          throw Error('Invalid private advantage destination');
        writeFileSync(fd,bytes);
        fsyncSync(fd);
        if(!same(first,lstatSync(file)))throw Error('Advantage receipt replaced');
      }finally{closeSync(fd);}
    }
    if(hash(read(name))!==hash(value))throw Error('Conflicting advantage receipt');
  }
  const planFile=plan=>'advantage-plan-'+plan.seed+'.json';
  function precommit(revision,slot){
    const plan=advantagePlan({revision,slot});
    available(plan);
    put(planFile(plan),plan);
    return plan;
  }
  function planned(revision,slot,digest){
    const canonical=advantagePlan({revision,slot});
    if(canonical.sha256!==digest)throw Error('Incorrect precommitment digest');
    const plan=read(planFile(canonical));
    verifyPlan(plan,revision,digest);
    return plan;
  }
  function validate(m,revision){
    if(m?.kind!=='synthetic-advantage-commitment'||m.schema!==1||m.experiment!==experiment||
      m.revision!==revision||m.holdoutRun!==false||m.promotionAuthorized!==false||
      m.source!=='synthetic-only'||m.persistentWeights!==false||!sha(m.modelSha256)||
      m.baseline!=='brain-v1'||m.rollback!==m.baseline||m.developmentBouts!==510||
      m.validation?.selection?.promotionAuthorized!==false||!m.plan||
      hash(m.plan)!==hash(planned(revision,m.plan.slot,m.plan.sha256)))
      throw Error('Unexpected advantage commitment');
  }
  function commit(m,revision){
    validate(m,revision);
    available(m.plan);
    const pin=hash(m);
    put('advantage-'+pin+'.json',m);
    return pin;
  }
  function load(pin,revision){
    if(!sha(pin))throw Error('Expected advantage pin');
    const m=read('advantage-'+pin+'.json');
    if(hash(m)!==pin)throw Error('Advantage pin changed');
    validate(m,revision);
    return m;
  }
  return {registry,available,precommit,planned,commit,load};
}

function summary(r){
  return {baseline:r.baseline,candidate:r.candidate,utilityDelta:r.utilityDelta,
    imitation:r.imitation,newFlags:r.newFlags,changedTrajectories:r.changedTrajectories,
    fairness:r.fairness.passed,byRival:r.byRival};
}

export function runAdvantage(args){
  const v=advantageArguments(args);
  return withLearningCheckout((revision,verify)=>{
    const store=advantageStore(v.registry);
    const context={action:v.action,experiment,revision,authority:'brain-v1',
      promotionAuthorized:false,persistentWeights:false};
    if(v.action==='plan'){
      const plan=store.precommit(revision,v.slot);
      return {...context,slot:v.slot,seed:plan.seed,planSha256:plan.sha256,
        bounds:plan.bounds,trainingRun:false,holdoutRun:false};
    }
    if(v.action==='train'){
      const plan=store.planned(revision,v.slot,v.plan);
      store.available(plan);
      const m=trainAdvantage(plan,v.plan),{training}=m;
      verify();
      const pin=store.commit(m,revision);
      return {...context,pin,slot:v.slot,planSha256:plan.sha256,modelSha256:m.modelSha256,
        developmentBouts:m.developmentBouts,teachers:training.teacherBouts,examples:training.examples,
        trainingArms:training.trainingArms,byAxis:training.byAxis,
        teacherFidelity:{anchor:training.anchor,proposal:training.proposal},
        rounds:training.rounds.map(({generation,fit})=>{
          const chosen=fit.calibration.settings[fit.calibration.chosen];
          return {generation,scale:fit.scale,ridge:chosen.ridge,mse:chosen.mse,zeroMse:fit.calibration.zeroMse,
            changedCoefficients:fit.changedCoefficients,
            alignment:fit.candidates.find(c=>c.scale===fit.scale)?.alignment??0};
        }),
        developmentSelection:m.validation.selection,validation:summary(m.validation),
        validationInfluence:m.validation.influence,holdoutRun:false};
    }
    const m=store.load(v.pin,revision),{plan,modelSha256}=m;
    const identity={...context,pin:v.pin,modelSha256,planSha256:plan.sha256};
    if(v.action==='replay'){
      const report=store.registry.evaluation(v.pin,v.report);
      if(report.experiment!==experiment||report.modelSha256!==modelSha256||
        hash(report.developmentSelection)!==hash(m.validation.selection))
        throw Error('Unexpected advantage report');
      const budget=leagueRunner(plan.bounds.replay,performance.now()+timeout);
      const replayed=replayLeague(plan,report,budget.run);
      if(hash(replayed)!==hash(report.replayed)||budget.count()!==report.replayBouts)
        throw Error('Unexpected advantage replay set');
      return {...identity,reportSha256:v.report,replayed,replayBouts:budget.count()};
    }
    store.available(plan);
    const report=evaluateAdvantage(plan,v.pin,()=>{
      verify();
      store.load(v.pin,revision);
      return store.registry.claim(v.pin,plan);
    });
    verify();
    const reportSha256=store.registry.report(v.pin,'evaluation',report);
    return {...identity,reportSha256,deterministicTrainingVerified:report.deterministicTrainingVerified,
      reproducedBouts:report.reproducedBouts,holdoutBouts:report.holdoutBouts,
      developmentSelection:report.developmentSelection,primary:summary(report.primary),
      population:summary(report.population),checks:report.independent,stressChecks:report.stress,
      replayed:report.replayed,replayBouts:report.replayBouts,allStudyChecksPassed:report.allStudyChecksPassed};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await runAdvantage(process.argv.slice(2));
  console.log(JSON.stringify(result,null,2));
  if(result.action==='evaluate'&&!result.allStudyChecksPassed)process.exitCode=1;
}

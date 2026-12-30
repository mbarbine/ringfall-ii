// Manual offline experiment. No model file, grant, job scheduler, external
// input or promotion action is accepted. All three actions require the
// original clean checkout and a separate private registry.
import {closeSync,fstatSync,fsyncSync,lstatSync,openSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {learningArguments} from './refinement-learning.mjs';
import {learningRegistry,learningRoot,withLearningCheckout} from './refinement-registry.mjs';
import {readPrivateArtifact} from './refinement-proxy-export.mjs';
import {hash,leaguePlan,leagueRunner,replayLeague} from './renaissance/league.mjs';
import {trainLeague,evaluateLeague} from './renaissance/league-training.mjs';

export function leagueArguments(args){
  const options=learningArguments(args);
  if(['motion','permit','profile'].some(k=>options[k]!==undefined))
    throw Error('Only the fixed synthetic league profile is available');
  return options;
}

const identical=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
const cap=2*1024*1024;

// The established registry binds binary policies to its existing trainer.
// League pins contain commitments only. They use a distinct namespace but
// share the same exclusive holdout reservation and evaluation report store.
export function leagueStore(path){
  const registry=learningRegistry(path),dir=realpathSync(path),owner=lstatSync(dir);
  function check(){
    const now=lstatSync(dir);
    if(!now.isDirectory()||!identical(owner,now)||now.mode&0o077||realpathSync(path)!==dir)
      throw Error('League registry identity changed');
  }
  function available(plan){
    check();
    if(lstatSync(join(dir,'holdout-'+plan.seed+'.json'),{throwIfNoEntry:false}))
      throw Error('UTC seed block already consumed');
  }
  function file(pin){
    if(typeof pin!=='string'||!/^[a-f0-9]{64}$/.test(pin))throw Error('Expected a league pin');
    check();
    return join(dir,'league-'+pin+'.json');
  }
  function validate(m,revision){
    if(m?.kind!=='synthetic-league-commitment'||m.schema!==1||m.revision!==revision||
       m.framework!=='node '+process.versions.node||m.holdoutRun!==false||m.source!=='synthetic-only'||
       m.persistentWeights!==false||m.promotionAuthorized!==false||m.baseline!=='brain-v1'||
       m.rollback!==m.baseline||m.developmentBouts!==510||!m.plan||
       hash(m.plan)!==hash(leaguePlan({revision,slot:m.plan.slot})))
      throw Error('League commitment identity mismatch');
  }
  function load(pin,revision){
    const bytes=readPrivateArtifact(learningRoot,file(pin),cap);
    const m=JSON.parse(bytes);
    if(hash(m)!==pin||!bytes.equals(Buffer.from(JSON.stringify(m))))throw Error('League pin altered');
    validate(m,revision);
    check();
    return m;
  }
  function commit(m,revision){
    validate(m,revision);
    available(m.plan);
    const pin=hash(m),destination=file(pin),bytes=Buffer.from(JSON.stringify(m));
    if(bytes.length>cap)throw Error('League commitment exceeds budget');
    if(!lstatSync(destination,{throwIfNoEntry:false})){
      const fd=openSync(destination,'wx',0o600);
      try{
        const initial=fstatSync(fd);
        if(!initial.isFile()||initial.mode&0o077||initial.nlink!==1||!identical(initial,lstatSync(destination)))
          throw Error('League commitment file identity changed');
        writeFileSync(fd,bytes);
        fsyncSync(fd);
        if(!identical(initial,lstatSync(destination)))throw Error('League commitment file replaced');
      }finally{closeSync(fd);}
    }
    load(pin,revision);
    return pin;
  }
  return {available,load,commit,registry};
}

function summary(r){
  return {baseline:r.baseline,candidate:r.candidate,utilityDelta:r.utilityDelta,
    imitation:r.imitation,newFlags:r.newFlags,changedTrajectories:r.changedTrajectories,
    fairness:r.fairness.passed,byRival:r.byRival};
}

export function runLeague(args){
  const v=leagueArguments(args);
  return withLearningCheckout((revision,verify)=>{
    const store=leagueStore(v.registry);
    if(v.action==='train'){
      const options={revision,slot:v.slot};
      store.available(leaguePlan(options));
      const m=trainLeague(options);
      verify();
      const pin=store.commit(m,revision);
      return {action:v.action,revision,pin,slot:m.plan.slot,planSha256:m.plan.sha256,
        modelSha256:m.modelSha256,developmentBouts:m.developmentBouts,examples:m.training.examples,
        selections:m.training.rounds.map(r=>r.selected),changedCoefficients:m.training.changedCoefficients,
        developmentSelection:m.validation.selection,validation:summary(m.validation),
        persistentWeights:false,holdoutRun:false,promotionAuthorized:false};
    }
    const {plan,modelSha256}=store.load(v.pin,revision);
    if(v.action==='replay'){
      const report=store.registry.evaluation(v.pin,v.report);
      if(report.modelSha256!==modelSha256)throw Error('Unexpected league model commitment');
      const replay=leagueRunner(plan.bounds.replay,performance.now()+25*60*1000);
      const replayed=replayLeague(plan,report,replay.run);
      if(hash(replayed)!==hash(report.replayed)||replay.count()!==report.replayBouts)
        throw Error('Unexpected league replay count');
      return {action:v.action,revision,pin:v.pin,reportSha256:v.report,replayed,
        replayBouts:replay.count(),promotionAuthorized:false};
    }
    store.available(plan);
    const report=evaluateLeague(plan,v.pin,()=>{
      verify();
      return store.registry.claim(v.pin,plan);
    });
    verify();
    const reportSha256=store.registry.report(v.pin,'evaluation',report);
    return {action:v.action,revision,pin:v.pin,modelSha256,reportSha256,
      deterministicTrainingVerified:report.deterministicTrainingVerified,
      reproducedBouts:report.reproducedBouts,holdoutBouts:report.holdoutBouts,
      developmentSelection:report.developmentSelection,primary:summary(report.primary),
      population:summary(report.population),checks:report.independent,stressChecks:report.stress,
      replayed:report.replayed,replayBouts:report.replayBouts,allStudyChecksPassed:report.allStudyChecksPassed,
      promotionAuthorized:false};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  const report=await runLeague(args);
  console.log(JSON.stringify(report,null,2));
  if(leagueArguments(args).gate&&!report.allStudyChecksPassed)process.exitCode=1;
}

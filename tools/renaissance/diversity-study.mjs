// A separate protocol and private namespace using the original slot,
// checkout, registry, development, fairness and paired evaluation APIs.
import {lstatSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {learningRoot,withLearningCheckout} from '../refinement-registry.mjs';
import {readPrivateArtifact} from '../refinement-proxy-export.mjs';
import {digest} from '../refinement-training.mjs';
import {syntheticModelBytes} from '../refinement-policy.js';
import {advantageArguments,advantageStore} from './advantage.mjs';
import {advantagePlan,advantageDecision,compareAdvantage,timeout} from './advantage-training.mjs';
import {hash,leagueRunner,compareLeague,leagueVerdict,replayLeague} from './league.mjs';
import {diversitySpec,developDiversity} from './diversity-learning.mjs';

const experiment='accepted-diversity-v1',sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const identity={experiment,source:'synthetic-only',persistentWeights:false,
  authority:'brain-v1',rollback:'brain-v1',promotionAuthorized:false};

export function diversityPlan({revision,slot}){
  const source=advantagePlan({revision,slot});
  const {seed,framework,rules,table,developmentIds,holdoutIds,intervention,bounds}=source;
  const cases=(cards,offset)=>cards.map((c,i)=>({...c,seed:seed+offset+i}));
  const {teachers,curriculum,validation}=source.development;
  // Keep the same roster partition and budget, with five disjoint new ranges.
  const development={teachers:cases(teachers,400),
    curriculum:curriculum.map((rows,i)=>cases(rows,800+15*i)),validation:cases(validation,1500)};
  const holdout={primary:cases(source.holdout.primary,2200),population:cases(source.holdout.population,2350)};
  const fixtures=[...development.teachers,...development.curriculum.flat(),
    ...development.validation,...holdout.primary,...holdout.population];
  if(new Set(fixtures.map(f=>f.seed)).size!==fixtures.length||
    fixtures.some(f=>f.seed<seed||f.seed>=seed+3000))throw Error('Diversity seed overlap or overflow');
  const plan={schema:1,kind:'diversity-plan',...identity,revision,slot,seed,framework,rules,table,
    developmentIds,holdoutIds,development,holdout,intervention,bounds,fit:diversitySpec,
    decision:'advantage-plus-changed-accepted-starts-v1'};
  return {...plan,sha256:hash(plan)};
}

// spar() labels both wrestlers' accepted starts. Preserve every existing
// teacher row and collect the candidate labels in a separate local array.
export function withStartCounts(run,compare){
  const totals=()=>({heroReads:0,heroStarts:0,families:[0,0,0]});
  const actions={baseline:totals(),candidate:totals(),changedSequences:0};
  let count=0,before;
  const result=compare((card,options)=>{
    const seat=Math.floor(count/2)%2,after=count++%2===1;
    if(!!options.policies[seat]!==after)throw Error('Unexpected comparison order');
    const examples=options.examples??[],first=examples.length;
    const bout=run(card,{...options,examples}),r=bout.receipt;
    const labels=examples.slice(first).map(row=>row.label);
    if(labels.length!==r.started[0]+r.started[1])throw Error('Incomplete accepted starts');
    const target=after?actions.candidate:actions.baseline;
    target.heroReads+=r.observed[seat];
    target.heroStarts+=r.started[seat];
    for(const k of labels)target.families[k]++;
    const sequence=hash([r.started,labels]);
    if(after)actions.changedSequences+=Number(sequence!==before);
    else before=sequence;
    return bout;
  });
  if(count!==2*result.candidate.bouts||count%4)throw Error('Incomplete reciprocal action audit');
  return {...result,actions};
}

function fit(plan){
  const end=performance.now()+timeout;
  const check=()=>{if(performance.now()>=end)throw Error('Diversity fitting timed out');};
  const budget=leagueRunner(plan.bounds.development-plan.bounds.pairedArms,end);
  const {weights,anchor,prior,training}=developDiversity(plan.development,plan.seed,budget.run,check);
  const bytes=syntheticModelBytes({revision:plan.revision,seed:plan.seed,weights,
    datasetSha256:hash([training.examplesSha256,training.trialsSha256]),
    configurationSha256:hash([plan.sha256,training.rounds])});
  const modelSha256=digest(bytes);
  bytes.fill(0);
  const validation=withStartCounts(budget.run,run=>
    compareAdvantage(plan.development.validation,weights,anchor,prior,run));
  anchor.fill(0);
  const selection=validation.selection;
  validation.selection=advantageDecision({...selection,checks:{...selection.checks,
    changedAcceptedStarts:validation.actions.changedSequences>0}},training,validation.influence);
  const developmentBouts=budget.count()+training.trainingArms;
  if(developmentBouts!==plan.bounds.development||training.trainingArms!==plan.bounds.pairedArms)
    throw Error('Incomplete diversity training');
  check();
  const manifest={schema:1,kind:'diversity-commitment',...identity,revision:plan.revision,
    plan,training,validation,developmentBouts,modelSha256,holdoutRun:false};
  return {manifest,weights,prior};
}

function independent(plan,modelSha256,developmentSelection,weights,prior){
  const end=performance.now()+timeout,budget=leagueRunner(plan.bounds.holdout,end);
  const assess=(fixtures,stressTest)=>withStartCounts(budget.run,run=>
    compareLeague(fixtures,weights,prior,run,{diagnostics:true,stressTest}));
  const primary=assess(plan.holdout.primary,false),population=assess(plan.holdout.population,true);
  if(budget.count()!==plan.bounds.holdout)throw Error('Incomplete diversity evaluation');
  const verdict=leagueVerdict(developmentSelection,primary,population);
  verdict.independent.changedAcceptedStarts=primary.actions.changedSequences>0;
  verdict.stress.changedAcceptedStarts=population.actions.changedSequences>0;
  verdict.allStudyChecksPassed&&=verdict.independent.changedAcceptedStarts&&verdict.stress.changedAcceptedStarts;
  const report={schema:1,kind:'synthetic-league-evaluation',...identity,revision:plan.revision,
    planSha256:plan.sha256,modelSha256,developmentSelection,primary,population,
    deterministicTrainingVerified:true,reproducedBouts:plan.bounds.development,
    holdoutBouts:budget.count(),holdoutUsedForTraining:false,...verdict};
  const replay=leagueRunner(plan.bounds.replay,end);
  report.replayed=replayLeague(plan,report,replay.run);
  report.replayBouts=replay.count();
  return report;
}

// The earlier store's plan and pin schemas are immutable. Reuse only its
// slot guard and registry. The two new metadata files are exclusive, private
// and read back byte-for-byte. No command accepts an externally edited model.
export function diversityStore(path,revision){
  const {registry,available}=advantageStore(path);
  const dir=realpathSync(path),owner=lstatSync(dir),limit=2*1024*1024;
  const check=()=>{
    const s=lstatSync(dir);
    if(owner.dev!==s.dev||owner.ino!==s.ino||s.mode&0o077||realpathSync(path)!==dir)
      throw Error('Diversity registry identity changed');
  };
  function metadata(key,value){
    check();
    const file=join(dir,'diversity-'+key+'.json');
    if(value){
      const bytes=Buffer.from(JSON.stringify(value,(k,v)=>{
        if(k==='weights'||ArrayBuffer.isView(v))throw Error('Refusing to store weights');
        return v;
      }));
      if(bytes.length>limit)throw Error('Oversize diversity metadata');
      if(!lstatSync(file,{throwIfNoEntry:false}))
        writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
    }
    const bytes=readPrivateArtifact(learningRoot,file,limit),item=JSON.parse(bytes);
    if(!bytes.equals(Buffer.from(JSON.stringify(value??item))))throw Error('Diversity metadata mismatch');
    check();
    return item;
  }
  function plan(slot,expected){
    const p=diversityPlan({revision,slot}),key='plan-'+p.seed;
    if(expected===undefined){available(p);metadata(key,p);}
    else if(p.sha256!==expected||hash(metadata(key))!==hash(p))throw Error('Diversity plan mismatch');
    return p;
  }
  function validate(m){
    if(m?.kind!=='diversity-commitment'||m.schema!==1||m.revision!==revision||
       Object.keys(identity).some(k=>m[k]!==identity[k])||m.validation?.selection?.promotionAuthorized!==false||
       m.developmentBouts!==m.plan?.bounds?.development||m.training?.trainingArms!==m.plan?.bounds?.pairedArms||
       m.holdoutRun!==false||!sha(m.modelSha256)||!sha(m.plan?.sha256)||
       hash(plan(m.plan.slot,m.plan.sha256))!==hash(m.plan))throw Error('Unrecognized diversity commitment');
  }
  function load(pin){
    if(!sha(pin))throw Error('Invalid diversity pin');
    const m=metadata(pin);
    if(hash(m)!==pin)throw Error('Diversity pin mismatch');
    validate(m);
    return m;
  }
  function save(m){
    validate(m);
    available(m.plan);
    const pin=hash(m);
    metadata(pin,m);
    load(pin);
    return pin;
  }
  return {plan,load,save,available,registry};
}

const summary=({rows,replays,...metrics})=>metrics;
export function runDiversity(args){
  const v=advantageArguments(args);
  return withLearningCheckout((revision,verify)=>{
    const store=diversityStore(v.registry,revision);
    const saved=v.pin?store.load(v.pin):null;
    const plan=saved?saved.plan:store.plan(v.slot,v.plan);
    const info={action:v.action,...identity,revision,slot:plan.slot,planSha256:plan.sha256};
    if(v.action==='plan')return {...info,seed:plan.seed,bounds:plan.bounds,holdoutRun:false};
    if(v.action==='replay'){
      const report=store.registry.evaluation(v.pin,v.report);
      if(report.experiment!==experiment||report.modelSha256!==saved.modelSha256||
         hash(report.developmentSelection)!==hash(saved.validation.selection))throw Error('Wrong diversity report');
      const replay=leagueRunner(plan.bounds.replay,performance.now()+timeout);
      const replayed=replayLeague(plan,report,replay.run);
      if(hash(replayed)!==hash(report.replayed)||replay.count()!==report.replayBouts)
        throw Error('Diversity replay drift');
      return {...info,pin:v.pin,reportSha256:v.report,replayed,replayBouts:replay.count()};
    }
    store.available(plan);
    const {manifest:m,weights,prior}=fit(plan);
    try{
      verify();
      const {modelSha256,training,validation}=m;
      if(v.action==='train'){
        const pin=store.save(m);
        return {...info,pin,modelSha256,developmentBouts:m.developmentBouts,trainingArms:training.trainingArms,
          teacherBouts:training.teacherBouts,byAxis:training.byAxis,examples:training.examples,
          rounds:training.rounds.map(({fit})=>({changed:fit.changedCoefficients,original:fit.original,
            evaluated:fit.evaluated,chosen:fit.candidates[0]??null})),validation,holdoutRun:false};
      }
      if(hash(m)!==v.pin||hash(store.load(v.pin))!==v.pin)throw Error('Diversity fit did not reproduce');
      if(store.registry.claim(v.pin,plan)!==true)throw Error('Diversity reservation failed');
      const report=independent(plan,modelSha256,validation.selection,weights,prior);
      verify();
      const reportSha256=store.registry.report(v.pin,'evaluation',report);
      return {...info,pin:v.pin,...report,primary:summary(report.primary),
        population:summary(report.population),reportSha256};
    }finally{weights.fill(0);}
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await runDiversity(process.argv.slice(2));
  console.log(JSON.stringify(result,null,2));
  if(result.action==='evaluate'&&!result.allStudyChecksPassed)process.exitCode=1;
}

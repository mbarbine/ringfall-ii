// Isolated, manual, synthetic-only study. The seed block and held-out
// comparison format are shared with the established qualification tools.
import {lstatSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {learningRoot,withLearningCheckout} from '../refinement-registry.mjs';
import {readPrivateArtifact} from '../refinement-proxy-export.mjs';
import {advantageArguments,advantageStore} from './advantage.mjs';
import {hash,leaguePlan,leagueRunner,replayLeague} from './league.mjs';
import {fitHierarchy,options,spec} from './tactics-policy.mjs';
import {episode,collect,probePanel} from './tactics-panel.mjs';
import {assess,selectTactics,verdict} from './tactics-evaluate.mjs';

const timeout=25*60*1000;
const ident={schema:1,experiment:spec.version,source:'synthetic-only',persistentWeights:false,
  authority:'brain-v1',rollback:'brain-v1',promotionAuthorized:false};
const sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);

export function tacticsPlan({revision,slot}){
  const source=leaguePlan({revision,slot});
  const {seed,rules,table,developmentIds,holdoutIds}=source;
  const cases=(cards,from)=>cards.map((c,i)=>({...c,seed:seed+from+i}));
  const teachers=cases(source.development.teachers.slice(0,30),100);
  const exploration=cases(teachers,600).map((c,i)=>({...c,offset:i%options.length}));
  const panel=cases(source.development.teachers.slice(30),900);
  const validation=cases(source.development.validation,1600);
  const primary=cases(source.holdout.primary,2100),population=cases(source.holdout.population,2400);
  const training={teachers,exploration},holdout={primary,population};
  const bounds={...source.bounds,training:180,panel:90,validation:240,timeout};
  const key=c=>c.ids.toSorted().join('/');
  const development=[...teachers,...panel,...validation],independent=[...primary,...population];
  const seeds=[...development,...exploration,...independent].map(c=>c.seed);
  if(new Set(seeds).size!==seeds.length||seeds.some(k=>k<seed||k>=seed+3000)||
    new Set(development.map(key)).size!==105||exploration.some((c,i)=>key(c)!==key(teachers[i]))||
    development.some(c=>c.ids.some(id=>!developmentIds.includes(id)))||
    independent.some(c=>c.ids.some(id=>!holdoutIds.includes(id)))||
    2*teachers.length+4*exploration.length!==bounds.training||6*panel.length!==bounds.panel||
    4*validation.length!==bounds.validation||4*independent.length!==bounds.holdout||
    bounds.training+bounds.panel+bounds.validation!==bounds.development)
    throw Error('Invalid option study partitions');
  const plan={...ident,kind:'tactics-plan',revision,framework:'node '+process.versions.node,slot,seed,
    rules,table,developmentIds,holdoutIds,bounds,spec,training,panel,validation,holdout,
    decision:'acceptance-and-paired-joint-loss-plus-league-v1'};
  return {...plan,sha256:hash(plan)};
}

export function verifyTacticsPlan(input,revision,expected){
  if(!input||input.revision!==revision||!sha(expected)||input.sha256!==expected)
    throw Error('Missing tactical precommitment');
  const p=tacticsPlan({revision,slot:input.slot});
  if(hash(p)!==hash(input))throw Error('Changed tactical precommitment');
  return p;
}

function develop(plan){
  const end=performance.now()+timeout;
  const check=()=>{if(performance.now()>=end)throw Error('Tactical development timed out');};
  let count=0;
  const run=(card,seat,arm,model)=>{
    if(++count>plan.bounds.training+plan.bounds.panel)throw Error('Tactical panel budget exceeded');
    return episode(card,seat,arm,model,check);
  };
  const {groups,training}=collect(plan.training,run);
  if(count!==plan.bounds.training)throw Error('Incomplete tactical training');
  const {model,fit}=fitHierarchy(groups,check);
  // Seal before the first observation on any new matchup. No retry or
  // selection among adjusted models is possible after this point.
  const modelSha256=hash([plan.sha256,training.receiptsSha256,fit,model]);
  const panel=probePanel(plan.panel,model,run);
  const budget=leagueRunner(plan.bounds.validation,end);
  const validation=assess(plan.validation,model,budget.run);
  validation.selection=selectTactics(validation,panel);
  const developmentBouts=count+budget.count();
  if(panel.bouts!==plan.bounds.panel||developmentBouts!==plan.bounds.development||
     hash([plan.sha256,training.receiptsSha256,fit,model])!==modelSha256)
    throw Error('Incomplete development or model drift');
  check();
  const manifest={...ident,kind:'tactics-commitment',revision:plan.revision,plan,training,fit,panel,
    validation,developmentBouts,holdoutRun:false,modelSha256};
  return {manifest,model};
}

function independent(m,model){
  const {plan}=m,deadline=performance.now()+timeout;
  const budget=leagueRunner(plan.bounds.holdout,deadline);
  const primary=assess(plan.holdout.primary,model,budget.run,{diagnostics:true});
  const population=assess(plan.holdout.population,model,budget.run,{diagnostics:true,stress:true});
  if(budget.count()!==plan.bounds.holdout)throw Error('Incomplete tactical qualification');
  const selection=m.validation.selection;
  const report={...ident,kind:'synthetic-league-evaluation',revision:m.revision,planSha256:plan.sha256,
    modelSha256:m.modelSha256,developmentSelection:selection,primary,population,
    deterministicTrainingVerified:true,reproducedBouts:m.developmentBouts,holdoutBouts:budget.count(),
    holdoutUsedForTraining:false,...verdict(selection,primary,population)};
  const replay=leagueRunner(plan.bounds.replay,deadline);
  report.replayed=replayLeague(plan,report,replay.run);
  report.replayBouts=replay.count();
  return report;
}

// Keep new metadata separate. Slot ownership, the exclusive reservation
// and report storage still come from the ordinary learning registry.
export function tacticsStore(path,revision){
  const {registry,available}=advantageStore(path);
  const dir=realpathSync(path),owner=lstatSync(dir),limit=2*1024*1024;
  function check(){
    const now=lstatSync(dir);
    if(now.dev!==owner.dev||now.ino!==owner.ino||now.mode&0o077||realpathSync(path)!==dir)
      throw Error('Tactical registry identity changed');
  }
  function item(key,value){
    check();
    const file=join(dir,'tactics-'+key+'.json');
    if(value){
      const bytes=Buffer.from(JSON.stringify(value,(k,v)=>{
        if(['model','weights','response','rows'].includes(k)||ArrayBuffer.isView(v))
          throw Error('Only tactical metadata can be stored');
        return v;
      }));
      if(bytes.length>limit)throw Error('Oversize tactical receipt');
      if(!lstatSync(file,{throwIfNoEntry:false}))
        writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
    }
    const bytes=readPrivateArtifact(learningRoot,file,limit),record=JSON.parse(bytes);
    if(!bytes.equals(Buffer.from(JSON.stringify(value??record))))throw Error('Tactical receipt mismatch');
    check();
    return record;
  }
  function plan(slot,expected){
    const p=tacticsPlan({revision,slot}),key='plan-'+p.seed;
    if(expected===undefined){available(p);item(key,p);}
    else if(expected!==p.sha256)throw Error('Incorrect tactical plan digest for slot');
    else verifyTacticsPlan(item(key),revision,expected);
    return p;
  }
  function validate(m){
    if(m?.kind!=='tactics-commitment'||m.revision!==revision||
      Object.keys(ident).some(k=>m[k]!==ident[k])||!sha(m.modelSha256)||!sha(m.plan?.sha256)||
      m.validation?.selection?.promotionAuthorized!==false||m.holdoutRun!==false||
      m.developmentBouts!==510||hash(plan(m.plan.slot,m.plan.sha256))!==hash(m.plan))
      throw Error('Invalid tactical commitment');
  }
  function load(pin){
    if(!sha(pin))throw Error('Expected a tactical pin');
    const m=item(pin);
    if(hash(m)!==pin)throw Error('Altered tactical commitment');
    validate(m);
    return m;
  }
  function save(m){
    validate(m);
    available(m.plan);
    const pin=hash(m);
    item(pin,m);
    load(pin);
    return pin;
  }
  return {registry,available,plan,load,save};
}

const summary=({rows,replays,...result})=>result;
export function runTactics(args){
  const v=advantageArguments(args);
  return withLearningCheckout((revision,verify)=>{
    const store=tacticsStore(v.registry,revision);
    const saved=v.pin?store.load(v.pin):null;
    const plan=saved?saved.plan:store.plan(v.slot,v.plan);
    const info={...ident,action:v.action,revision,slot:plan.slot,planSha256:plan.sha256};
    if(v.action==='plan')return {...info,seed:plan.seed,bounds:plan.bounds,holdoutRun:false};
    if(v.action==='replay'){
      const report=store.registry.evaluation(v.pin,v.report);
      if(report.experiment!==spec.version||report.modelSha256!==saved.modelSha256||
         hash(report.developmentSelection)!==hash(saved.validation.selection))throw Error('Wrong tactical report');
      const replay=leagueRunner(plan.bounds.replay,performance.now()+timeout);
      const replayed=replayLeague(plan,report,replay.run);
      if(hash(replayed)!==hash(report.replayed)||replay.count()!==report.replayBouts)
        throw Error('Tactical diagnostic replay drift');
      return {...info,pin:v.pin,reportSha256:v.report,replayed,replayBouts:replay.count()};
    }
    store.available(plan);
    const {manifest:m,model}=develop(plan);
    try{
      verify();
      if(v.action==='train'){
        const pin=store.save(m);
        return {...info,pin,modelSha256:m.modelSha256,developmentBouts:m.developmentBouts,
          training:m.training,calibration:m.fit.scores[m.fit.chosen],modelBytes:m.fit.bytes,
          panel:m.panel,validation:m.validation,holdoutRun:false};
      }
      if(hash(m)!==v.pin||hash(store.load(v.pin))!==v.pin)throw Error('Tactical pin did not reproduce');
      if(store.registry.claim(v.pin,plan)!==true)throw Error('One-time tactical reservation required');
      const report=independent(m,model);
      verify();
      const reportSha256=store.registry.report(v.pin,'evaluation',report);
      return {...info,pin:v.pin,...report,primary:summary(report.primary),
        population:summary(report.population),reportSha256};
    }finally{
      for(const v of [model.p,model.q,model.tie,model.kick,...model.response])v.fill(0);
    }
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await runTactics(process.argv.slice(2));
  console.log(JSON.stringify(result,null,2));
  if(result.action==='evaluate'&&!result.allStudyChecksPassed)process.exitCode=1;
}

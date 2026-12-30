// Single-process, synthetic-only descriptor study. There is no playback path.
import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {compatiblePair} from '../../src/motion-lab-matching.js';
import {isExactSyntheticCheckout,nativeEvaluationEnv} from '../refinement-runner.mjs';
import {protocol,rigIdentities,fitEpisode} from './retrieval-episodes.mjs';
import {digest,eligible,fitRepresentation,HORIZON,nearest} from './retrieval-model.mjs';

const budgetMs=25*60*1000;
const total=rows=>rows.reduce((n,v)=>n+v,0);
const mean=rows=>rows.length?total(rows)/rows.length:null;
const rows=episodes=>episodes.flatMap(ep=>ep.records);
const labels=(episodes,key='targets')=>new Map(episodes.flatMap(e=>[...e[key]]));
const count=(records,predicate)=>records.filter(predicate).length;
const elapsed=start=>Math.round((performance.now()-start)*1000)/1000;

export function validateSources(episodes){
  const seen=new Set(),names=new Set(),groups=new Map(),players=new Map();
  for(const {receipt:r,layout} of episodes){
    if(!['development','holdout'].includes(r.split)||r.ticks!==r.replayed||
      !r.eligible||!r.labels||names.has(r.id)||JSON.stringify(layout)!==JSON.stringify(episodes[0].layout))
      throw Error('Incomplete or repeated paired source');
    names.add(r.id);
    const identity=digest([r.ids,r.split]);
    if(groups.has(r.group)&&groups.get(r.group)!==identity)throw Error('Pair crossed split');
    groups.set(r.group,identity);
    for(const id of r.ids){
      if(players.has(id)&&players.get(id)!==r.group)throw Error('Roster crossed groups');
      players.set(id,r.group);
    }
    for(const key of ['commandsSha256','authoritySha256','posesSha256','observationsSha256']){
      const hash=r[key];
      if(!/^[0-9a-f]{64}$/.test(hash)||seen.has(hash))throw Error('Duplicate or invalid trajectory '+key);
      seen.add(hash);
    }
  }
}

// Build exact buckets *from current observations*. Future outcome tables
// are not arguments to this step, including for unlabelled gallery tails.
function retrieve(model,gallery,queries,control=false){
  const buckets=new Map(),checks=[],profileMs={};
  const liveGate={inspected:0,compatible:0};
  const start=performance.now();
  for(const row of gallery){
    if(row.holds.length)continue;
    if(!buckets.has(row.key))buckets.set(row.key,[]);
    buckets.get(row.key).push(row);
  }
  for(const query of queries){
    const pool=buckets.get(query.key)??[],allowed=eligible(query,pool,control,liveGate);
    checks.push({id:query.id,group:query.group,phase:query.phase,loaded:query.loaded,
      held:!!query.holds.length,distinct:new Set(allowed.map(r=>r.group)).size,
      candidates:allowed.length,query,allowed});
  }
  profileMs.gate=elapsed(start);
  const workingSet={};
  for(const arm of ['direct','learned']){
    const cache=new Map(),start=performance.now();
    for(const check of checks)check[arm]=nearest(check.query,check.allowed,model[arm],cache);
    profileMs[arm]=elapsed(start);
    workingSet[arm]={vectors:cache.size,bytes:cache.size*model.dimensions[arm]*4};
  }
  // Record decisions and costs before any scoring. Do not pass features,
  // candidate pools or pose data to the scoring stage.
  const decisions=checks.map(({query,allowed,...d})=>d);
  return {decisions,profileMs,workingSet,liveGate,choicesSha256:digest(decisions)};
}

function errorMetres(y,other){
  if(y.length!==other.length||y.length%3!==0||!y.length)throw Error('Mismatched displacement');
  let distance=0;
  for(let i=0;i<y.length;i+=3)distance+=Math.hypot(y[i]-other[i],y[i+1]-other[i+1],y[i+2]-other[i+2]);
  if(!Number.isFinite(distance))throw Error('Invalid displacement score');
  return distance/(y.length/3);
}
export function scoreChoices(decisions,reference,query,velocity){
  return decisions.map(d=>{
    const y=query.get(d.id),a=reference.get(d.direct?.id),b=reference.get(d.learned?.id);
    // The nearest choice is immutable, even if its label failed a later
    // contact check. No second choice, lookahead filter or imputed motion.
    const errors=y&&a&&b?{direct:errorMetres(y,a),learned:errorMetres(y,b),
      stationary:errorMetres(y,new Float32Array(y.length)),
      velocity:errorMetres(y,velocity.get(d.id))}:null;
    return {...d,errors,known:!!y,usableDirect:!!(y&&a),usableLearned:!!(y&&b),
      changed:!!d.direct&&d.direct.id!==d.learned.id};
  });
}
function summary(records){
  const paired=records.filter(r=>r.errors);
  const meanM=Object.fromEntries(['direct','learned','stationary','velocity']
    .map(k=>[k,mean(paired.map(r=>r.errors[k]))]));
  return {ticks:records.length,held:count(records,r=>r.held),noCompatible:count(records,r=>!r.held&&!r.candidates),
    matched:count(records,r=>r.candidates),candidateVisits:total(records.map(r=>r.candidates)),
    peakPool:Math.max(0,...records.map(r=>r.candidates)),multipleRosters:count(records,r=>r.distinct>=2),
    changed:count(records,r=>r.changed),labelledQueries:count(records,r=>r.known),
    directScorable:count(records,r=>r.usableDirect),learnedScorable:count(records,r=>r.usableLearned),
    common:paired.length,changedCommon:count(paired,r=>r.changed),meanM,
    directMinusLearnedM:mean(paired.map(r=>r.errors.direct-r.errors.learned))};
}
function grouped(records,field,predicate=()=>true){
  return Object.fromEntries([...new Set(records.map(r=>r[field]))].map(key=>
    [key,summary(records.filter(r=>r[field]===key&&predicate(r)))]));
}

export function compare(model,development,holdout){
  const search=retrieve(model,rows(development),rows(holdout));
  const scored=scoreChoices(search.decisions,labels(development),labels(holdout),labels(holdout,'constantVelocity'));
  const opportunity=r=>r.distinct>=2;
  const primary=summary(scored.filter(opportunity)),byRoster=grouped(scored,'group',opportunity);
  const groups=Object.values(byRoster),allMeasured=groups.length===4&&groups.every(r=>r.common>0);
  const byEpisode=grouped(scored.map(r=>({...r,episode:r.id.split('/')[0]})),'episode',opportunity);
  return {profileMs:search.profileMs,result:{choicesSha256:search.choicesSha256,
    workingSet:search.workingSet,all:summary(scored),loaded:summary(scored.filter(r=>r.loaded)),
    byPhase:grouped(scored,'phase'),primary,byRoster,byEpisode,
    macroDirectMinusLearnedM:allMeasured?mean(groups.map(r=>r.directMinusLearnedM)):null,
    measuredRosters:count(groups,r=>r.common>0),lowerErrorRosters:count(groups,r=>r.directMinusLearnedM>0),
    usableCoveragePreserved:groups.every(r=>r.learnedScorable>=r.directScorable),
    // eligible() checks compatiblePair on every visited cross-rig pair and
    // aborts on any positive. An empty evaluation is explicitly unmeasured.
    liveChecks:search.liveGate.inspected,
    liveCompatibleAmongVisits:search.liveGate.inspected?search.liveGate.compatible:null}};
}

export function verifyControl(model,[probe,repeat,branch]){
  for(const key of ['commandsSha256','authoritySha256','posesSha256','observationsSha256','targetsSha256']){
    if(probe.receipt[key]!==repeat.receipt[key]||probe.receipt[key]===branch.receipt[key])
      throw Error('Control repeat or legal divergence failed for '+key);
  }
  const search=retrieve(model,rows([repeat,branch]),probe.records,true);
  let exact=0,held=0,sharedPrefix=0,divergent=0,liveMismatch=0;
  for(const [t,d] of search.decisions.entries()){
    const a=probe.records[t],b=repeat.records[t],c=branch.records[t];
    if(!compatiblePair(a.match,b.match))throw Error('Lost live-gate replay');
    if(c){
      if(a.authoritySha256===c.authoritySha256)sharedPrefix++;
      else{
        divergent++;
        if(!compatiblePair(a.match,c.match))liveMismatch++;
      }
    }
    if(d.held){
      held++;
      if(d.direct||d.learned)throw Error('Held control returned a neighbor');
    }else{
      exact++;
      if(d.direct?.cost!==0||d.learned?.cost!==0||d.direct.id!==b.id||d.learned.id!==b.id)
        throw Error('Same-authority lookup failed');
    }
  }
  if(!held||!exact||!sharedPrefix||!divergent||!liveMismatch)throw Error('Empty control arm');
  return {ticks:probe.records.length,exact,held,sharedPrefix,divergent,liveMismatch,liveGate:search.liveGate,
    choicesSha256:search.choicesSha256};
}

async function run(revision){
  const start=performance.now(),check=()=>{
    if(performance.now()-start>budgetMs)throw Error('Retrieval time budget exceeded');
  };
  const plan=protocol(),rigs=rigIdentities(),profiles={};
  const collect=async split=>{
    const data=[],start=performance.now();
    for(const config of plan.filter(c=>c.split===split)){
      check();
      data.push(await fitEpisode(config,check));
    }
    profiles[split]=elapsed(start);
    return data;
  };
  const development=await collect('development');
  validateSources(development);
  const fitStart=performance.now();
  const training=development.flatMap(ep=>ep.records.filter(r=>ep.targets.has(r.id))
    .map(r=>({x:r.x,y:ep.targets.get(r.id),split:r.split})));
  const layout=development[0].layout,model=fitRepresentation(training,layout);
  profiles.fit=elapsed(fitStart);
  check();
  const holdout=await collect('holdout');
  validateSources([...development,...holdout]);
  const comparison=compare(model,development,holdout);
  profiles.search=comparison.profileMs;
  const controls=await collect('control'),control=verifyControl(model,controls);
  const episodes=[...development,...holdout,...controls];
  if(episodes.length!==35||digest(rigs)!==digest(rigIdentities()))throw Error('Incomplete or changed sources');
  const result={schema:1,experiment:'fitted-retrieval-v1',revision,node:process.version,
    source:'fresh-original-game-rigs',hz:60,horizon:HORIZON,budgetMs,planSha256:digest(plan),rigs,
    episodes:episodes.map(ep=>ep.receipt),layout,dimensions:model.dimensions,
    trainingWindows:model.trainingWindows,modelSha256:model.modelSha256,
    crossRoster:comparison.result,control,trainingEligible:false,replacementEligible:false,
    runtimeEnabled:false,weightsExported:false,promotionAuthorized:false};
  profiles.total=elapsed(start);
  check();
  return {result,sha256:digest(result),profileMs:profiles};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==2)throw Error('Usage: node tools/renaissance/retrieval-study.mjs');
  const root=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
  const revision=execFileSync('git',['--no-replace-objects','rev-parse','HEAD'],
    {cwd:root,encoding:'utf8',env:nativeEvaluationEnv(),timeout:10000}).trim();
  const verify=()=>{
    if(realpathSync(process.cwd())!==root||!isExactSyntheticCheckout(root,revision))
      throw Error('Exact clean study checkout required');
  };
  verify();
  const report=await run(revision);
  verify();
  process.stdout.write(JSON.stringify(report)+'\n');
}

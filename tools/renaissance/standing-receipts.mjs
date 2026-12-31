// Read real, completed native captures only. No CSV totals, screenshots
// alone, isolated arithmetic or optional books can supply a move record.
import {lstat,mkdir,mkdtemp,realpath} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash,json,limited,privateJob,save} from '../dockyard/workspace.mjs';
import {readStabilizationContract} from '../check-stabilization-batches.mjs';
import {candidateSource} from './stabilization-stages.mjs';
import {standing} from './routes-input.mjs';
import {planPlay,playScripts} from './standing-play-plan.mjs';
import {examinePlay,playSummary,studyFor} from './standing-play-job.mjs';
import {pressure} from './standing-pressure.mjs';

const home=fileURLToPath(new URL('../../',import.meta.url));
const contract=readStabilizationContract();
const ensure=(ok,label)=>{if(!ok)throw Error('Standing evidence: '+label);};
const iso=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
const sources={
  authority:['src/simulation.js','src/command-queue.js','tools/renaissance/standing-pressure.mjs',
    'tools/renaissance/standing-play-plan.mjs','tools/renaissance/routes-input.mjs'],
  browser:['src/input.js','src/local-combat-context.js','tools/renaissance/standing-play-run.mjs',
    'tools/renaissance/standing-play-page.mjs'],
  rendered:['tools/renaissance/standing-play-page.mjs','tools/renaissance/standing-play-frame.mjs',
    'tools/renaissance/standing-play-evidence.mjs']
};
const summaries={
  authority:'Both starts replayed. Guard and clean outcomes, recovery, fresh Punch and queue refusal matched the controls.',
  browser:'Trusted input edges started both branches from a common prefix in each seat and accepted the following Punch.',
  rendered:'Both rigs articulated on submitted frames through result and recovery. Contact patches were in frame within 100 mm.'
};

export function checkObservation(r,source,now){
  ensure(iso(source.committedAt)&&iso(now)&&iso(r?.observedAt)&&r.observedAt>=source.committedAt&&
    r.observedAt<=now,'missing or stale observation time');
}

export function nativeJob(job,source){
  ensure(job?.revision===source.revision&&job.kind==='standing-play'&&job.schema===1&&
    job.node===process.version&&!job.book&&!job.arithmetic&&['smoke','direct','all','extended'].includes(job.scope)&&
    job.rules===39&&job.hz===60&&job.graphics==='performance','expected native current-revision job');
  return {scope:job.scope,seeds:job.seeds};
}

// A complete move has four independently verified observations. A full
// state difference remains a hold even when both decision clocks agree.
export function standingIssues(id,cases){
  ensure(standing.includes(id)&&cases.every(x=>x.card.move===id&&x.card.host==='harness'&&
    !x.card.book&&x.row.move===id&&x.row.seat===x.card.seat&&x.row.key===x.card.key),'mixed move');
  const holds=new Set();
  for(const seat of [0,1]){
    const picked=cases.filter(x=>x.card.seat===seat);
    if(picked.length!==1){holds.add('missing-seat');continue;}
    const {card,row,refusal}=picked[0];
    if(!row.prefix||row.status!=='observed'||row.rows.length!==2)holds.add('browser-pair');
    if(refusal?.key!==card.key||refusal.start!==card.tick||refusal.status!=='observed'||
      !refusal.refused||!refusal.same||!refusal.settled||refusal.control!==refusal.observed)holds.add('refusal');
    for(const [i,b] of row.rows.entries()){
      if(b.status!=='observed'||b.issues.length||b.move!==id||b.seat!==seat||
        b.guard!==!!i||b.outcome!==(i?'block':'hit')||b.tick!==card.tick)holds.add('result');
      if(b.crossEngine?.status!=='identical'||b.crossEngine.node!==b.crossEngine.browser)holds.add('cross-engine');
    }
  }
  return [...holds];
}

function addMove(fragment,id,cases,artifact,now){
  const names={},map={};
  const caseIds=cases.flatMap(({card})=>['hit','block'].map(branch=>card.key+'-'+branch));
  const last=cases.flatMap(c=>c.receipts.map(r=>r.observedAt)).sort().at(-1);
  for(const [layer,sourceReferences] of Object.entries(sources)){
    const checks=contract.moveCriteria.filter(c=>c.layers.includes(layer)).map(c=>'move.'+c.id);
    const key='standing-'+id+'-'+layer;
    names[layer]=key;
    fragment.evidence.push({id:key,revision:fragment.revision,outcome:'pass',layer,
      observedAt:layer==='authority'?now:last,summary:summaries[layer],...artifact,
      sourceReferences:[...sourceReferences,'tools/renaissance/standing-receipts.mjs'],
      caseIds:layer==='authority'?[...caseIds,...cases.map(c=>c.card.key+'-refusal')]:caseIds,
      scope:{batches:[],stages:[],moves:[id],checks}});
  }
  for(const c of contract.moveCriteria){
    map[c.id]=c.layers.map(layer=>names[layer]);
    ensure(map[c.id].every(Boolean),'unsupported criterion');
  }
  const route=cases.map(({card,script,refusal})=>
    'Seat '+(card.seat+1)+' '+script.ids.join('/')+' seed '+script.seed+' '+(card.local?'Exhibition':'Singles')+
    ' '+card.kind+' beat '+(card.beat+1)+' '+refusal.edge.act+' at tick '+card.tick).join('. ');
  fragment.moves.push({id,kind:'action',route,criteria:map});
}

async function resultFolder(cwd){
  const parent=join(cwd,'test-results');
  await mkdir(parent,{recursive:true});
  ensure(await realpath(parent)===parent&&(await lstat(parent)).isDirectory(),'unexpected results path');
  return mkdtemp(join(parent,'standing-'));
}

async function write(cwd,path,value){
  const bytes=json(value);
  ensure(Buffer.byteLength(bytes)<=8*1024*1024,'oversized move evidence');
  await save(path,bytes);
  return {reference:relative(cwd,path),artifactSha256:hash(bytes)};
}

// The original job stays detached. The checker only accepts relative
// artifact references. Copy the actual verified bytes into private,
// ignored test output for its independent hash checks.
export async function standingReceipts(path,source){
  const cwd=await realpath(home),dir=await privateJob(path);
  const verify=()=>ensure(json(candidateSource(cwd,source.revision))===json(source),'source changed');
  verify();
  const {revision}=source;
  const read=file=>limited(join(dir,file+'.json'),1024*1024,true);
  const match=async(file,value)=>ensure((await read(file)).equals(Buffer.from(json(value))),file+' changed');
  const {scope,seeds}=nativeJob(JSON.parse(await read('job')),source);
  const plan=planPlay(scope,seeds),scripts=playScripts(scope,seeds);
  const job=studyFor({revision,scope,seeds,plan});
  await match('job',job);
  await match('plan',plan);
  const folder=await resultFolder(cwd);
  const rows=[],desk=[],entries=[],fragment={revision,moves:[],blockers:[],evidence:[]};
  const capture=async card=>{
    const {receipts,row,plans}=await examinePlay({card,dir,job,scripts});
    const now=new Date().toISOString();
    for(const r of receipts)checkObservation(r,source,now);
    rows.push(row);
    if(card.host==='desk')return {card,row,receipts};
    const script=scripts[card.trial],refusal=pressure(script,card,plans[1]);
    return {card,script,row,plans,receipts,refusal};
  };
  // Consume the original order, including failed desk attempts and
  // single-seat discoveries. Bound memory to one move at a time.
  for(const card of plan.cases.filter(c=>c.host==='desk'))desk.push(await capture(card));
  for(const id of standing){
    const selected=plan.cases.filter(c=>c.host==='harness'&&c.move===id);
    if(!selected.length)continue;
    const cases=[];
    for(const card of selected)cases.push(await capture(card));
    const issues=standingIssues(id,cases);
    const observedAt=new Date().toISOString();
    const artifact=await write(cwd,join(folder,id+'.json'),{schema:1,kind:'standing-branches',
      job,id,cases,issues,observedAt});
    entries.push({id,issues,...artifact});
    if(!issues.length)addMove(fragment,id,cases,artifact,observedAt);
  }
  const summary=playSummary(job,plan,rows);
  await match('summary',summary);
  await match('job',job);
  await match('plan',plan);
  verify();
  const {rows:_,observedBoth,missing,...totals}=summary;
  const label='standing-checks';
  const index=await write(cwd,join(folder,'index.json'),{schema:1,kind:label,job,desk,entries,totals,missing,
    complete:fragment.moves.map(m=>m.id),qualification:false,releaseAuthorized:false});
  const count=issue=>entries.filter(e=>e.issues.includes(issue)).length;
  const held=entries.filter(e=>e.issues.length).length;
  fragment.summary={...index,...totals,complete:fragment.moves.length,held,
    missingBoth:standing.length-entries.length,single:count('missing-seat'),refusalsHeld:count('refusal'),
    fullStateMoveHolds:count('cross-engine')};
  const note=(id,batch,summary)=>fragment.blockers.push({id,batch,status:'open',summary});
  if(summary.crossEngineFullStateHolds)note('standing-engine','F03',
    summary.crossEngineFullStateHolds+' branches differ between Node and Chromium. Affected IDs remain open.');
  if(summary.deskAttempts!==summary.deskObserved)note('standing-desk','F02','Some desk attempts remain unverified.');
  if(held||fragment.moves.length!==standing.length)note('standing-inventory','F07',
    (standing.length-fragment.moves.length)+' standing IDs lack four complete branches or refusal proof. See '+index.reference);
  return fragment;
}

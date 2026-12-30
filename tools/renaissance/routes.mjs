// Private engineering observations only. No gate, ledger or game writes.
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {link,realpath,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fresh,privateJob,save,json,limited,hash} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {scripts,optionsFor,inventory,standing,discover,chooseRoutes} from './routes-input.mjs';

const digest=v=>hash(json(v));
const quota=1024*1024;
const chunk=16;
const schema=1;
const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();

export function shardOf(value){
  if(!/^[1-9]\d{0,2}\/[1-9]\d{0,2}$/.test(value))throw Error('Choose a shard such as 1/4.');
  const [index,count]=value.split('/').map(Number);
  if(index>count||count>standing.length)throw Error('Invalid route shard.');
  return i=>i%count===index-1;
}

// An interrupted writer leaves, at worst, an ignored temporary file.
// Each published checkpoint is immutable and has a bounded, owner-only read.
export async function persist(file,value){
  const bytes=json(value);
  if(Buffer.byteLength(bytes)>quota)throw Error('Route artifact exceeds byte budget.');
  const temp=file+'.'+randomUUID()+'.part';
  await save(temp,bytes);
  try{await link(temp,file);}
  finally{await unlink(temp);}
}

export async function recover(file,key){
  let bytes;
  try{bytes=await limited(file,quota,true);}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
  const data=JSON.parse(bytes);
  if(!data.payload||data.key!==key||data.digest!==digest([key,data.payload]))
    throw Error('Changed or stale route checkpoint.');
  return data.payload;
}

export async function checkpoint(file,key,payload){
  await persist(file,{key,digest:digest([key,payload]),payload});
}

async function immutable(file,value){
  let bytes;
  try{bytes=await limited(file,quota,true);}
  catch(e){if(e.code==='ENOENT')return persist(file,value);throw e;}
  if(!bytes.equals(Buffer.from(json(value))))throw Error('Route manifest mismatch.');
}

export function planFor(manifest,cards,records){
  if(cards.length!==records.length)throw Error('Incomplete search.');
  const routes=chooseRoutes(records);
  const found=new Set(routes.map(r=>r.move));
  const offered=new Set(records.flatMap(r=>r.offered??[]));
  const visits=records.flatMap(r=>r.visits);
  const recipes=cards.flatMap(({kind,code,seat,expected},i)=>code?[{kind,code,seat,expected,
    observed:records[i].visits[code.length-1]?.move??null,confirmed:records[i].recipe===true}]:[]);
  const refusals=cards.flatMap(({kind,seat},i)=>kind==='reserve'?[{seat,
    refusal:records[i].refusal??null,recovered:records[i].refusalRecovered===true}]:[]);
  const decisionCounts={};
  for(const v of visits)decisionCounts[v.status]=(decisionCounts[v.status]??0)+1;
  return {kind:'renaissance-route-plan',...manifest,cards:cards.length,searchDigest:digest(records),
    attempts:visits.length,decisionCounts,stopped:records.filter(r=>r.halt).length,
    invalid:records.reduce((n,r)=>n+r.invalid,0),discovered:routes.length,
    remainingStanding:standing.filter(id=>!found.has(id)),
    offeredOnly:standing.filter(id=>offered.has(id)&&!found.has(id)),routes,recipes,refusals};
}

async function search(dir,manifest,cards,clean,readOnly){
  const records=[];
  for(let first=0;first<cards.length;first+=chunk){
    const batch=cards.slice(first,first+chunk);
    const file=join(dir,'search-'+first+'.json'),key=digest([manifest,first,batch]);
    let rows=await recover(file,key);
    if(!rows){
      if(readOnly)throw Error('Search checkpoint missing.');
      rows=batch.map(discover);
      clean();
      await checkpoint(file,key,rows);
    }
    if(!Array.isArray(rows)||rows.length!==batch.length)throw Error('Incomplete search checkpoint.');
    records.push(...rows);
  }
  const plan=planFor(manifest,cards,records);
  clean();
  await immutable(join(dir,'plan.json'),plan);
  return plan;
}

const stem=(dir,pick)=>join(dir,'route-'+pick.move+'.json');

// The two branches must have byte-identical commands and state through
// startup. A reaction to a different move never earns a defense sample.
export function sharedStart(pick,hit,guard){
  const prefix=branch=>branch.tape.filter(r=>r.tick<=pick.tick)
    .map(({tick,count,packet})=>({tick,count:Math.min(count,pick.tick+1-tick),packet}));
  return hit.selected?.move===pick.move&&guard.selected?.move===pick.move&&
    hit.selected.tick===pick.tick&&guard.selected.tick===pick.tick&&
    hit.selected.instance===guard.selected.instance&&hit.selected.pressId===guard.selected.pressId&&
    hit.startDigest===guard.startDigest&&!!hit.startDigest&&isDeepStrictEqual(prefix(hit),prefix(guard));
}

export function summarize(plan,rows){
  if(!rows.length||rows.length!==plan.routes.length||rows.some((row,i)=>row.move!==plan.routes[i].move))
    throw Error('Finish all route shards before collecting a summary.');
  const seen=new Set(rows.filter(row=>row.hit.observed||row.guard.observed).map(r=>r.move));
  const branches=rows.flatMap(row=>[row.hit,row.guard]);
  return {kind:'renaissance-routes',schema,revision:plan.revision,rules:39,hz:60,
    inventory:inventory.length,standing:standing.length,seeds:plan.seeds,attempts:plan.attempts,
    discovered:plan.discovered,measured:seen.size,pairs:rows.length,
    issues:branches.filter(b=>b.issues.length).length,invalid:plan.invalid,
    decisionCounts:plan.decisionCounts,stopped:plan.stopped,
    offeredOnly:plan.offeredOnly.length,
    refusals:{attempted:plan.refusals.length,recovered:plan.refusals.filter(r=>r.recovered).length},
    recipes:{attempted:plan.recipes.length,confirmed:plan.recipes.filter(r=>r.confirmed).length},
    witnessed:branches.filter(b=>Number.isFinite(b.skinM)).length,
    unseen:inventory.length-seen.size,unseenIds:inventory.filter(id=>!seen.has(id)),
    review:'pending',scope:'Headless native standing inputs, one selected route per ID. Browser, devices, presentation and acceptance pending.',
    planDigest:digest(plan),rows};
}

function inspect(pick,r,guard,shared,fitIssues){
  const issues=fitIssues(pick,r,guard);
  if(!isDeepStrictEqual(issues,r.issues))throw Error('Checkpoint diagnostics differ.');
  if(!shared)issues.push('different-start');
  const result=r.row?.results[0];
  return {observed:r.selected?.move===pick.move&&r.selected.owned&&r.row?.start?.tick===pick.tick,
    issues,start:r.row?.start?.tick,contact:result?.tick,outcome:result?.outcome,
    next:r.next?.tick,jointM:result?.pose?.geometry?.jointGapM,skinM:r.skin?.gapM,
    attackM:r.attackM,responseM:r.responseM};
}

async function main(){
  const {values:v}=parseArgs({options:{
    out:{type:'string'},resume:{type:'string'},seeds:{type:'string'},shard:{type:'string'},
    pick:{type:'string'},summary:{type:'boolean'},'plan-only':{type:'boolean'}
  }});
  if(!!v.out===!!v.resume||v.resume&&v.seeds!=null||v.out&&v.summary||
     [v.summary,v['plan-only'],v.pick,v.shard].filter(x=>x!=null).length>1||
     v.seeds!=null&&!/^(0|[1-9]\d{0,3})$/.test(v.seeds)||v.pick!=null&&!standing.includes(v.pick))
    throw Error('Choose --out DIR [--seeds N] or --resume DIR and one optional --plan-only, --shard I/N, --pick ID or --summary.');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run from the candidate checkout root.');
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const include=shardOf(v.shard??'1/1');
  const prior=v.resume&&await privateJob(v.resume);
  const seeds=prior?JSON.parse(await limited(join(prior,'job.json'),4096,true)).seeds:Number(v.seeds??256);
  const cards=scripts(seeds);
  const manifest={schema,revision,rules:39,hz:60,seeds,inventoryDigest:digest(inventory),
    scheduleDigest:digest(cards),node:process.version};
  const dir=prior||await fresh(v.out);
  await immutable(join(dir,'job.json'),manifest);
  const plan=await search(dir,manifest,cards,clean,v.summary);
  const key=digest(plan);
  console.log(json({revision,attempts:plan.attempts,discovered:plan.discovered,planDigest:key}).trim());
  if(v['plan-only'])return;
  if(v.pick&&!plan.routes.some(p=>p.move===v.pick))throw Error('ID absent from this search.');
  const {fit,fitIssues}=await import('./routes-fit.mjs');
  const rows=[];
  for(const [i,pick] of plan.routes.entries()){
    if(!include(i)||v.pick&&pick.move!==v.pick)continue;
    const file=stem(dir,pick),identity=digest([key,pick]),script=cards[pick.trial];
    let sample=await recover(file,identity);
    if(!sample){
      if(v.summary)throw Error('Missing route checkpoint for '+pick.move);
      sample={pick,script,options:optionsFor(script),hit:await fit(script,pick,false),guard:await fit(script,pick,true)};
      clean();
      await checkpoint(file,identity,sample);
    }
    if(!isDeepStrictEqual(sample.pick,pick)||!isDeepStrictEqual(sample.script,script)||
       !isDeepStrictEqual(sample.options,optionsFor(script)))throw Error('Different script or opening.');
    const shared=sharedStart(pick,sample.hit,sample.guard);
    rows.push({move:pick.move,seat:script.seat,kind:script.kind,digest:digest(sample),
      hit:inspect(pick,sample.hit,false,shared,fitIssues),guard:inspect(pick,sample.guard,true,shared,fitIssues)});
  }
  clean();
  if(!v.shard&&!v.pick){
    const summary=summarize(plan,rows);
    await immutable(join(dir,'summary.json'),summary);
    const {rows:_,unseenIds:__,...stats}=summary;
    console.log(json(stats).trim());
  }else console.log(json({completedPairs:rows.length,summary:'pending'}).trim());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

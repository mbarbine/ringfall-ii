// One clean candidate, owner-only checkpoints, no release or gate writes.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {fresh,privateJob,limited,json} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {persist,checkpoint,recover,shardOf} from './routes.mjs';
import {contextIds,contextCard} from './routes-context-cards.mjs';
import {measureContext,analyzeContext} from './routes-context-audit.mjs';
import {playKeyboardContext,replyTo} from './routes-context-drive.mjs';
import {pressureRow,summarizePressure} from './context-pressure.mjs';
import {directionBundle,referenceProfile} from './direction-bundle.mjs';
import {keyboardPlan,referenceContextPlan} from './context-play-plan.mjs';
import {compareContextPlay,contextRequest} from './context-play-evidence.mjs';
import {digest} from './standing-play-plan.mjs';
import {sealPlay} from './standing-play-evidence.mjs';
import {withPlayBrowser} from './standing-play-run.mjs';

export function planContextPair(id,seat,extended=false){
  const card=contextCard(id,seat);
  if(card.origin!=='native'||card.role==='comparison')
    return {held:card.role==='comparison'?'comparison':'arranged-origin'};
  const original=planBranches(measureContext(card));
  if(!extended||!['analog-or-unmapped','simultaneous'].includes(original.held))return original;
  const clean=playKeyboardContext(card),response=replyTo(card,clean);
  const reply=response?playKeyboardContext(card,response):null;
  const analysis=analyzeContext(card,clean,reply);
  return {...planBranches({card,clean,reply,analysis}),originalHold:original.held};
}

function planBranches(sample){
  const {card,clean,reply,analysis}=sample;
  if(analysis.issues.length)return {held:analysis.issues.join(',')};
  const plans=[keyboardPlan(card,clean,analysis.main)];
  if(reply)plans.push(keyboardPlan(card,reply,analysis.defense));
  const held=plans.find(p=>p.status!=='planned')?.reason;
  if(held)return {held};
  return {sample,plans};
}

function checkInventory(rows){
  if(rows.length!==2*contextIds.length||rows.some((r,i)=>r.id!==contextIds[Math.floor(i/2)]||r.seat!==i%2))
    throw Error('Incomplete context schedule.');
}

export function contextForecast(job,rows){
  checkInventory(rows);
  if(job.arithmetic?.profile!==referenceProfile||
     rows.some(r=>!Array.isArray(r.plans)||r.plans.length!==(r.reason?0:r.id==='grapple_miss'?1:2)))
    throw Error('Expected the complete reference forecast.');
  const arms=rows.flatMap(r=>r.plans);
  if(!arms.length||arms.some(p=>!Number.isSafeInteger(p.ticks)||p.ticks<1||p.ticks>1024||
     ![p.source,p.commands].every(d=>/^[0-9a-f]{64}$/.test(d))||typeof p.comparison?.origin!=='boolean'||
     ['command','state','decision'].some(k=>p.comparison[k]!==null&&
       !(Number.isSafeInteger(p.comparison[k])&&p.comparison[k]>0&&p.comparison[k]<=p.ticks))))
    throw Error('Incomplete reference branch.');
  const changed=arms.filter(p=>!p.comparison.origin||['command','state','decision'].some(k=>p.comparison[k]!==null));
  return {...job,kind:'context-reference-forecast',browserObserved:false,
    planned:rows.filter(r=>r.plans.length).length,branches:arms.length,ticks:arms.reduce((t,p)=>t+p.ticks,0),
    excluded:rows.filter(r=>['comparison','arranged-origin'].includes(r.reason)).length,
    unplanned:rows.filter(r=>r.reason&&!['comparison','arranged-origin'].includes(r.reason)).length,
    differences:changed.length,rows};
}

export function contextPlaySummary(job,rows){
  checkInventory(rows);
  const observed=rows.filter(r=>r.status==='observed'&&r.prefix&&r.rows.length===2);
  const seats=[0,1].map(i=>new Set(observed.filter(r=>r.seat===i).map(r=>r.id)));
  const both=contextIds.filter(id=>seats.every(s=>s.has(id)));
  const branches=rows.flatMap(r=>r.rows);
  return {...job,kind:job.arithmetic?'context-reference-summary':'context-play-summary',attempted:rows.filter(r=>r.rows.length).length,
    observedPairs:observed.length,bothSeats:both.length,branches:branches.length,observedBoth:both,
    surfaceObserved:branches.filter(r=>r.surface?.status==='observed').length,
    surfaceHolds:branches.filter(r=>r.surface?.status==='held').length,
    denials:branches.filter(r=>r.surface?.status==='denied').length,
    fullStateHolds:branches.filter(r=>!r.crossEngine.identical).length,
    unplanned:rows.filter(r=>!r.rows.length).length,rows,
    alternateAttempts:rows.filter(r=>r.alternate).length,pointerAttempts:rows.filter(r=>r.pointer).length,
    limit:'Keyboard harness at 60 Hz. No latency, occlusion, desk, physical device or release credit.'};
}

async function immutable(path,value,verify){
  try{
    if(!(await limited(path,1024*1024,true)).equals(Buffer.from(json(value))))throw Error('Changed context job.');
  }catch(e){
    if(verify||e.code!=='ENOENT')throw e;
    await persist(path,value);
  }
}

export function contextStudy(revision,extended=false,bundle=null){
  return {kind:'context-play',schema:1,revision,node:process.version,inventory:digest(contextIds),
    rules:39,hz:60,port:4206,graphics:'performance',releaseAuthorized:false,
    ...(extended?{kind:'context-controls',schema:2,controls:'keyboard-v1'}:{}),
    ...(bundle?{kind:'context-reference',schema:3,arithmetic:bundle.pin,activationAllowed:false}:{})};
}

export function refusalFor(id,seat,planned){
  const {held,sample,plans,originalHold}=planned;
  return held?{id,seat,unplanned:held}:{...pressureRow(sample,plans[0]),originalHold};
}

// Both the job verifier and the evidence reader exercise the same
// checkpoint path. A missing file can only be created by the collector.
export async function examineContextPair({dir,job,id,seat,planned,collect,clean}){
  const {held,sample,plans,originalHold}=planned;
  const receipts=[];
  let row;
  if(held)row={id,seat,status:'held',reason:held,rows:[]};
  else{
    for(const [branch,p] of plans.entries()){
      const path=join(dir,id+'-'+seat+'-'+branch+'.json');
      const key=digest([job,digest(sample),branch,digest(p)]);
      let r=await recover(path,key);
      const existing=!!r;
      if(!r){
        if(!collect)throw Error('Missing context receipt for '+id+' '+seat+' '+branch);
        r=JSON.parse(json(sealPlay(await collect(contextRequest(sample.card,p),p))));
        r.observedAt=new Date().toISOString();
        clean();
      }
      await immutable(join(dir,'engine.json'),{browser:r.browser,renderer:r.graphics.renderer,
        version:r.graphics.version,deviceScaleFactor:r.graphics.dpr},existing);
      if(!existing)await checkpoint(path,key,r);
      receipts.push(r);
    }
    row=compareContextPlay(sample,plans,receipts);
  }
  if(originalHold)Object.assign(row,{originalHold,alternate:true,pointer:!!plans?.some(p=>p.pointer)});
  return {row,receipts};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},pick:{type:'string',multiple:true},
    shard:{type:'string'},verify:{type:'boolean'},summary:{type:'boolean'},extended:{type:'boolean'},arithmetic:{type:'string'},forecast:{type:'boolean'},refusals:{type:'boolean'}}});
  if(!!v.out===!!v.resume||v.out&&v.verify||v.shard&&v.pick||
    v.pick&&(v.pick.some(id=>!contextIds.includes(id))||new Set(v.pick).size!==v.pick.length))
    throw Error('Choose one output or resume directory and at most one selection method.');
  const cwd=await realpath('.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  if(cwd!==await realpath(fileURLToPath(new URL('../../',import.meta.url)))||cwd!==await realpath(git('rev-parse','--show-toplevel')))
    throw Error('Run the matching checkout from its root.');
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  if(v.arithmetic!==undefined&&v.arithmetic!==referenceProfile)throw Error('Unknown private context profile.');
  if(v.summary&&(!v.resume||v.verify||v.refusals||v.forecast||v.pick||v.shard))
    throw Error('Summarize one complete existing browser schedule.');
  if(v.refusals&&(v.forecast||v.pick||v.shard||v.arithmetic))
    throw Error('Use a complete ordinary context job for refusal evidence.');
  if(v.forecast&&(!v.arithmetic||v.pick||v.shard))
    throw Error('Forecast the complete fixed reference profile without a selection.');
  const bundle=v.arithmetic?await directionBundle(referenceProfile):null;
  const job=contextStudy(revision,!!v.extended,bundle);
  const shard=v.shard&&shardOf(v.shard);
  const ids=contextIds.filter((id,i)=>v.pick?v.pick.includes(id):!shard||shard(i));
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out);
  await immutable(join(dir,'job.json'),job,!!v.resume);
  const rows=[];
  async function run(collect){
    for(const id of ids)for(const seat of [0,1]){
      const {held,sample,plans:original,originalHold}=planContextPair(id,seat,!!v.extended);
      const plans=bundle?original?.map(p=>referenceContextPlan(p,bundle)):original;
      if(v.refusals){
        rows.push(refusalFor(id,seat,{held,sample,plans,originalHold}));
        if(rows.length%50===0)console.log('Checked',rows.length,'seats');
        continue;
      }
      if(v.forecast){
        rows.push({id,seat,reason:held,originalHold,plans:(plans??[]).map(p=>({
          reply:p.reply,ticks:p.next,source:digest(p.states),commands:digest(p.tape),comparison:p.comparison}))});
        if(rows.length%50===0)console.log('Replayed',rows.length,'seats');
        continue;
      }
      const {row}=await examineContextPair({dir,job,id,seat,collect,clean,planned:{held,sample,plans,originalHold}});
      rows.push(row);
      console.log(json(row).trim());
    }
  }
  if(v.verify||v.forecast||v.refusals||v.summary)await run(null);
  else await withPlayBrowser(run,bundle);
  clean();
  if(v.forecast||v.refusals){
    if(v.refusals)checkInventory(rows);
    const report=v.refusals?summarizePressure(job,rows):contextForecast(job,rows);
    await immutable(join(dir,v.refusals?'refusals.json':'forecast.json'),report,!!v.verify);
    const {rows:_,...totals}=report;
    console.log(json(totals).trim());
    if(totals.differences||totals.held)process.exitCode=1;
    return;
  }
  if(v.pick||v.shard)return;
  const report=contextPlaySummary(job,rows);
  await immutable(join(dir,'summary.json'),report,!!v.verify);
  const {rows:_,observedBoth,...stats}=report;
  console.log(json(stats).trim());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

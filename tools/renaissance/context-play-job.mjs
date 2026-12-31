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
import {keyboardPlan} from './context-play-plan.mjs';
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

export function contextPlaySummary(job,rows){
  if(rows.length!==2*contextIds.length||rows.some((r,i)=>r.id!==contextIds[Math.floor(i/2)]||r.seat!==i%2))
    throw Error('Incomplete context schedule.');
  const observed=rows.filter(r=>r.status==='observed'&&r.prefix&&r.rows.length===2);
  const seats=[0,1].map(i=>new Set(observed.filter(r=>r.seat===i).map(r=>r.id)));
  const both=contextIds.filter(id=>seats.every(s=>s.has(id)));
  const branches=rows.flatMap(r=>r.rows);
  return {...job,kind:'context-play-summary',attempted:rows.filter(r=>r.rows.length).length,
    observedPairs:observed.length,bothSeats:both.length,branches:branches.length,observedBoth:both,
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

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},pick:{type:'string',multiple:true},
    shard:{type:'string'},verify:{type:'boolean'},extended:{type:'boolean'}}});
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
  const job={kind:'context-play',schema:1,revision,node:process.version,inventory:digest(contextIds),
    rules:39,hz:60,port:4206,graphics:'performance',releaseAuthorized:false,
    ...(v.extended?{kind:'context-controls',schema:2,controls:'keyboard-v1'}:{})};
  const shard=v.shard&&shardOf(v.shard);
  const ids=contextIds.filter((id,i)=>v.pick?v.pick.includes(id):!shard||shard(i));
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out);
  await immutable(join(dir,'job.json'),job,!!v.resume);
  const rows=[];
  async function run(collect){
    for(const id of ids)for(const seat of [0,1]){
      const {held,sample,plans,originalHold}=planContextPair(id,seat,!!v.extended);
      let row;
      if(held)row={id,seat,status:'held',reason:held,rows:[]};
      else{
        const receipts=[];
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
      rows.push(row);
      console.log(json(row).trim());
    }
  }
  if(v.verify)await run(null);
  else await withPlayBrowser(run);
  clean();
  if(v.pick||v.shard)return;
  const report=contextPlaySummary(job,rows);
  await immutable(join(dir,'summary.json'),report,!!v.verify);
  const {rows:_,observedBoth,...stats}=report;
  console.log(json(stats).trim());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

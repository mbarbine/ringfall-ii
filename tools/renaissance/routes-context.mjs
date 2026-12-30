// Offline diagnostic jobs. No authority, archive, quality ledger or approval writes.
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {realpath} from 'node:fs/promises';
import {fresh,privateJob,limited,hash,json} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {checkpoint,persist,recover,shardOf} from './routes.mjs';
import {contextCard,contextIds} from './routes-context-cards.mjs';
import {measureContext,verifySample} from './routes-context-audit.mjs';
import {tickLimit} from './routes-context-drive.mjs';

const digest=value=>hash(json(value));
const normalize=value=>JSON.parse(json(value));
const slots=[0,1];
export const schedule=contextIds.flatMap(id=>slots.map(seat=>({id,seat})));
const branchNames=['clean','reply'];
function fitSummary(f){
  if(!f)return undefined;
  if(f.skipped)return {skipped:f.skipped};
  return {scope:f.scope,frames:f.frames.length,tick:f.contact.tick,issues:f.issues,gapMm:f.landmark?.gap??null,
    supportSamples:f.supportSamples,maxSupportMm:f.maxSupport,attackMm:f.attack,responseMm:f.response};
}

export function contextRow(sample,fitted={}){
  const {card,analysis,clean,reply}=sample;
  const {id,seat,category,kind,origin,role,source}=card;
  const {issues,main,defense}=analysis;
  const summarize=({start,contact,loss,conditionalTick,landingTick},branch)=>({
    move:start?.action,implement:start?.implement,start:start?.tick,owned:!!(start?.authorized&&start.selected),
    contact:contact?.tick,outcome:contact?.outcome,conditionalTick,landingTick,loss,
    ready:branch.recovered?.tick,next:branch.next?.tick,replay:branch.replay===branch.authority
  });
  const native=origin==='native'&&role==='action';
  return {id,seat,category,kind,origin,role,source,exhibition:!!card.exhibition,
    format:clean.opening.format,reason:card.reason,digest:digest(sample),
    clean:summarize(main,clean),response:reply?.reply??null,defense:reply&&summarize(defense,reply),
    preempted:!!reply&&['grip-counter','carry-escape'].includes(reply.reply),
    nativePair:native&&!issues.length&&!!reply&&!!main.contact&&!!defense?.contact,issues,
    ...Object.fromEntries(Object.entries(fitted).map(([name,f])=>[name+'Fit',{...fitSummary(f),digest:digest(f)}]))};
}

export function contextSummary(header,rows,fitted){
  if(rows.length!==schedule.length||schedule.some(({id,seat},i)=>rows[i]?.id!==id||rows[i].seat!==seat))
    throw Error('Finish every context seat before summarizing.');
  const byId=contextIds.map((id,i)=>{
    const pair=rows.slice(2*i,2*i+2);
    const holds=[...new Set(pair.flatMap(r=>r.reason?[r.reason,...r.issues]:r.issues))];
    const nativePair=pair.every(r=>r.origin==='native'&&r.role==='action'&&r.nativePair&&
      !r.issues.length&&r.clean.owned&&r.clean.replay&&r.defense?.replay&&
      r.clean.contact!=null&&r.defense.contact!=null);
    const postStart=nativePair&&pair.every(r=>!r.preempted&&r.defense.owned&&r.defense.start===r.clean.start);
    return {id,origin:pair[0].origin,role:pair[0].role,nativePair,postStart,holds};
  });
  const native=byId.filter(r=>r.nativePair).map(r=>r.id);
  const pending=byId.filter(r=>!r.nativePair).map(r=>({id:r.id,origin:r.origin,role:r.role,
    reasons:r.holds.length?r.holds:['outside-native-pair-denominator']}));
  const fits=rows.flatMap(r=>[r.cleanFit,r.replyFit]).filter(Boolean);
  return {...header,kind:'context-summary',fitted,
    catalog:539,standingExcluded:253,contexts:contextIds.length,seatRows:rows.length,
    bothSeatsNative:native.length,bothSeatsPostStart:byId.filter(r=>r.postStart).length,native,pending,
    arrangedRows:rows.filter(r=>r.origin!=='native').length,
    conditionals:rows.filter(r=>r.clean.conditionalTick!=null).length,
    defended:rows.filter(r=>r.response&&r.defense?.contact!=null&&!r.issues.length).length,
    preempted:rows.filter(r=>r.preempted&&r.defense?.contact!=null&&!r.issues.length).length,
    diagnosticHolds:rows.filter(r=>r.issues.length).length,
    skippedFits:fits.filter(r=>r.skipped).length,
    fittedBranches:fits.filter(r=>r.frames>0).length,fitFlags:fits.filter(r=>r.issues?.length).length,
    scope:'Headless local rule-39 probes only. Conditional, arranged and comparison rows are separate. No browser, physical-device, F or owner acceptance.',
    review:'pending',rows};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},pick:{type:'string'},
    shard:{type:'string'},fit:{type:'boolean'},summary:{type:'boolean'},verify:{type:'boolean'}}});
  if(!!v.out===!!v.resume||v.out&&(v.summary||v.verify)||v.pick!=null&&!contextIds.includes(v.pick)||
     v.summary&&(v.pick||v.shard)||v.pick&&v.shard)
    throw Error('Choose --out DIR or --resume DIR with one optional --pick ID, --shard I/N or --summary. Add --fit or --verify for saved jobs.');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run from the clean candidate checkout root.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const include=shardOf(v.shard??'1/1');
  const job={kind:'context-routes',schema:1,revision,node:process.version,rules:39,hz:60,tickLimit,
    order:digest(schedule)};
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out);
  const header=join(dir,'job.json');
  if(v.resume){
    if(!(await limited(header,4096,true)).equals(Buffer.from(json(job))))throw Error('Changed context job.');
  }else await persist(header,job);
  const readOnly=v.summary||v.verify;
  const rows=[];
  for(const [i,{id,seat}] of schedule.entries()){
    if(v.pick&&id!==v.pick||!include(Math.floor(i/2)))continue;
    const card=contextCard(id,seat),key=digest([job,card]),file=join(dir,id+'-'+seat+'.json');
    let sample=await recover(file,key);
    if(!sample){
      if(readOnly)throw Error('Missing context '+id+' seat '+seat);
      sample=normalize(measureContext(card));
      verifySample(card,sample);
      clean();
      await checkpoint(file,key,sample);
    }
    verifySample(card,sample,!!v.verify);
    const fitted={};
    if(v.fit)for(const name of branchNames){
      if(!sample[name])continue;
      const path=join(dir,id+'-'+seat+'-'+name+'-fit.json'),identity=digest([key,digest(sample),name]);
      let fixture=await recover(path,identity);
      if(!fixture||v.verify){
        if(!fixture&&readOnly)throw Error('Missing fitted context '+id+' seat '+seat+' '+name);
        const {fitContext}=await import('./routes-context-fit.mjs');
        const measurement=normalize(await fitContext(card,sample[name],sample.analysis[name==='clean'?'main':'defense']));
        if(fixture&&!isDeepStrictEqual(fixture,measurement))throw Error('Changed fitted replay for '+id+' '+name);
        if(!fixture){clean();await checkpoint(path,identity,measurement);}
        fixture=measurement;
      }
      fitted[name]=fixture;
    }
    const row=contextRow(sample,fitted);
    rows.push(row);
    if(v.pick||row.issues.length)console.log(json(row).trim());
  }
  clean();
  if(v.pick||v.shard){
    console.log(json({revision,completed:rows.length,verify:!!v.verify,fitted:!!v.fit,summary:'pending'}).trim());
    return;
  }
  const summary=contextSummary(job,rows,!!v.fit);
  const file=join(dir,v.fit?'summary-fit.json':'summary.json');
  try{
    if(!(await limited(file,1024*1024,true)).equals(Buffer.from(json(summary))))throw Error('Changed context summary.');
  }catch(e){
    if(e.code!=='ENOENT'||v.verify)throw e;
    await persist(file,summary);
  }
  const {rows:_,native:__,pending:___,...stats}=summary;
  console.log(json(stats).trim());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

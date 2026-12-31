// New, owner-only receipts for the current checkout. Never updates the
// route ledger, historical captures, a room, the app or a qualification.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {fresh,privateJob,json,limited} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {checkpoint,persist,recover,shardOf} from './routes.mjs';
import {standing} from './routes-input.mjs';
import {digest,forecast,planPlay,playScripts} from './standing-play-plan.mjs';
import {sealPlay,comparePlay} from './standing-play-evidence.mjs';
import {withPlayBrowser} from './standing-play-run.mjs';
import {directionBundle,profile,referenceProfile} from './direction-bundle.mjs';

export function playSummary(job,plan,rows){
  if(rows.length!==plan.cases.length||plan.cases.some((c,i)=>rows[i].key!==c.key||rows[i].host!==c.host||
    rows[i].rows.length!==(c.host==='desk'?1:2)))throw Error('Incomplete standing browser study.');
  const desk=rows.filter(r=>r.host==='desk');
  const harness=rows.filter(r=>r.host==='harness');
  const paired=harness.filter(r=>r.status==='observed'&&r.prefix);
  const observed=[0,1].map(seat=>new Set(paired.filter(r=>r.seat===seat).map(r=>r.move)));
  const both=standing.filter(id=>observed.every(set=>set.has(id)));
  const missing=observed.map(set=>standing.filter(id=>!set.has(id)));
  if(job.arithmetic&&desk.length)throw Error('Isolated directions cannot claim desk results.');
  if(job.book){
    if(desk.length||job.arithmetic||harness.length!==2||harness.some((r,i)=>r.seat!==i||r.book!==job.book||
       r.move!=='combo'))throw Error('Lead Cross requires its own two-role summary.');
    return {...job,kind:'standing-book-summary',observedTrials:paired.length,rows,
      limit:'Optional Lead Cross page only. No ordinary standing, game desk or release credit.'};
  }
  return {...job,kind:job.arithmetic?'standing-direction-summary':'standing-play-summary',standing:standing.length,
    deskObserved:desk.filter(r=>r.status==='observed').length,deskAttempts:desk.length,
    harnessAttempts:harness.length,matchedPairs:paired.length,bothSeats:both.length,
    singlesPairs:paired.filter(r=>!r.local).length,exhibitionPairs:paired.filter(r=>r.local).length,
    ...(plan.scope==='extended'?{additional:plan.cases.filter(c=>c.additional).length,
      pointerAttempts:harness.filter(r=>r.pointer).length,pointerPairs:paired.filter(r=>r.pointer).length}:{}),
    crossEngineFullStateHolds:harness.flatMap(r=>r.rows).filter(r=>r.crossEngine.status==='held').length,
    missing,observedBoth:both,rows,limit:'Desk and deterministic browser results are separate. No physical device, full visibility, latency or release credit.'};
}

async function immutable(file,value,required){
  try{
    if(!(await limited(file,1024*1024,true)).equals(Buffer.from(json(value))))throw Error('Changed standing study.');
  }catch(e){
    if(required||e.code!=='ENOENT')throw e;
    await persist(file,value);
  }
}

export function studyFor({revision,scope,seeds,plan,bundle,book}){
  return {kind:'standing-play',schema:1,revision,node:process.version,plan:digest(plan),scope,seeds,
    rules:39,hz:60,port:4206,graphics:'performance',
    ...(bundle?{schema:2,kind:'standing-direction',arithmetic:bundle.pin,activationAllowed:false}:{}),
    ...(book?{schema:2,kind:'standing-book',book,activationAllowed:false}:{})};
}

export async function examinePlay({card,dir,job,scripts,bundle,collect,clean}){
  const identify=(r,required)=>immutable(join(dir,'engine.json'),{browser:r.browser,renderer:r.graphics.renderer,
    version:r.graphics.version,deviceScaleFactor:r.graphics.dpr},required);
  const plans=card.host==='desk'?[null]:[false,true].map(guard=>forecast(scripts[card.trial],card.beat,guard,bundle));
  const receipts=[];
  for(const [i,p] of plans.entries()){
    const key=digest([job,card,i,p&&digest(p)]),file=join(dir,card.key+'-'+i+'.json');
    let receipt=await recover(file,key);
    if(!receipt){
      if(!collect)throw Error('Missing browser receipt '+card.key+' '+i);
      receipt=JSON.parse(json(sealPlay(await collect(card,p))));
      receipt.observedAt=new Date().toISOString();
      clean();
      await identify(receipt,false);
      await checkpoint(file,key,receipt);
    }else await identify(receipt,true);
    receipts.push(receipt);
  }
  const row=comparePlay(card,receipts,plans);
  if(bundle){
    row.reference=plans.map((p,i)=>{
      const native=forecast(scripts[card.trial],card.beat,!!i);
      return {inputChanged:digest(p.strokes)!==digest(native.strokes),packetChanged:digest(p.tape)!==digest(native.tape),
        stateChanged:digest(p.states)!==digest(native.states),decisionChanged:digest(p.decisions)!==digest(native.decisions)};
    });
    if(row.reference.some(r=>r.inputChanged||r.packetChanged||
      bundle.pin.profile===referenceProfile&&(r.stateChanged||r.decisionChanged)))row.status='held';
  }
  return {card,row,receipts,plans};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},scope:{type:'string'},
    seeds:{type:'string'},pick:{type:'string'},shard:{type:'string'},'plan-only':{type:'boolean'},
    summary:{type:'boolean'},verify:{type:'boolean'},arithmetic:{type:'string'},additional:{type:'boolean'},book:{type:'string'}}});
  if(!!v.out===!!v.resume||v.out&&(v.verify||v.summary)||[v.pick,v.shard,v['plan-only'],v.summary,v.additional].filter(Boolean).length>1||
    v.verify&&v['plan-only']||v.seeds!==undefined&&!/^(0|[1-9]\d{0,2})$/.test(v.seeds))
    throw Error('Use --out DIR or --resume DIR and choose one selector.');
  const root=await realpath('.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  if(root!==await realpath(fileURLToPath(new URL('../../',import.meta.url)))||root!==await realpath(git('rev-parse','--show-toplevel')))
    throw Error('Run the matching checkout from its root.');
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const resume=v.resume&&await privateJob(v.resume);
  const previous=resume&&JSON.parse(await limited(join(resume,'job.json'),1024*1024,true));
  const scope=v.scope??previous?.scope??'smoke';
  const seeds=Number(v.seeds??previous?.seeds??0);
  if(v.additional&&scope!=='extended')throw Error('Additional inputs require the extended schedule.');
  const arithmetic=v.arithmetic??previous?.arithmetic?.profile??'native';
  if(!['native',profile,referenceProfile].includes(arithmetic))
    throw Error('Choose native, direction-v1 or arm-reference-v1.');
  if(scope==='book'&&(!v.book||v.pick||v.shard||arithmetic!=='native'))
    throw Error('Explicitly name the book for its own native run on both seats.');
  const bundle=arithmetic==='native'?null:await directionBundle(arithmetic);
  const plan=planPlay(scope,seeds,v.book),scripts=playScripts(scope,seeds,v.book);
  if(v.book&&plan.cases.length!==2)throw Error('Lead Cross discovery is incomplete.');
  if(bundle)plan.cases=plan.cases.filter(c=>c.host==='harness');
  const job=studyFor({revision,scope,seeds,plan,bundle,book:v.book});
  const shard=v.shard&&shardOf(v.shard);
  const selected=plan.cases.filter((c,i)=>v.additional?c.additional:v.pick?c.key===v.pick||c.move===v.pick:!shard||shard(i));
  if(v.pick&&!selected.length)throw Error('No planned standing attempt for this key.');
  const dir=resume||await fresh(v.out);
  await immutable(join(dir,'job.json'),job,!!resume);
  await immutable(join(dir,'plan.json'),plan,!!v.verify);
  console.log(json({revision,arithmetic,scope,seeds,scheduled:plan.cases.length,selected:selected.length,
    discoveryGaps:plan.missing.map(m=>m.length),stickCases:plan.cases.filter(c=>c.pointer).length}).trim());
  if(v['plan-only'])return;
  const rows=[];
  async function run(collect){
    for(const card of selected){
      const {row}=await examinePlay({card,dir,job,scripts,bundle,collect,clean});
      rows.push(row);
      console.log(json(row).trim());
    }
  }
  if(v.verify||v.summary)await run(null);
  else await withPlayBrowser(run,bundle);
  clean();
  if(v.pick||v.shard||v.additional)return;
  const report=playSummary(job,plan,rows);
  await immutable(join(dir,'summary.json'),report,!!v.verify);
  const {rows:_,observedBoth,missing,...stats}=report;
  console.log(json(missing?{...stats,gaps:missing.map(list=>list.length)}:stats).trim());
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

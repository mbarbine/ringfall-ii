// Offline only. Both adapters forecast independently. If their scheduled
// packets differ, replay BOTH schedules unchanged through every observation.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {assertCandidate} from '../qualification-plan.mjs';
import {json,fresh,save} from '../dockyard/workspace.mjs';
import {compareCentered} from './replay-comparison.mjs';
import {directionBundle} from './direction-bundle.mjs';
import {digest,planPlay,playScripts,forecast} from './standing-play-plan.mjs';
import {policies,tolerance} from './strike-side.mjs';

const fields=['states','decisions','controls'];
const engines=['node','browser'];
const need=(value,why)=>{if(!value)throw Error('Contact comparison: '+why);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function firstChange(a,b){
  const n=Math.min(a.length,b.length);
  for(let i=0;i<n;i++)if(!same(a[i],b[i]))return i+1;
  return a.length===b.length?null:n+1;
}

function expand(rows){
  const ticks=[];
  for(const {tick,count,value} of rows){
    need(tick===ticks.length+1&&Number.isSafeInteger(count)&&count>0&&ticks.length+count<=1024&&
      value&&typeof value==='object','bad schedule');
    for(let j=0;j<count;j++)ticks.push(value);
  }
  need(ticks.length,'empty schedule');
  return ticks;
}

export function schedules(native,isolated){
  need(same(native.options,isolated.options)&&native.local===isolated.local&&native.seat===isolated.seat,
    'different cards');
  const a=expand(native.tape),b=expand(isolated.tape);
  const x=expand(native.strokes),y=expand(isolated.strokes);
  need(a.length===x.length&&a.length===native.ticks&&b.length===y.length&&b.length===isolated.ticks,
    'different input lengths');
  const controls=r=>({ticks:r.ticks,follow:r.follow?.tick??null,sha256:digest(r.tape)});
  const packetChange=firstChange(a.map(r=>r.packet),b.map(r=>r.packet));
  return {firstInput:firstChange(x,y),firstRaw:firstChange(a.map(r=>r.raw),b.map(r=>r.raw)),
    firstPacket:packetChange,native:controls(native),isolated:controls(isolated)};
}

function firstByField(a,b){
  return Object.fromEntries(fields.map(k=>[k,firstChange(a[k],b[k])]));
}
const witness=({tick,zone,move,side,projection,centered,chosen,wear})=>
  ({tick,zone,move,side,projection,centered,chosen,wear});
function changedSide(a,b){
  for(let j=0;j<Math.min(a.length,b.length);j++){
    const x=a[j],y=b[j];
    if(x.tick!==y.tick||x.zone!==y.zone||x.move!==y.move)return null;
    if(x.chosen!==y.chosen&&x.zone!=='leg'&&x.centered&&y.centered)
      return {native:witness(x),isolated:witness(y)};
  }
  return null;
}

export function observeRecording(record,source,measured,detail=false){
  need(['native','isolated','common'].includes(source),'missing schedule owner');
  const base=measured['native/current'],iso=measured['angle/current'];
  const checks=source==='common'?[base,iso]:[source==='native'?base:iso];
  for(const g of checks){
    const original=g===base?record.native:record.isolated;
    need(same(g.node.states,original.states)&&same(g.node.decisions,original.decisions),
      'unmodified forecast changed');
  }
  const scheduled=source==='isolated'?record.isolated:record.native;
  const out={source,ticks:scheduled.ticks,packetSha256:digest(scheduled.tape.map(r=>[r.tick,r.count,r.value.packet])),
    firstSide:changedSide(base.node.contacts,iso.node.contacts),observations:{}};
  for(const policy of policies)for(const direction of ['native','angle']){
    const mode=direction+'/'+policy,value=measured[mode];
    const changes={};
    for(const engine of engines){
      const run=value[engine];
      for(const field of fields)need(run[field].length===out.ticks&&run[field].every(h=>/^[a-f0-9]{64}$/.test(h)),
        'missing tick');
      const control=measured[direction+'/current'][engine];
      changes[engine]={history:digest(fields.map(k=>run[k])),fromNative:firstByField(base[engine],run),
        fromCurrent:firstByField(control,run),centered:run.contacts.filter(v=>v.centered).length,
        reweighted:run.contacts.filter(v=>v.wear!==v.original).length,
        ...(detail?{contacts:run.contacts,changes:run.changes}:{})};
    }
    out.observations[mode]={engines:firstByField(value.node,value.browser),...changes};
  }
  return out;
}

export function summarizeStudy(rows,modes){
  const results=rows.flatMap(r=>r.recordings);
  const count=(data,key)=>data.filter(r=>r[key]!==null).length;
  const totals=data=>Object.fromEntries(fields.map(f=>[f,count(data,f)]));
  return {branches:rows.length,recordings:results.length,ticks:results.reduce((n,r)=>n+r.ticks,0),
    inputs:count(rows,'firstInput'),packets:count(rows,'firstPacket'),
    firstSideFound:results.filter(r=>r.firstSide).length,
    modes:Object.fromEntries(modes.map(mode=>{
      const all=results.map(r=>r.observations[mode]);
      return [mode,{engines:totals(all.map(v=>v.engines)),...Object.fromEntries(engines.map(e=>[e,{
        fromNative:totals(all.map(v=>v[e].fromNative)),fromCurrent:totals(all.map(v=>v[e].fromCurrent)),
        reweighted:all.reduce((n,r)=>n+r[e].reweighted,0)
      }]))}];
    }))};
}

export async function runCenterStudy({scope='smoke',out,pick}){
  need(['smoke','direct','extended'].includes(scope)&&out,'choose scope and a new output directory');
  const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
  need(root===await realpath('.'),'use the project root');
  const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd:root,encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD'),clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),
    git('status','--porcelain','--untracked-files=all','--ignore-submodules=none'));
  clean();
  const seeds=scope==='extended'?256:0;
  const plan=planPlay(scope,seeds),scripts=playScripts(scope,seeds),bundle=await directionBundle();
  const cards=plan.cases.filter(c=>c.host==='harness'&&(!pick||c.key===pick||c.move===pick));
  need(cards.length,'no matching legal cards');
  const target=await fresh(out);
  return compareCentered(root,async({browser,run,modes,pin,modules})=>{
    const rows=[];
    for(const card of cards)for(const guard of [false,true]){
      const s=scripts[card.trial];
      const pair={native:forecast(s,card.beat,guard),isolated:forecast(s,card.beat,guard,bundle)};
      const comparison=schedules(pair.native,pair.isolated);
      const recordings=[];
      const sources=comparison.firstPacket===null?['common']:['native','isolated'];
      for(const source of sources){
        const {options,local,tape}=source==='isolated'?pair.isolated:pair.native;
        const before=digest([options,local,tape]);
        const measured=await run({options,local,tape});
        need(before===digest([options,local,tape]),'mutated command recording');
        recordings.push(observeRecording(pair,source,measured,!!pick||sources.length>1));
      }
      rows.push({key:card.key,move:card.move,seat:card.seat,guard,...comparison,recordings});
      if(rows.length%50===0)console.log('Compared',rows.length,'branches');
    }
    clean();
    need(rows.length===2*cards.length,'missing card');
    const summary=summarizeStudy(rows,modes);
    const report={schema:1,kind:'private-centerline-study',revision,activationAllowed:false,
      node:process.version,browser,scope,seeds,pick:pick??null,tolerance,modes,schedule:digest(plan),
      pin,modules,isolated:bundle.pin,summary,rows};
    const sha256=digest(report);
    await save(join(target,'centerline.json'),json({report,sha256}));
    return {revision,sha256,summary};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({options:{scope:{type:'string'},out:{type:'string'},pick:{type:'string'}}});
  console.log(json(await runCenterStudy(values)).trim());
}

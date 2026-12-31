// Offline comparison only. It cannot issue an ordinary receipt, change a
// saved state, select a different opening or publish the candidate.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs,isDeepStrictEqual as same} from 'node:util';
import {assertCandidate} from '../qualification-plan.mjs';
import {fresh,privateJob,limited,save,json} from '../dockyard/workspace.mjs';
import {digest} from './standing-play-plan.mjs';
import {gripBundle} from './grip-overflow-bundle.mjs';
import {queueProfile} from './queue-profile.mjs';
import {contextIds} from './routes-context-cards.mjs';
import {planContextPair} from './context-play-job.mjs';
import {compareForecast} from './context-play-plan.mjs';
import {comparePressure} from './context-pressure.mjs';

const commands=new Map([['clinching_knee','kung'],['tie_headbutt','headbutt'],['collar_slap','smack']]);
const ensure=(ok,message)=>{if(!ok)throw Error('Overflow comparison: '+message);};
const summary=r=>({status:r.status,reason:r.reason,at:r.at,through:r.through,same:r.same,
  difference:r.difference,fields:r.fields,originalInstance:r.originalInstance});

export function judgeOverflow(id,seat,base,candidate){
  const a=base.result,b=candidate.result;
  ensure([0,1].includes(seat)&&[a,b].every(r=>r.id===id&&r.seat===seat),'mixed trial');
  const changed=candidate.trace.filter((e,i)=>e.state!==base.trace[i]?.state);
  const sameClock=base.trace.length===candidate.trace.length&&base.trace.length>0&&
    base.trace.every((e,i)=>e.tick===a.start+i+1&&e.tick===candidate.trace[i].tick);
  const intact=sameClock&&same(a.burst,b.burst)&&a.at===b.at&&a.pressId===b.pressId&&
    a.reason===b.reason&&a.start===b.start&&a.instance===b.instance&&a.through===b.through&&
    a.originalInstance===b.originalInstance&&a.settled===b.settled&&same(a.edge,b.edge)&&
    same(a.end,b.end)&&base.trace.every((e,i)=>e.omitted===candidate.trace[i].omitted&&
      e.withoutGuard===candidate.trace[i].withoutGuard);
  let status='regression';
  if(intact&&same(base,candidate))status=a.status==='observed'?'unchanged':'held';
  else if(intact&&commands.has(id)&&a.edge.act===commands.get(id)&&!a.edge.guard&&
    a.reason==='queue-full'&&a.refused&&b.refused&&a.originalInstance&&a.status==='held'&&b.status==='observed'&&
    a.difference===a.at&&a.lastDifference===a.at&&same(a.fields,['players.'+seat+'.guardHeld'])&&
    b.same&&b.observed===b.control&&a.control===b.control&&!b.difference&&b.settled&&
    changed.length===1&&changed[0].tick===a.at&&changed[0].guard===false&&
    base.trace.find(e=>e.tick===a.at)?.guard===true)status='corrected';
  return {status,changed:changed.map(e=>e.tick),ticks:base.trace.length,
    original:summary(a),candidate:summary(b),originalSha256:digest(base),candidateSha256:digest(candidate)};
}

export function evaluateOverflow(id,seat,engine){
  ensure(engine.policy===queueProfile,'wrong profile');
  const {held,sample,plans}=planContextPair(id,seat,true);
  if(held)return {id,seat,status:'excluded',held};
  const checks=plans.map(p=>({reply:p.reply,ticks:p.next,commands:digest(p.tape),states:digest(p.states),
    ...compareForecast(p,engine)}));
  const trial=judgeOverflow(id,seat,comparePressure(sample,plans[0]),comparePressure(sample,plans[0],engine));
  const failed=checks.some(r=>!r.origin||r.command!=null||r.state!=null||r.decision!=null);
  return {id,seat,checks,...trial,...(failed?{status:'regression'}:{})};
}

export function overflowSummary(revision,pin,rows){
  ensure(pin.policy===queueProfile&&rows.length===contextIds.length*2&&
    rows.every((r,i)=>r.id===contextIds[Math.floor(i/2)]&&r.seat===i%2&&
      ['excluded','held','corrected','unchanged','regression'].includes(r.status)),'incomplete inventory');
  const count=status=>rows.filter(r=>r.status===status).length;
  const checks=rows.flatMap(r=>r.checks??[]);
  return {schema:1,kind:'grip-overflow-comparison',revision,node:process.version,pin,baseRules:39,hz:60,
    branches:checks.length,ordinaryTicks:checks.reduce((n,c)=>n+c.ticks,0),
    pressureTicks:rows.reduce((n,c)=>n+(c.ticks??0),0),
    excluded:count('excluded'),unchanged:count('unchanged'),corrected:count('corrected'),
    regressions:count('regression'),held:count('held'),activationAllowed:false,recordingCompatible:false,
    releaseAuthorized:false,rows};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},verify:{type:'string'}}});
  ensure(!!v.out!==!!v.verify,'choose a new output or a directory to verify');
  const cwd=await realpath('.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  ensure(cwd===await realpath(fileURLToPath(new URL('../../',import.meta.url)))&&
    cwd===await realpath(git('rev-parse','--show-toplevel')),'use matching checkout');
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const dir=v.verify?await privateJob(v.verify):await fresh(v.out);
  const {engine,pin}=await gripBundle(),rows=[];
  for(const id of contextIds)for(const seat of [0,1]){
    rows.push(evaluateOverflow(id,seat,engine));
    if(rows.length%50===0)console.log('Compared',rows.length,'seats');
  }
  const report=overflowSummary(revision,pin,rows);
  const path=join(dir,'comparison.json'),bytes=Buffer.from(json(report));
  ensure(bytes.length<=1024*1024,'report exceeds limit');
  clean();
  if(v.verify)ensure(bytes.equals(await limited(path,1024*1024,true)),'changed comparison');
  else await save(path,bytes);
  const {rows:_,...totals}=report;
  console.log(json(totals).trim());
  if(report.regressions||report.held)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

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
import {whipProfile} from './whip-profile.mjs';
import {outboundStudy,outboundPatterns} from './whip-queue-study.mjs';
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

// A refusal on a different action cannot qualify the original whip.
// The early refusal has a different duration. Compare its entire recovery
// with the omission and independently repeat the original 55-tick burst.
function judgeWhip(sample,plan,base,candidate,engine){
  const a=base.result,b=candidate.result;
  const series=outboundStudy(sample,plan,engine);
  const allowed=['inputReceipts','inputReceiptSeq','inputFeedback','pressSerial','lastInputPressId'];
  const ok=a.status==='held'&&a.reason==='busy'&&a.at===a.start+13&&a.refused&&!a.originalInstance&&
    a.settled&&a.same&&!a.difference&&a.end.same&&a.through===a.start+55&&
    a.start===b.start&&a.instance===b.instance&&same(a.edge,b.edge)&&b.seat===a.seat&&
    b.status==='observed'&&b.reason==='target-changed'&&b.refused&&b.burst.length===1&&
    b.at===a.start+1&&b.through===a.start+12&&b.originalInstance&&b.settled&&
    b.same&&!b.difference&&b.end.same&&same(b.omitted,allowed)&&same(b.end.omitted,allowed)&&
    candidate.trace.length===12&&base.trace.length===55&&
    candidate.trace.every((r,i)=>r.tick===a.start+1+i)&&
    !series.failed&&series.canceled>0;
  return {status:ok?'immediate':'regression',ticks:base.trace.length,candidateTicks:candidate.trace.length,
    original:summary(a),candidate:summary(b),originalSha256:digest(base),candidateSha256:digest(candidate),series};
}

export function evaluateOverflow(id,seat,engine){
  ensure([queueProfile,whipProfile].includes(engine.policy),'wrong profile');
  const {held,sample,plans}=planContextPair(id,seat,true);
  if(held)return {id,seat,status:'excluded',held};
  const checks=plans.map(p=>({reply:p.reply,ticks:p.next,commands:digest(p.tape),states:digest(p.states),
    ...compareForecast(p,engine)}));
  const baseline=comparePressure(sample,plans[0]),proposed=comparePressure(sample,plans[0],engine);
  const trial=id==='whip'&&engine.policy===whipProfile?
    judgeWhip(sample,plans[0],baseline,proposed,engine):judgeOverflow(id,seat,baseline,proposed);
  const failed=checks.some(r=>!r.origin||r.command!=null||r.state!=null||r.decision!=null);
  return {id,seat,checks,...trial,...(failed?{status:'regression'}:{})};
}

export function overflowSummary(revision,pin,rows){
  const paired=pin.policy===whipProfile;
  ensure((pin.policy===queueProfile||paired&&/^[a-f0-9]{64}$/.test(pin.simulation))&&rows.length===contextIds.length*2&&
    rows.every((r,i)=>r.id===contextIds[Math.floor(i/2)]&&r.seat===i%2&&
      (paired&&r.id==='whip'?['immediate','regression']:
        ['excluded','held','corrected','unchanged','regression']).includes(r.status)),'incomplete inventory');
  const ropes=rows.filter(r=>r.id==='whip');
  if(paired)ensure(ropes.length===2&&ropes.every(r=>r.series&&same(r.series.rows.map(t=>t.presses),outboundPatterns())&&
    (r.status==='regression'||!r.series.failed&&r.series.rows.every(t=>!t.firstFault&&t.ticks===55&&same(t.issued,t.canceled)))),'incomplete rope series');
  const count=status=>rows.filter(r=>r.status===status).length;
  const checks=rows.flatMap(r=>r.checks??[]);
  return {schema:1,kind:'grip-overflow-comparison',revision,node:process.version,pin,baseRules:39,hz:60,
    branches:checks.length,ordinaryTicks:checks.reduce((n,c)=>n+c.ticks,0),
    pressureTicks:rows.reduce((n,c)=>n+(c.ticks??0),0),
    ...(paired?{immediate:count('immediate'),candidatePressureTicks:rows.reduce((n,c)=>n+(c.candidateTicks??c.ticks??0),0),
      patterns:ropes.reduce((n,r)=>n+r.series.rows.length,0),patternTicks:ropes.reduce((n,r)=>n+r.series.ticks,0),
      avoidedCancellations:ropes.reduce((n,r)=>n+(r.status==='immediate'?r.series.canceled:0),0)}:{}),
    excluded:count('excluded'),unchanged:count('unchanged'),corrected:count('corrected'),
    regressions:count('regression'),held:count('held'),activationAllowed:false,recordingCompatible:false,
    releaseAuthorized:false,rows};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},verify:{type:'string'},whip:{type:'boolean'}}});
  ensure(!!v.out!==!!v.verify,'choose a new output or a directory to verify');
  const cwd=await realpath('.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  ensure(cwd===await realpath(fileURLToPath(new URL('../../',import.meta.url)))&&
    cwd===await realpath(git('rev-parse','--show-toplevel')),'use matching checkout');
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const dir=v.verify?await privateJob(v.verify):await fresh(v.out);
  const {engine,pin}=await gripBundle(v.whip?whipProfile:queueProfile),rows=[];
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

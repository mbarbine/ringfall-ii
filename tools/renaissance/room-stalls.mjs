// Correlate observations only after both local private jobs stop. The test's
// 5 s fail limit remains independent of the finer-grained inspection window.
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {limited,privateJob,hash} from '../dockyard/workspace.mjs';
import {compareDispatch} from './room-dispatch.mjs';
import {gapMs} from './room-cadence.mjs';

const natural=n=>Number.isSafeInteger(n)&&n>=0;
const max=values=>Math.max(0,...values);
const first=xs=>xs[0],last=xs=>xs.at(-1);
const within=(a,b,d)=>Math.abs(a-b)<=d;
const delta=(a,b)=>Math.round((a-b)*10)/10;
function required(ok,message){if(!ok)throw Error(message);}
function stalls(client,seat){
  const {samples:s,transport:t}=client;
  required(Array.isArray(s)&&s.length>=2&&s.length<=2000&&s.every((x,i)=>
    x.seat===seat&&[x.tick,x.wall,x.frames,x.advances,x.wireTick].every(natural)&&
    x.service&&Number.isFinite(x.maxGapMs)&&x.maxGapMs>=0&&
    (!i||x.wall>=s[i-1].wall&&x.frames>=s[i-1].frames&&x.tick>=s[i-1].tick&&
      x.advances>=s[i-1].advances&&x.wireTick>=s[i-1].wireTick)),
    'Missing monotone browser observations');
  required(t?.total>0&&t.reversals===0&&t.omitted===0&&Array.isArray(t.gaps)&&
    t.gaps.length===t.delayed&&t.gaps.length<=128&&Number.isFinite(t.maximum)&&
    t.gaps.every(g=>[g.ms,g.at,g.from,g.to].every(natural)&&g.ms>=gapMs&&g.from<=g.to),
    'Incomplete socket timing');
  return t.gaps.map(g=>{
    // Count only pairs of complete browser samples inside the socket gap.
    const inside=s.filter(x=>x.wall>g.at-g.ms&&x.wall<g.at);
    const a=first(inside),b=last(inside);
    const observed=inside.length>1?{spanMs:b.wall-a.wall,frames:b.frames-a.frames,
      poseTicks:b.advances-a.advances,wireTicks:b.wireTick-a.wireTick,
      displayedTicks:b.tick-a.tick}:null;
    return {priorTick:g.from,nextTick:g.to,wall:g.at,gapMs:g.ms,observed};
  });
}
// The scheduler can wake without generating a successor. Only count a
// confirmed hand-off if the prior *observed* next bout is now current and
// one seed advanced. Never infer uninterrupted play between browser probes.
function broadcastDuringMatch(run,worker,shows){
  const fields=['at','start','end','sequence','current','next','failures'];
  required(Array.isArray(shows)&&shows.length>0&&shows.length<=128&&shows.every((s,i)=>
    s&&Object.keys(s).length===fields.length&&fields.every(k=>natural(s[k]))&&
    s.start>0&&s.start<=s.end&&s.end<=s.at&&s.failures<=6&&
    (!s.next||s.current<s.next)&&(s.failures||s.current&&s.next)&&
    (!i||s.start>=shows[i-1].end&&s.sequence>=shows[i-1].sequence)),
    'Expected bounded, ordered local booking observations');
  const begin=Math.max(...run.clients.map(c=>first(c.samples).wall));
  const end=Math.min(...run.clients.map(c=>last(c.samples).wall));
  const inside=[],overlaps=(start,finish,at,dt)=>at>start&&at-dt<finish;
  for(const [i,s] of shows.entries()){
    if(s.start<begin||s.end>end)continue;
    const prev=shows[i-1];
    const confirmed=Boolean(prev&&!prev.failures&&!s.failures&&s.sequence===prev.sequence+1&&
      s.current===prev.next&&s.start<=s.current&&s.end<s.next);
    const clients=run.clients.map(({samples,transport},seat)=>{
      const rows=samples.filter(x=>x.wall>s.start&&x.wall<s.end);
      const a=first(rows),b=last(rows);
      const progress=rows.length<2||a.wall===b.wall?null:{
        spanMs:b.wall-a.wall,frames:b.frames-a.frames,poseSteps:b.advances-a.advances,
        wireTicks:b.wireTick-a.wireTick,displayedTicks:b.tick-a.tick};
      return {seat,samples:rows.length,progress,
        delayedPackets:transport.gaps.filter(g=>overlaps(s.start,s.end,g.at,g.ms)).length};
    });
    const lateCallbacks=worker.filter(w=>Math.max(w.dt,w.micros/1000)>=gapMs&&
      overlaps(s.start,s.end,w.wall,w.dt)).length;
    const bothAdvanced=clients.every(({progress:p})=>p&&p.frames>0&&p.poseSteps>0&&
      p.wireTicks>0&&p.displayedTicks>0);
    inside.push({sequence:s.sequence,confirmed,failed:s.failures>0,durationMs:s.end-s.start,
      lateCallbacks,bothAdvanced,clients});
  }
  return {alarms:shows.length,contained:inside.length,confirmed:inside.filter(s=>s.confirmed).length,
    progressOnBoth:inside.filter(s=>s.confirmed&&s.bothAdvanced).length,inside};
}
export function correlate(run,trace,shows=undefined){
  required(run?.kind==='renaissance-brawl'&&run.schema===1&&run.authorityHz===60&&
    /^[a-f0-9]{40}$/.test(run.revision)&&run.clients?.length===2,'Expected one private Brawl');
  required(Array.isArray(trace)&&trace.length>=2&&trace.length<2048&&trace.every(r=>
    ['host','worker'].includes(r.kind)&&natural(r.at)&&natural(r.dt)),'Missing bounded timer data');
  const host=trace.filter(r=>r.kind==='host'),worker=trace.filter(r=>r.kind==='worker');
  required(host.length&&worker.length&&worker.every((r,i)=>r.sequence===i+1&&
    [r.wall,r.tick,r.micros,r.absent].every(natural)&&r.absent<=2&&r.clockBack===0&&
    (!i||r.wall>=worker[i-1].wall&&r.tick>=worker[i-1].tick)),'Timer discontinuity');
  const seats=run.clients.map(stalls);
  const a=run.clients[0].samples,b=run.clients[1].samples;
  const begin=Math.min(first(a).wall,first(b).wall),end=Math.max(last(a).wall,last(b).wall);
  required(begin<=end&&end-begin<900_000&&
    first(host).at<=begin+6000&&last(host).at>=end-6000&&
    first(worker).wall<=begin+6000&&last(worker).wall>=end-6000&&
    within(first(worker).tick,first(a).wireTick,480)&&within(last(worker).tick,last(a).wireTick,480),
    'Jobs do not share the observed match window');
  const jointStart=Math.max(first(a).wall,first(b).wall),jointEnd=Math.min(last(a).wall,last(b).wall);
  required(jointEnd>jointStart,'Seats have no shared observation window');
  const sharedWindow={
    spanMs:jointEnd-jointStart,
    clients:seats.map((rows,i)=>{
      // Raw maximum includes loading. Only a complete delayed interval
      // inside the joint window certifies its full active duration.
      const contained=rows.filter(g=>g.wall-g.gapMs>=jointStart&&g.wall<=jointEnd);
      const outside=rows.filter(g=>g.wall<=jointStart||g.wall-g.gapMs>=jointEnd);
      const samples=run.clients[i].samples.filter(x=>x.wall>=jointStart&&x.wall<=jointEnd);
      const start=first(samples),finish=last(samples);
      return {seat:i,contained:contained.length,outside:outside.length,
        straddling:rows.length-contained.length-outside.length,
        maxContainedDelayMs:contained.length?max(contained.map(g=>g.gapMs)):null,
        sampled:samples.length>1&&finish.wall>start.wall?{
          spanMs:finish.wall-start.wall,frames:finish.frames-start.frames,
          wireTicks:finish.wireTick-start.wireTick,displayedTicks:finish.tick-start.tick}:null};
    })};
  const callbacks=worker.filter(r=>r.wall>=begin&&r.wall<=end+250&&
    Math.max(r.dt,r.micros/1000)>=gapMs);
  const matched=new Set();
  const timers=callbacks.map(r=>{
    // The pulse comes just before the room steps. Its last transmitted tick
    // is one of the previous four. Never assign a gap to two callbacks.
    const delivery=seats.map(rows=>{
      const hit=rows.find(g=>!matched.has(g)&&r.tick>=g.priorTick&&r.tick-g.priorTick<4&&
        g.nextTick>r.tick&&g.wall>=r.wall-20&&g.wall<=r.wall+500&&
        g.wall-g.gapMs<=r.wall-r.dt+100);
      if(!hit)return null;
      matched.add(hit);
      return {priorTick:hit.priorTick,nextTick:hit.nextTick,wireGapMs:hit.gapMs,
        callbackToReceiptMs:delta(hit.wall,r.wall),observed:hit.observed};
    });
    return {tick:r.tick,workerMs:r.micros/1000,workerWallMs:r.dt,absent:r.absent,
      hostDelayed:host.some(h=>h.dt>=gapMs&&h.at>=r.wall-r.dt&&h.at-h.dt<=r.wall),
      delivery};
  });
  return {kind:'room-timing-study',schema:1,revision:run.revision,thresholdMs:gapMs,
    passedOriginalTest:run.passed===true,durationMs:end-begin,sharedWindow,hostPeakMs:max(host.map(h=>h.dt)),
    observedWorkerPauses:timers.length,bothSeats:timers.filter(t=>t.delivery.every(Boolean)).length,
    timers,clients:seats.map((gaps,i)=>({seat:i,maxWireMs:run.clients[i].transport.maximum,
      maxGapMs:max(run.clients[i].samples.map(s=>s.maxGapMs)),unmatched:gaps.filter(g=>!matched.has(g))})),
    ...(shows===undefined?{}:{broadcast:broadcastDuringMatch(run,worker,shows)}),
    scope:'Local timer-to-delivery correlation. No attribution to a particular production service, machine or player.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values:v}=parseArgs({options:{run:{type:'string'},timers:{type:'string'},shows:{type:'boolean'},dispatch:{type:'boolean'}}});
  if(!v.run||!v.timers)throw Error('Use --run PRIVATE_MATCH_JOB --timers PRIVATE_TIMER_JOB [--shows] [--dispatch]');
  const data=await limited(join(await privateJob(v.run),'brawl.json'),8*1024*1024,true);
  const trace=await limited(join(await privateJob(v.timers),'clock.ndjson'),512*1024,true);
  const events=v.shows?await limited(join(await privateJob(v.timers),'shows.ndjson'),64*1024,true):null;
  const dispatch=v.dispatch?await limited(join(await privateJob(v.timers),'dispatch.ndjson'),1024*1024,true):null;
  const lines=bytes=>bytes.toString().trim().split('\n').map(row=>JSON.parse(row));
  const run=JSON.parse(data),result=correlate(run,lines(trace),events?lines(events):undefined);
  if(dispatch){
    result.dispatch=compareDispatch(run,lines(dispatch));
    result.dispatchSha256=hash(dispatch);
  }
  console.log(JSON.stringify({...result,matchSha256:hash(data),timersSha256:hash(trace),
    ...(events?{showsSha256:hash(events)}:{})},null,2));
}

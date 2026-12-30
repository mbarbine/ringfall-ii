// Local browser qualification only. Observe one real key at a time through
// recovery. A rolling percentile, a held key or a second read of the same
// receipt must not add another observation to the population.
import contract from '../../docs/evidence/stabilization-batch-contract.json' with {type:'json'};

const check=contract.batches.find(b=>b.id==='F01').checks.find(c=>c.id==='input-latency');
const channels=['frame','input','authority','render'];
const index=n=>Number.isSafeInteger(n)&&n>=0;
const ms=n=>Number.isFinite(n)&&n>=0;
const p95=values=>{
  const sorted=values.filter(ms).sort((a,b)=>a-b);
  return sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:null;
};
export const latencyTarget=120;
const maxPresses=360;
const stallMs=5000;

export function createLatencyLedger(hz,dt){
  const rows=[],issues=new Set(),gaps=new Set(),cards=new Set(),identities=new Set(),actions=new Set();
  let card,latest,requested,seen,previous,finished=false;
  function checkClocks(){
    if(!card)return;
    for(const name of channels)if(!seen.has(name))issues.add('missing-'+name+'-heartbeat');
  }
  function beginCard(){
    checkClocks();
    card={number:cards.size+1,id:null};
    previous=latest=null;requested=0;seen=new Set();
  }
  function request(act){
    if(!card||finished||!['punch','kick'].includes(act)||latest&&!latest.settled)
      throw Error('Expected one settled keyboard press at a time.');
    if(rows.length>=maxPresses)throw Error('Exceeded the responsiveness press budget.');
    latest={act,sequence:++requested,cardNumber:card.number};
    rows.push(latest);
  }
  function observe(state,trace,now){
    if(finished||!latest)throw Error('No pending responsiveness observation.');
    const {tick,frames,phase,pace,channels:beats}=state;
    if(!ms(now)||!index(tick)||!index(frames)||pace!=='1×'||state.mode!=='singles'||
       !state.visible||state.losses!==0||!['live','result'].includes(phase)||phase==='live'&&!state.active)
      issues.add('invalid-playback');
    if(previous){
      if(now<previous.now||tick<previous.tick||frames<previous.frames)issues.add('clock-regression');
      if(now-previous.now>=stallMs)gaps.add(card.number+'-observer');
    }
    for(const name of channels){
      const c=beats?.[name],p=previous?.beats?.[name];
      const progress=name==='authority'||name==='render';
      if(!index(c?.samples)||!ms(c.maxGapMs)||progress&&(!index(c.advances)||!ms(c.maxProgressGapMs))){
        issues.add('malformed-'+name+'-heartbeat');continue;
      }
      if(p&&(c.samples<p.samples||progress&&c.advances<p.advances))issues.add('clock-regression');
      if(c.samples>0&&(!progress||c.advances>0))seen.add(name);
      if(c.maxGapMs>=stallMs||progress&&c.maxProgressGapMs>=stallMs)gaps.add(card.number+'-'+name);
    }
    previous={now,tick,frames,beats};
    if(!index(trace?.card)||trace.seat!==0||trace.room!==false||trace.lastTick!==tick||
       !index(trace.total)||trace.total>requested||trace.total<requested-1){
      issues.add('invalid-trace');return;
    }
    if(card.id===null){
      if(cards.has(trace.card))issues.add('reused-card');
      card.id=trace.card;cards.add(trace.card);
    }
    if(trace.card!==card.id)issues.add('unexpected-card');
    // total includes evictions from the bounded browser projection. A press
    // still in flight cannot borrow a previous press's decision or pose.
    if(trace.total<requested){
      if(latest.captured)issues.add('trace-regression');
      return;
    }
    const row=trace.last,input=row?.input;
    if(row?.card!==card.id||row.seat!==0||!index(row.pressId)||input?.device!=='keyboard'||
       input.act!==latest.act||!ms(input.atMs)||!index(input.tick)){
      issues.add('wrong-capture');return;
    }
    const id=card.id+'/'+row.pressId;
    if(!latest.captured){
      if(identities.has(id)){issues.add('duplicate-press');return;}
      identities.add(id);
      Object.assign(latest,{captured:true,card:card.id,pressId:row.pressId,
        capturedAtMs:input.atMs,capturedTick:input.tick,ready:input.mode==='ready'});
    }else if(latest.pressId!==row.pressId||latest.capturedAtMs!==input.atMs){
      issues.add('changed-capture');return;
    }
    const {decision,start,presentation}=row;
    latest.dispatched=!!input.dispatched;
    if(input.dispatched)latest.translated=input.dispatched.act!==input.act;
    latest.queued||=!!(row.queued||input.reserved||input.status==='queued'||start?.queueTicks>0);
    const status=decision?.status??(['rejected','expired','canceled'].includes(input.status)?input.status:null);
    if(latest.status&&latest.status!==status){issues.add('changed-decision');return;}
    if(!status)return;
    latest.status=status;
    if(status!=='started'||decision.effect){
      latest.settled=true;
      if(decision?.effect)latest.adjustment=true;
      else if(!['rejected','expired','canceled'].includes(status))issues.add('unknown-decision');
      return;
    }
    if(!index(start?.instance)||!index(start.tick)||!index(start.queueTicks)||
       start.tick!==decision.tick||start.tick<input.tick||start.tick>tick||
       !input.dispatched||!ms(start.atMs)||start.atMs<input.atMs||
       start.observedLatencyMs!==start.atMs-input.atMs||
       latest.instance!=null&&(latest.instance!==start.instance||latest.startedAtMs!==start.atMs)){
      issues.add('invalid-start');return;
    }
    const eligible=latest.ready&&start.mode==='attack'&&!latest.translated&&!latest.queued&&start.queueTicks===0;
    if(eligible&&!latest.eligible){
      const action=card.id+'/'+start.instance;
      if(actions.has(action))issues.add('duplicate-action');
      actions.add(action);
    }
    if(latest.eligible&&!eligible)issues.add('changed-eligibility');
    latest.instance=start.instance;latest.startTick=start.tick;latest.startedAtMs=start.atMs;
    latest.move=start.move??null;
    latest.queueTicks=start.queueTicks;
    latest.eligible=eligible;
    latest.latencyMs=start.observedLatencyMs;
    if(presentation){
      if(!ms(presentation.atMs)||presentation.atMs<start.atMs||!index(presentation.frames)||!presentation.frames||
         !ms(presentation.motionM)||presentation.tick<start.tick||presentation.tick>tick||
         !ms(presentation.tick)||latest.submittedAtMs!=null&&latest.submittedAtMs!==presentation.atMs)
        issues.add('invalid-submission');
      else Object.assign(latest,{submittedAtMs:presentation.atMs,frames:presentation.frames,
        motionM:presentation.motionM});
    }else if(latest.submittedAtMs!=null)issues.add('lost-submission');
    latest.settled=!!row.end;
    if(row.end){
      latest.endTick=row.end.tick;latest.endMode=row.end.mode??null;
      const stop=row.end.interruption;
      if(stop){
        if(!row.end.exact||!['stun','down'].includes(row.end.mode)||stop.tick!==row.end.tick||
           !index(stop.tick)||stop.tick<start.tick||stop.tick>tick||stop.attacker!==1||
           !index(stop.event)||row.results?.length)issues.add('invalid-interruption');
        else latest.interruption={tick:stop.tick,move:stop.move,event:stop.event};
      }
    }
  }
  function report(){
    checkClocks();finished=true;
    const eligible=rows.filter(r=>r.eligible),submitted=eligible.filter(r=>ms(r.submittedAtMs));
    const count=fn=>rows.filter(fn).length;
    const counts={attempted:rows.length,captured:count(r=>r.captured),started:count(r=>r.status==='started'),
      queued:count(r=>r.queued),rejected:count(r=>r.status==='rejected'),canceled:count(r=>r.status==='canceled'),
      expired:count(r=>r.status==='expired'),adjustments:count(r=>r.adjustment),
      translated:count(r=>r.translated),notReady:count(r=>r.captured&&!r.ready),
      missingCaptures:count(r=>!r.captured),missingDecisions:count(r=>r.captured&&!r.status),
      missingDispatches:count(r=>r.captured&&!r.dispatched),missingRecoveries:count(r=>r.status==='started'&&!r.settled),
      eligiblePunches:eligible.filter(r=>r.act==='punch').length,eligibleKicks:eligible.filter(r=>r.act==='kick').length,
      eligibleSubmissions:submitted.length,
      interruptedStarts:eligible.filter(r=>r.interruption).length,
      nextTickInterruptions:eligible.filter(r=>r.interruption?.tick===r.startTick+1).length,
      missingSubmissions:eligible.length-submitted.length,clockGaps:gaps.size,
      missingMotion:submitted.filter(r=>r.frames<2||r.motionM<=.001).length};
    // Never drop a slow start just because its presentation is missing.
    const metrics={fixedStepHz:hz,eligiblePressSamples:eligible.length,
      eligiblePressToStartP95Ms:p95(eligible.map(r=>r.latencyMs))};
    if(!ms(dt)||dt!==1/hz)issues.add('fixed-step-mismatch');
    for(const {name,operator,value} of check.metrics){
      const n=metrics[name];
      if(!ms(n)||!(operator==='eq'?n===value:operator==='lte'?n<=value:operator==='gte'&&n>=value))
        issues.add('F01-'+name);
    }
    if(counts.missingCaptures||counts.missingDecisions)issues.add('unaccounted-press');
    if(counts.missingRecoveries)issues.add('missing-recovery');
    if(counts.missingSubmissions)issues.add('missing-submission');
    if(gaps.size)issues.add('clock-gap');
    return {passed:!issues.size,issues:[...issues],counts,metrics,
      eligiblePressToSubmissionP95Ms:p95(submitted.map(r=>r.submittedAtMs-r.capturedAtMs)),
      startToSubmissionP95Ms:p95(submitted.map(r=>r.submittedAtMs-r.startedAtMs)),
      clockGaps:[...gaps],rows:structuredClone(rows)};
  }
  return {beginCard,request,observe,report,timeout(){if(card)gaps.add(card.number+'-observer');},
    get fault(){return issues.size>0||gaps.size>0;},
    get settled(){return !!latest?.settled;},
    get complete(){return !!latest?.settled&&rows.filter(r=>r.eligible).length>=latencyTarget;}};
}

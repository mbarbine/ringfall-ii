// Observer bookkeeping and native simulator identity. Synthetic timestamps
// in these tests do not measure browser performance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLatencyLedger,latencyTarget} from '../tools/renaissance/latency.mjs';
import {createMatch,currentRules,HZ,DT,step} from '../src/simulation.js';
import {tracedPlayer} from './helpers/combat-trace-fixture.js';

function ledger(hz=HZ,dt=DT){
  const l=createLatencyLedger(hz,dt);l.beginCard();return l;
}
function state(tick){
  const channels=Object.fromEntries(['frame','input','authority','render'].map(key=>
    [key,{samples:tick,advances:tick,maxGapMs:31,maxProgressGapMs:43}]));
  return {mode:'singles',tick,frames:tick,active:true,visible:true,losses:0,pace:'1×',phase:'live',channels};
}
function view(n,{card=1,latency=50,act='punch'}={}){
  const tick=40*n,atMs=n*700,when=atMs+latency;
  const last={card,seat:0,pressId:n,input:{act,atMs,mode:'ready',device:'keyboard',tick:tick-1,status:'dispatched',dispatched:{act}},
    decision:{status:'started',tick},start:{mode:'attack',tick,instance:n*2,queueTicks:0,atMs:when,observedLatencyMs:latency},
    presentation:{tick,atMs:when+15,frames:3,motionM:.07},end:{tick:tick+31}};
  return {card,seat:0,room:false,lastTick:tick+31,total:n,last};
}
function add(l,n,options={}){
  const t=view(n,options),s=state(t.lastTick);
  l.request(t.last.input.act);
  options.change?.(t.last,s,t);
  l.observe(s,t,n*700);
  return {s,t};
}
function batch(n,change=()=>({})){
  const l=ledger();
  for(let i=1;i<=n;i++)add(l,i,change(i));
  return l;
}
test('F01 uses the exact 100-press threshold and nearest rank, including equality at 100 ms',()=>{
  const l=batch(100,i=>({latency:i<=95?100:170}));
  assert.equal(l.complete,false,'the driver aims above the contract minimum');
  const r=l.report();
  assert.equal(r.passed,true);
  assert.deepEqual(r.metrics,{fixedStepHz:60,eligiblePressSamples:100,eligiblePressToStartP95Ms:100});
  assert.equal(r.startToSubmissionP95Ms,15);
  assert.equal(r.eligiblePressToSubmissionP95Ms,115);
  assert.ok(batch(99).report().issues.includes('F01-eligiblePressSamples'));
  const slow=batch(100,i=>({latency:i>94?101:1})).report();
  assert.equal(slow.metrics.eligiblePressToStartP95Ms,101);
  assert.ok(slow.issues.includes('F01-eligiblePressToStartP95Ms'));
  assert.equal(batch(latencyTarget).complete,true);
  assert.ok(ledger(30,1/30).report().issues.includes('F01-fixedStepHz'));
  assert.ok(ledger(60,1/30).report().issues.includes('fixed-step-mismatch'));
});
test('overlapping polls, evictions and a new card with reused press IDs keep one record per key',()=>{
  const l=ledger();
  for(let card=1;card<=2;card++){
    if(card===2)l.beginCard();
    for(let n=1;n<=140;n++){
      const t=view(n,{card,act:'kick',latency:n}),s=state(t.lastTick);
      const {end,presentation}=t.last;
      delete t.last.end;delete t.last.presentation;
      l.request('kick');
      l.observe(s,t,n*700);
      assert.equal(l.settled,false);
      assert.throws(()=>l.request('kick'),/settled/);
      Object.assign(t.last,{end,presentation});
      l.observe(s,t,n*700+20);l.observe(s,t,n*700+40);
      assert.equal(l.settled,true);
    }
  }
  const r=l.report();
  assert.deepEqual(r.metrics,{fixedStepHz:60,eligiblePressSamples:280,eligiblePressToStartP95Ms:133});
  assert.equal(r.rows.length,280);assert.equal(r.counts.clockGaps,0);
  assert.equal(r.issues.length,1);
});
test('queues, refusal, cancellation, deferred starts, translation and non-ready captures remain visible',()=>{
  const l=ledger();
  add(l,1,{change:r=>{r.queued={tick:40};}});
  add(l,2,{change:r=>{r.input.reserved={tick:79};}});
  add(l,3,{change:r=>{r.start.queueTicks=1;}});
  add(l,4,{change:r=>{r.input.mode='stun';}});
  add(l,5,{change:r=>{r.input.dispatched.act='smack';}});
  for(const [i,status] of ['rejected','expired','canceled'].entries())add(l,i+6,{change:r=>{
    r.decision.status=status;delete r.start;delete r.presentation;
    if(status==='expired')r.queued={tick:r.decision.tick-1};
  }});
  add(l,9,{change:r=>{r.input.status='rejected';delete r.decision;delete r.start;}});
  add(l,10);
  const {counts,metrics}=l.report();
  assert.equal(metrics.eligiblePressSamples,1);
  assert.equal(counts.attempted,10);assert.equal(counts.started,6);
  assert.equal(counts.queued,4);assert.equal(counts.canceled,1);assert.equal(counts.expired,1);
  assert.equal(counts.rejected,2);assert.equal(counts.missingDecisions,0);
});
test('unpainted slow starts cannot disappear from the eligible latency denominator',()=>{
  const r=batch(100,n=>n<=94?{}:{latency:120,change:r=>{delete r.presentation;}}).report();
  assert.equal(r.metrics.eligiblePressSamples,100);
  assert.equal(r.metrics.eligiblePressToStartP95Ms,120);
  assert.equal(r.eligiblePressToSubmissionP95Ms,65);
  assert.equal(r.counts.missingSubmissions,6);
  assert.ok(r.issues.includes('missing-submission'));
});
test('missing capture, missing decision and repeated stale notifications remain separate',()=>{
  const missing=ledger();add(missing,1);missing.request('punch');
  const t=view(1);missing.observe(state(t.lastTick),t,720);
  const a=missing.report();
  assert.equal(a.counts.missingCaptures,1);assert.equal(a.counts.missingDecisions,0);
  const pending=ledger();
  add(pending,1,{change:r=>{delete r.decision;delete r.start;}});
  const b=pending.report();
  assert.equal(b.counts.missingCaptures,0);assert.equal(b.counts.missingDecisions,1);
  const repeated=ledger();add(repeated,1);add(repeated,2,{change:r=>{r.pressId=1;}});
  assert.ok(repeated.report().issues.includes('duplicate-press'));
  const reused=ledger();add(reused,1);add(reused,2,{change:r=>{r.start.instance=2;}});
  assert.ok(reused.report().issues.includes('duplicate-action'));
});
test('a stalled observer cannot silently qualify or lose its in-flight action',()=>{
  const l=batch(100);
  add(l,101,{change:r=>{delete r.end;}});
  l.timeout();
  const r=l.report();
  assert.equal(r.counts.clockGaps,1);assert.equal(r.counts.missingRecoveries,1);
  assert.equal(r.counts.eligibleSubmissions,101);
  assert.equal(r.passed,false);
});
test('a live heartbeat cannot hide frozen progress or a gap in the external observer',()=>{
  const l=ledger();
  const {s,t}=add(l,1,{change:(_,state)=>{
    state.channels.render.maxProgressGapMs=5000;
    state.channels.input.maxGapMs=5600;
  }});
  l.observe(s,t,755);l.observe(s,t,6200);
  const r=l.report();
  assert.equal(r.counts.clockGaps,3,'count each affected channel or observer once per card');
  assert.ok(r.issues.includes('clock-gap'));
  const silent=ledger();add(silent,1,{change:(_,s)=>{s.channels.authority.advances=0;}});
  assert.ok(silent.report().issues.includes('missing-authority-heartbeat'));
});
for(const [label,change] of [
  ['wrong seat',(_,s,t)=>{t.seat=1;}],['room replay',(_,s,t)=>{t.room=true;}],
  ['future tick',(r,s,t)=>{t.lastTick++;}],['unknown skipped rows',(_,s,t)=>{t.total++;}],
  ['changed clock',(_,s)=>{s.pace='½×';}],['missing input service',(_,s)=>{delete s.channels.input;}],
  ['untrusted device',r=>{r.input.device='fixture';}],['negative delay',r=>{r.start.atMs=-1;}],
  ['inconsistent latency',r=>{r.start.observedLatencyMs++;}],
  ['premature submission',r=>{r.presentation.atMs=r.input.atMs;}]
])test('rejects '+label+' independently of the count threshold',()=>{
  const l=ledger();add(l,1,{change});assert.equal(l.fault,true);
});
test('ordinary input and current simulation supply compatible authority identities without a render',()=>{
  const m=createMatch({mode:'singles',rules:currentRules,ids:['chad','dale'],venue:'dome',seed:17,closeStart:true});
  const j=tracedPlayer(m,0),l=ledger();
  l.request('kick');
  j.input.push('kick',0,{x:0,z:0,guard:false,run:false},'keyboard');
  for(let i=0;i<60&&!l.settled;i++){
    step(m,{0:i===0?j.input.sample(m.players[0],m.version):{},1:{}});
    j.observe();
    const t=j.trace.report();
    l.observe(state(m.tick),{...t,total:t.rows.length+t.evicted,last:t.rows.at(-1)},m.tick*1000/HZ);
  }
  const r=l.report();
  assert.equal(l.settled,true);assert.equal(r.metrics.eligiblePressSamples,1);
  assert.equal(r.counts.missingSubmissions,1);
  assert.deepEqual(r.issues,['F01-eligiblePressSamples','missing-submission']);
});

test('a next-tick interruption stays in the eligible count and cannot excuse an absent submission',()=>{
  const r=batch(120,i=>({change(row){
    if(i!==20&&i!==35)return;
    row.end={tick:row.start.tick+1,exact:true,mode:'down',
      interruption:{tick:row.start.tick+1,event:i,attacker:1,move:'yard_thrust_kick'}};
    if(i===20)delete row.presentation;
    else Object.assign(row.presentation,{frames:1,motionM:0});
  }})).report();
  assert.equal(r.metrics.eligiblePressSamples,120);
  assert.equal(r.counts.interruptedStarts,2);assert.equal(r.counts.nextTickInterruptions,2);
  assert.equal(r.counts.missingMotion,1);assert.equal(r.counts.missingSubmissions,1);
  assert(r.issues.includes('missing-submission'));
});
test('another action and a non-opponent cannot explain an unseen pose',()=>{
  const r=batch(100,()=>({change(row){
    row.end.interruption={tick:row.start.tick-1,attacker:0,move:'jab',event:1};
  }})).report();
  assert(r.issues.includes('invalid-interruption'));assert.equal(r.counts.interruptedStarts,0);
});

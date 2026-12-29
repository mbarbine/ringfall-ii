// tests/refinement-retention-deadline.test.js — Timer registration drift must not authorize late expiry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';
function fixture({deadline=1020,poll=60,drifts=[]}={}) {
  let clock=1000,id=0,passes=0;
  const jobs=new Map(),failures=[],rows=[deadline],callbacks=[];
  const scheduler=createReplayRetentionScheduler({maintain(at){
    passes++; const before=rows.length;
    while(rows.length&&rows[0]<=at)rows.shift();
    return {deleted:before-rows.length,nextExpiry:rows[0]??null};
  }},{now:()=>clock,maxPollMs:poll,
    setTimer(fn,delay){const token=++id;clock+=drifts[token-1]??0;
      callbacks.push(fn);jobs.set(token,{fn,at:clock+delay});return token;},
    clearTimer(token){jobs.delete(token);},onFailure:code=>failures.push(code)});
  return {scheduler,jobs,rows,failures,callbacks,passes:()=>passes,
    advance(at){clock=at;for(const [token,job] of [...jobs])if(job.at<=clock){jobs.delete(token);job.fn();}}};
}
test('registration drift before expiry cannot leave an authorized timer beyond the original deadline',()=>{
  const f=fixture({drifts:[5]});
  assert.equal(f.scheduler.start(),true);
  assert.equal(f.passes(),2);
  assert.deepEqual([...f.jobs.values()].map(j=>j.at),[1020]);
  assert.equal(f.scheduler.status().nextAt,1020);
  f.callbacks[0]();assert.equal(f.passes(),2);
  f.advance(1019);assert.deepEqual(f.rows,[1020]);
  f.advance(1020);assert.deepEqual(f.rows,[]);f.scheduler.stop();
});
test('registration drift can consume the slack between polling and expiry',()=>{
  const f=fixture({deadline:1062,drifts:[5]});
  assert.equal(f.scheduler.start(),true);assert.equal(f.passes(),2);
  assert.deepEqual([...f.jobs.values()].map(j=>j.at),[1062]);
  f.advance(1062);assert.deepEqual(f.rows,[]);f.scheduler.stop();
});
test('repeated pre-expiry registration drift is bounded and fails closed',()=>{
  const f=fixture({deadline:1050,drifts:[1,1,1]});
  assert.equal(f.scheduler.start(),false);assert.equal(f.passes(),3);
  assert.equal(f.scheduler.status().ready,false);
  assert.equal(f.scheduler.status().nextAt,null);
  assert.deepEqual([...f.jobs.keys()],[4]);
  assert.deepEqual(f.failures,['retention-maintenance-failed']);f.scheduler.stop();
});
test('registration drift within available slack does not trigger redundant maintenance',()=>{
  const f=fixture({deadline:1100,drifts:[5]});
  assert.equal(f.scheduler.start(),true);assert.equal(f.passes(),1);
  assert.deepEqual([...f.jobs.values()].map(j=>j.at),[1065]);
  assert.equal(f.scheduler.status().nextAt,1065);
  f.advance(1065);assert.deepEqual(f.rows,[1100]);
  f.advance(1100);assert.deepEqual(f.rows,[]);f.scheduler.stop();
});
test('exact-boundary registration drift and ordinary zero-drift timers remain eligible',()=>{
  const f=fixture({deadline:1065,drifts:[5]});assert.equal(f.scheduler.start(),true);
  assert.equal(f.passes(),1);assert.deepEqual([...f.jobs.values()].map(j=>j.at),[1065]);
  f.advance(1065);assert.deepEqual(f.rows,[]);f.scheduler.stop();
  const g=fixture();assert.equal(g.scheduler.start(),true);assert.equal(g.passes(),1);
  g.advance(1020);assert.deepEqual(g.rows,[]);g.scheduler.stop();
});

test('stop during maintenance cannot resurrect an idle timer or readiness',()=>{
  let s,armed=0;
  s=createReplayRetentionScheduler({maintain(){s.stop();return {deleted:0,nextExpiry:null};}},
    {now:()=>1000,setTimer(){armed++;return 1;},clearTimer(){}});
  assert.equal(s.start(),false);assert.equal(armed,0);
  assert.deepEqual(s.status(),{running:false,ready:false,nextAt:null});
});
test('stop during timer registration cancels the returned handle',()=>{
  let s;const jobs=new Map();let id=0;
  s=createReplayRetentionScheduler({maintain(){return {deleted:0,nextExpiry:null};}},
    {now:()=>1000,setTimer(fn){const token=++id;jobs.set(token,fn);s.stop();return token;},clearTimer(token){jobs.delete(token);}});
  assert.equal(s.start(),false);assert.equal(jobs.size,0);
  assert.deepEqual(s.status(),{running:false,ready:false,nextAt:null});
});
test('nested wake and requireReady cannot recursively enter maintenance',()=>{
  let s,passes=0,nested;const jobs=new Set();
  s=createReplayRetentionScheduler({maintain(){passes++;if(passes===1){nested=s.wake();assert.throws(()=>s.requireReady(),/unavailable/);}return {deleted:0,nextExpiry:null};}},
    {now:()=>1000,setTimer(){const token=Symbol();jobs.add(token);return token;},clearTimer(token){jobs.delete(token);}});
  assert.equal(s.start(),true);assert.equal(nested,false);assert.equal(passes,1);assert.equal(jobs.size,1);s.stop();
});

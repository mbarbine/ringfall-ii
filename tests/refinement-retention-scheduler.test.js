// tests/refinement-retention-scheduler.test.js — Deterministic scheduler tests without hosted resources.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';
function fixture(initial = []) {
  let now = 1000, id = 0, fail = false, timerFail = false;
  const jobs = new Map(), failures = [], rows = [...initial];
  const store = { maintain(at) {
    if (fail) throw Error('private identifier must not escape');
    const before = rows.length;
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] <= at) rows.splice(i,1);
    return {deleted:before-rows.length, nextExpiry:rows.length ? Math.min(...rows) : null};
  }};
  const scheduler = createReplayRetentionScheduler(store, {now:()=>now,
    setTimer(fn, delay) { if(timerFail) throw Error('timer failed'); const token=++id; jobs.set(token,{fn,at:now+delay}); return token; },
    clearTimer(token) { jobs.delete(token); }, maxPollMs:60, onFailure:code=>failures.push(code)});
  return {scheduler, rows, jobs, failures, fail:v=>{fail=v;}, timerFail:v=>{timerFail=v;}, setNow:v=>{now=v;},
    advance(at) {now=at;for(const [token,job] of [...jobs]) if(job.at<=now){jobs.delete(token);job.fn();}}};
}
test('idle maintenance runs at the exact original deadline and continues bounded polling',()=>{
  const f=fixture([1025]);assert.equal(f.scheduler.start(),true);assert.equal(f.scheduler.status().nextAt,1025);
  f.advance(1024);assert.deepEqual(f.rows,[1025]);f.advance(1025);assert.deepEqual(f.rows,[]);
  assert.deepEqual(f.scheduler.status(),{running:true,ready:true,nextAt:1085});
  f.advance(1085);assert.equal(f.scheduler.status().nextAt,1145);
});
test('earlier insert and wake re-arm without allowing obsolete timer callbacks to execute',()=>{
  const f=fixture([1100]);f.scheduler.start();const stale=[...f.jobs.values()][0].fn;
  f.rows.push(1010);f.scheduler.wake();assert.equal(f.scheduler.status().nextAt,1010);
  stale();assert.equal(f.jobs.size,1);f.advance(1010);assert.deepEqual(f.rows,[1100]);
  f.scheduler.stop();assert.equal(f.jobs.size,0);stale();assert.equal(f.jobs.size,0);
  assert.throws(()=>f.scheduler.requireReady(),/unavailable/);
});
test('failure is fail-closed, retries without leaking exception data, and can recover',()=>{
  const f=fixture([1020]);f.fail(true);assert.equal(f.scheduler.start(),false);
  assert.equal(f.scheduler.status().ready,false);assert.throws(()=>f.scheduler.requireReady(),/unavailable/);
  assert(f.failures.every(x=>x==='retention-maintenance-failed'));f.fail(false);f.advance(1060);
  assert.deepEqual(f.rows,[]);assert.equal(f.scheduler.status().ready,true);
});
test('clock rollback and timer failure never authorize use',()=>{
  const f=fixture([1020]);f.scheduler.start();f.setNow(999);assert.equal(f.scheduler.wake(),false);
  assert.throws(()=>f.scheduler.requireReady(),/unavailable/);f.setNow(1000);f.timerFail(true);
  assert.equal(f.scheduler.wake(),false);assert(f.failures.includes('retention-retry-unavailable'));
  f.timerFail(false);assert.equal(f.scheduler.wake(),true);assert.equal(f.scheduler.status().ready,true);
});
test('invalid or already-due maintenance deadline cannot authorize access',()=>{
  const s=createReplayRetentionScheduler({maintain:()=>({deleted:0,nextExpiry:1000})},{now:()=>1000,setTimer:()=>1,clearTimer:()=>{}});
  assert.equal(s.start(),false);assert.throws(()=>s.requireReady(),/unavailable/);s.stop();
  assert.throws(()=>createReplayRetentionScheduler({maintain(){}},{maxPollMs:60001}),/configuration/);
});

test('maintenance time is subtracted from the scheduled deadline',()=>{
  let clock=1000,armed;
  const s=createReplayRetentionScheduler({maintain(at){assert.equal(at,1000);clock+=15;return {deleted:0,nextExpiry:1020};}},
    {now:()=>clock,setTimer(fn,delay){armed=clock+delay;return 1;},clearTimer(){}});
  assert.equal(s.start(),true);assert.equal(armed,1020);assert.equal(s.status().nextAt,1020);s.stop();
});
test('rows expiring during maintenance are purged before evidence readiness',()=>{
  let clock=1000,passes=0,armed;const rows=[1010,1030];
  const s=createReplayRetentionScheduler({maintain(at){passes++;const before=rows.length;
    while(rows.length&&rows[0]<=at)rows.shift();clock+=15;return {deleted:before-rows.length,nextExpiry:rows[0]??null};}},
    {now:()=>clock,setTimer(fn,delay){armed=clock+delay;return 1;},clearTimer(){}});
  assert.equal(s.start(),true);assert.equal(passes,3);assert.deepEqual(rows,[]);assert.equal(armed,61045);s.stop();
});
test('repeatedly due maintenance stays bounded and fail-closed',()=>{
  let clock=1000,passes=0,delay;const failures=[];
  const s=createReplayRetentionScheduler({maintain(at){passes++;clock+=5;return {deleted:0,nextExpiry:at+1};}},
    {now:()=>clock,setTimer(fn,ms){delay=ms;return 1;},clearTimer(){},onFailure:code=>failures.push(code)});
  assert.equal(s.start(),false);assert.equal(passes,3);assert.equal(s.status().ready,false);assert.equal(delay,1000);
  assert.deepEqual(failures,['retention-maintenance-failed']);s.stop();
});
test('clock rollback during maintenance cannot authorize evidence',()=>{
  let clock=1000;const s=createReplayRetentionScheduler({maintain(){clock=999;return {deleted:0,nextExpiry:null};}},
    {now:()=>clock,setTimer:()=>1,clearTimer(){}});
  assert.equal(s.start(),false);assert.equal(s.status().ready,false);s.stop();
});

test('deadline crossed during timer registration is purged before readiness',()=>{
  let clock=1000,passes=0,id=0;const rows=[1010],jobs=new Map();
  const s=createReplayRetentionScheduler({maintain(at){passes++;const before=rows.length;
    while(rows.length&&rows[0]<=at)rows.shift();return {deleted:before-rows.length,nextExpiry:rows[0]??null};}},
    {now:()=>clock,setTimer(fn,delay){const token=++id;jobs.set(token,{fn,delay});if(token===1)clock=1010;return token;},clearTimer(token){jobs.delete(token);}});
  assert.equal(s.start(),true);assert.deepEqual(rows,[]);assert.equal(passes,2);
  assert.deepEqual([...jobs.keys()],[2]);assert.equal(s.status().nextAt,61010);s.stop();
});
test('clock rollback during timer registration fails closed',()=>{
  let clock=1000,id=0;const jobs=new Set(),failures=[];
  const s=createReplayRetentionScheduler({maintain:()=>({deleted:0,nextExpiry:1020})},
    {now:()=>clock,setTimer(){const token=++id;jobs.add(token);if(token===1)clock=999;return token;},clearTimer(token){jobs.delete(token);},onFailure:code=>failures.push(code)});
  assert.equal(s.start(),false);assert.equal(s.status().ready,false);assert.deepEqual([...jobs],[2]);
  assert.deepEqual(failures,['retention-maintenance-failed']);assert.throws(()=>s.requireReady(),/unavailable/);s.stop();
});
test('repeated timer registration deadline crossings remain bounded and fail closed',()=>{
  let clock=1000,passes=0,id=0;const jobs=new Set(),failures=[];
  const s=createReplayRetentionScheduler({maintain(at){passes++;return {deleted:0,nextExpiry:at+1};}},
    {now:()=>clock,setTimer(){const token=++id;jobs.add(token);clock++;return token;},clearTimer(token){jobs.delete(token);},onFailure:code=>failures.push(code)});
  assert.equal(s.start(),false);assert.equal(passes,3);assert.equal(s.status().ready,false);
  assert.deepEqual([...jobs],[4]);assert.deepEqual(failures,['retention-maintenance-failed']);s.stop();
});

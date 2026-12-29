// tests/refinement-retention-retry-deadline.test.js — Preserve observed retention cutoffs across transient failures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';
function fixture(expiry, maxPollMs = 60000) {
  let clock=1000, fail=false, cost=0, id=0;
  const rows=expiry===null?[]:[expiry], jobs=new Map(), failures=[];
  const scheduler=createReplayRetentionScheduler({maintain(at){
    if(fail){clock+=cost;throw Error('synthetic private failure');}
    const before=rows.length;
    while(rows.length&&rows[0]<=at)rows.shift();
    return {deleted:before-rows.length,nextExpiry:rows[0]??null};
  }},{now:()=>clock,maxPollMs,setTimer(fn,delay){const token=++id;jobs.set(token,{fn,at:clock+delay});return token;},clearTimer(token){jobs.delete(token);},onFailure:code=>failures.push(code)});
  return {scheduler,rows,failures,fail(value,elapsed=0){fail=value;cost=elapsed;},time(at){clock=at;},due(){assert.equal(jobs.size,1);return [...jobs.values()][0].at;},advance(at){clock=at;for(const [token,job] of [...jobs])if(job.at<=clock){jobs.delete(token);job.fn();}}};
}
test('early failed wake retains known expiry and cleans on recovery by original cutoff',()=>{
  const f=fixture(1020);assert.equal(f.scheduler.start(),true);
  f.time(1005);f.fail(true);assert.equal(f.scheduler.wake(),false);assert.equal(f.scheduler.status().ready,false);
  assert.equal(f.due(),1020);f.fail(false);f.advance(1020);assert.deepEqual(f.rows,[]);f.scheduler.stop();
});
test('repeated failed wakes cannot forget the earlier cutoff',()=>{
  const f=fixture(1050);f.scheduler.start();f.fail(true);f.time(1010);f.scheduler.wake();f.time(1020);f.scheduler.wake();
  assert.equal(f.due(),1050);assert.equal(f.scheduler.status().ready,false);f.scheduler.stop();
});
test('failure duration is accounted for before retry is registered',()=>{
  const f=fixture(1050);f.scheduler.start();f.time(1010);f.fail(true,15);f.scheduler.wake();
  assert.equal(f.due(),1050);assert.deepEqual(f.failures,['retention-maintenance-failed']);f.scheduler.stop();
});
test('already overdue known expiry uses bounded short retry without authorizing access',()=>{
  const f=fixture(1020);f.scheduler.start();f.time(1020);f.fail(true);f.scheduler.wake();
  assert.equal(f.due(),2020);assert.equal(f.scheduler.status().ready,false);f.fail(false);f.advance(2020);assert.deepEqual(f.rows,[]);f.scheduler.stop();
});
test('successful empty maintenance clears old cutoff; ordinary idle failure keeps normal polling',()=>{
  const f=fixture(1020);f.scheduler.start();f.advance(1020);assert.deepEqual(f.rows,[]);
  f.time(1030);f.fail(true);f.scheduler.wake();assert.equal(f.due(),61030);f.scheduler.stop();
});
test('initial failure without a known cutoff remains fail closed and keeps configured retry',()=>{
  const f=fixture(null,60);f.fail(true);assert.equal(f.scheduler.start(),false);assert.equal(f.due(),1060);assert.equal(f.scheduler.status().ready,false);f.scheduler.stop();
});

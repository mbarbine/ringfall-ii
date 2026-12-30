// tests/refinement-schedule-pending-history.test.js — Preserve recovered retry admission and bounded attempts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases, scheduleBudget } from '../tools/refinement-schedule.mjs';

const receiptSha256='b'.repeat(64);
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const settle=(state,job,now,outcome)=>settleJob(state,{id:job.id,token:job.token,now,outcome,receiptSha256});
const recover=state=>JSON.parse(JSON.stringify(state));
function failed(){
  const state=cycle(),[lease]=claimJobs(state,100,['original']);
  assert(settle(state,lease,101,'fail'));
  return recover(state);
}
function reject(state,now){
  const before=structuredClone(state);
  assert.throws(()=>claimJobs(state,now,['new']),/Invalid pending lease history/);
  assert.deepEqual(state,before);
}

test('pending records cannot bypass the attempt limit or erase completed attempts',()=>{
  for(const attempts of [-1,0,2,3,1.5,'1']){
    const state=failed();state.jobs.analysis.attempts=attempts;
    reject(state,state.jobs.analysis.nextAt);
  }
  const state=failed();state.jobs.analysis.history=[];
  reject(state,state.jobs.analysis.nextAt);
});
test('pending records cannot reopen an unfinalized or successful attempt',()=>{
  for(const change of [h=>{h.outcome=null;},h=>{h.outcome='pass';},h=>{delete h.endedAt;},h=>{h.attempt=2;}]){
    const state=failed(),j=state.jobs.analysis;change(j.history[0]);reject(state,j.nextAt);
  }
});
test('retry cannot run before the original deterministic backoff or on an invalid clock',()=>{
  for(const nextAt of [101,null,'123',-1]){
    const state=failed();state.jobs.analysis.nextAt=nextAt;reject(state,200000);
  }
  const state=failed();state.jobs.analysis.history[0].endedAt=1000000;
  reject(state,2000000);
});
test('invalid pending history is rejected before expiring another running job',()=>{
  const state=cycle(),[lease]=claimJobs(state,100,['original']);
  state.jobs['baseline-balance'].attempts=scheduleBudget.attempts;
  reject(state,lease.leaseUntil);
});
test('valid recovered failure and expiry retries preserve original evidence and budget',()=>{
  const state=failed(),first=structuredClone(state.jobs.analysis.history[0]),now=state.jobs.analysis.nextAt;
  assert.deepEqual(claimJobs(state,now-1,['early']),[]);
  const [retry]=claimJobs(state,now,['retry']);assert.equal(retry.attempt,2);
  expireLeases(state,retry.leaseUntil);
  const next=recover(state),last=structuredClone(next.jobs.analysis.history[1]);
  const [third]=claimJobs(next,next.jobs.analysis.nextAt,['third']);assert.equal(third.attempt,3);
  assert.deepEqual(next.jobs.analysis.history.slice(0,2),[first,last]);
  assert(settle(next,third,next.jobs.analysis.nextAt,'fail'));
  assert.equal(next.jobs.analysis.status,'dead-letter');
  assert.deepEqual(claimJobs(next,next.jobs.analysis.nextAt,['fourth']),[]);
  assert.equal(next.promotionAuthorized,false);
});

// tests/refinement-schedule-time.test.js — Matched controlled clock and lease-state integrity checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, expireLeases, settleJob, attestManual, scheduleBudget } from '../tools/refinement-schedule.mjs';

const max=Number.MAX_SAFE_INTEGER, receiptSha256='b'.repeat(64);
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const settle=(state,job,now,outcome='pass')=>settleJob(state,{id:job.id,token:job.token,now,outcome,receiptSha256});

test('an unrepresentable lease deadline is refused before changing any job',()=>{
  const state=cycle(),before=structuredClone(state);
  assert.throws(()=>claimJobs(state,max-scheduleBudget.leaseMs+1,['new']),/deadline.*safe integer/i);
  assert.deepEqual(state,before);
});
test('an expired lease with an unrepresentable retry deadline preserves prior state',()=>{
  const state=cycle();claimJobs(state,0,['first']);const before=structuredClone(state);
  assert.throws(()=>expireLeases(state,max),/deadline.*safe integer/i);
  assert.deepEqual(state,before);
});
test('a failed settlement with an unrepresentable backoff preserves the running receipt and history',()=>{
  const state=cycle(),[job]=claimJobs(state,max-scheduleBudget.leaseMs,['first']),before=structuredClone(state);
  assert.equal(job.leaseUntil,max);
  assert.throws(()=>settle(state,job,max-1,'fail'),/deadline.*safe integer/i);
  assert.deepEqual(state,before);
});
test('rejected historical token reuse cannot expire a live job or rewrite history',()=>{
  const state=cycle(),[job]=claimJobs(state,0,['first']),before=structuredClone(state);
  assert.throws(()=>claimJobs(state,job.leaseUntil,['first']),/token reuse/i);
  assert.deepEqual(state,before);
  assert.deepEqual(claimJobs(state,job.leaseUntil,['second']),[]);
  assert.equal(state.jobs.analysis.history[0].outcome,'expired');
  const [retry]=claimJobs(state,state.jobs.analysis.nextAt,['second']);
  assert.equal(retry.attempt,2);
});
test('the last representable lease can still settle successfully before its original deadline',()=>{
  const state=cycle(),[job]=claimJobs(state,max-scheduleBudget.leaseMs,['first']);
  assert.equal(job.leaseUntil,max);assert.equal(settle(state,job,max-1),true);
  assert.equal(state.jobs.analysis.status,'passed');assert.equal(state.promotionAuthorized,false);
});
test('ordinary failed jobs retain exponential retry, unique tokens and the three-attempt limit',()=>{
  const state=cycle();let now=0,previousDelay=0;
  for(let attempt=1;attempt<=3;attempt++){
    const [job]=claimJobs(state,now,['attempt-'+attempt]);
    assert.equal(job.attempt,attempt);assert.equal(settle(state,job,now,'fail'),true);
    const j=state.jobs.analysis,backoff=j.nextAt-now;
    assert(backoff>previousDelay);previousDelay=backoff;
    assert.equal(j.history.at(-1).receipt,receiptSha256);
    assert.deepEqual(claimJobs(state,j.nextAt-1,['premature-'+attempt]),[]);
    now=j.nextAt;
  }
  assert.equal(state.jobs.analysis.status,'dead-letter');
  assert.deepEqual(claimJobs(state,now,['fourth']),[]);
});
test('capacity and manual review remain separate from automatic claims and policy promotion',()=>{
  const state=cycle(),[analysis]=claimJobs(state,0,['analysis']);assert(settle(state,analysis,1));
  assert.deepEqual(claimJobs(state,1,['busy'],{parallel:1,native:1}),[]);
  const [first]=claimJobs(state,2,['first','unused']);assert.equal(first.id,'baseline-balance');
  assert.deepEqual(claimJobs(state,3,['blocked']),[]);assert(settle(state,first,3));
  const [second]=claimJobs(state,3,['second']);assert.equal(second.id,'baseline-reciprocal');
  assert.equal(attestManual(state,{id:'candidate-holdout',receiptSha256}),false);assert(settle(state,second,4));
  assert.deepEqual(claimJobs(state,4,['manual-denied']),[]);
  assert(attestManual(state,{id:'candidate-holdout',receiptSha256}));
  assert(attestManual(state,{id:'review',receiptSha256}));assert.equal(state.promotionAuthorized,false);
});
